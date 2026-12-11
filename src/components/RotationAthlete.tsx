import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { backend } from '../lib/backend';
import type { MyRack } from '../lib/backend/types';
import { dateKey, today } from '../lib/calendar';
import { getExercise } from '../lib/exercises';
import { FLAGS } from '../lib/flags';
import type { ResolvedExercise } from '../lib/resolve';
import { positionAt, positionName, SPOT_LABEL, startPosition } from '../lib/rotation';
import { rotationRun, rotationState, type RotationNow } from '../lib/rotationRun';
import { CoachingNote } from './Coaching';
import { isGeneratedLine, noteLines } from '../lib/coaching';
import { isPaused, usePauseState, type StationRun } from '../lib/stations';
import type { RotationBlock, Session } from '../lib/types';
import { Button, Card, colors, Row, Text } from './ui';

/** 2.5.0 F65c: "Paused · 0:42", "Resumed · 0:42" for 10 s after Resume, else "Rotate in 0:42". */
export const pauseWord = (p: 'paused' | 'resumed' | null) => (p === 'paused' ? 'Paused ·' : p === 'resumed' ? 'Resumed ·' : 'Rotate in');

/** The athlete's own version of a position (their rung of the written exercise). */
export function myPositionName(block: RotationBlock, i: number, exercises: ResolvedExercise[]): string {
  const p = block.positions[i];
  if (!p) return '';
  if (p.kind === 'spot') return SPOT_LABEL;
  const mine = exercises.find((e) => e.group === block.group && (e.teamExerciseId ?? e.exerciseId) === p.exerciseId);
  return positionName(p, mine ? getExercise(mine.exerciseId).name : undefined);
}

/**
 * Live: my rack, the shared run, and the clock (polls every 5 s; the countdown runs locally from rotate_at).
 * 2.4.3 (coachTools243, founder request): every rack rotation workout has a clock on the phone. The coach's clock wins
 * while it runs for this session; otherwise the athlete's own clock (device only, per session and day) runs the same
 * blocks from their rack's start position. `autoStart` starts block A's own clock when the workout opens and no coach
 * clock is running.
 */
export type Rotation = {
  rack: MyRack | null;
  run: StationRun | null;
  now: number;
  /** The clock in use: the coach's when it runs for this session, else the athlete's own. */
  state: RotationNow | null;
  source: 'coach' | 'mine' | null;
  /** Own clock: the next block to start (null when all blocks are done or the coach's clock is in charge). */
  nextBlock: RotationBlock | null;
  startMine: (block: RotationBlock, onlyIfAbsent?: boolean) => void;
  stopMine: () => void;
  addMine: (sec: number) => void;
  /** 2.5.0 F65c: the coach has the clock paused ('resumed' for 10 s after Resume). */
  pause: 'paused' | 'resumed' | null;
  /** The last poll failed: the clock runs from the last known state. */
  stale: boolean;
};

export function useRotation(teamId: string | undefined, session: Session | undefined, opts: { autoStart?: boolean } = {}): Rotation {
  const [rack, setRack] = useState<MyRack | null>(null);
  const [rackLoaded, setRackLoaded] = useState(false);
  const [run, setRun] = useState<StationRun | null>(null);
  const [stale, setStale] = useState(false);
  // The fallback clock: the rack's shared clock (server, migration 016) for athletes on a rack; a device-only clock
  // for athletes who aren't on one.
  const [mine, setMine] = useState<StationRun | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const on = FLAGS.rackRotation && !!teamId && session?.format === 'rack_rotation';
  const own = on && FLAGS.coachTools243;
  const day = dateKey(today());
  const key = session ? `approach/my-rotation/v1/${session.id}/${day}` : '';
  useEffect(() => {
    if (!on || !teamId) return;
    let alive = true;
    const poll = () =>
      backend
        .getStationRun(teamId, dateKey(today()))
        .then((r) => {
          if (!alive) return;
          setRun(r);
          setStale(false);
        })
        .catch(() => alive && setStale(true));
    backend
      .myRack(teamId, day)
      .then((r) => {
        if (!alive) return;
        setRack(r);
        setRackLoaded(true);
      })
      .catch(() => alive && setRackLoaded(true));
    poll();
    const p = setInterval(poll, 5000);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      alive = false;
      clearInterval(p);
      clearInterval(t);
    };
  }, [on, teamId, day]);
  // The fallback clock: the rack's shared clock, or (not on a rack) the device-only clock.
  useEffect(() => {
    if (!own || !key || !rackLoaded) return;
    let alive = true;
    if (rack) {
      // On a rack: the rack's shared clock (polled like the coach's).
      const poll = () =>
        backend
          .getMyRackClock(teamId!, day)
          .then((r) => {
            if (!alive) return;
            setMine(r);
            setLoaded(true);
          })
          .catch(() => alive && setLoaded(true));
      poll();
      const p = setInterval(poll, 5000);
      return () => {
        alive = false;
        clearInterval(p);
      };
    } else {
      AsyncStorage.getItem(key)
        .then((v) => {
          if (!alive) return;
          setMine(v ? (JSON.parse(v) as StationRun) : null);
          setLoaded(true);
        })
        .catch(() => alive && setLoaded(true));
    }
    return () => {
      alive = false;
    };
  }, [own, key, rack, rackLoaded, teamId, day]);
  const saveMine = useCallback(
    (r: StationRun, onlyIfAbsent = false) => {
      if (rack && teamId) {
        if (!onlyIfAbsent) setMine(r);
        backend
          .saveMyRackClock({ ...r, teamId }, onlyIfAbsent)
          .then(() => backend.getMyRackClock(teamId, day))
          .then((x) => x && setMine(x))
          .catch(() => {});
        return;
      }
      setMine(r);
      if (key) AsyncStorage.setItem(key, JSON.stringify(r)).catch(() => {});
    },
    [key, rack, teamId, day],
  );
  const coachState = on && session && run && run.sessionId.startsWith(`${session.id}#`) ? rotationState(run, session, now) : null;
  const mineState = own && session && mine && mine.sessionId.startsWith(`${session.id}#`) ? rotationState(mine, session, now) : null;
  // The coach's clock supersedes the rack's clock whenever it runs.
  const coachLive = !!coachState && (!coachState.done || !own);
  const state = coachLive ? coachState : mineState ?? coachState;
  const source = coachLive ? 'coach' : mineState ? 'mine' : coachState ? 'coach' : null;
  const blocks = session?.rotation ?? [];
  const after = (g: string) => blocks[blocks.findIndex((b) => b.group === g) + 1] ?? null;
  const nextBlock = !own || coachLive ? null : mineState ? (mineState.done ? after(mineState.block.group) : null) : coachState ? after(coachState.block.group) : blocks[0] ?? null;
  const startMine = useCallback((block: RotationBlock, onlyIfAbsent = false) => session && saveMine(rotationRun(teamId ?? '', day, session, block, Date.now()), onlyIfAbsent), [session, day, saveMine, teamId]);
  const stopMine = useCallback(() => mine && saveMine({ ...mine, endedAt: new Date().toISOString() }), [mine, saveMine]);
  const addMine = useCallback((sec: number) => mine && saveMine({ ...mine, rotateAt: new Date(new Date(mine.rotateAt).getTime() + sec * 1000).toISOString() }), [mine, saveMine]);
  // Starting the workout starts block A's clock for the rack (the first athlete on the rack starts it for everyone) when
  // the coach hasn't started one.
  useEffect(() => {
    if (!opts.autoStart || !own || !loaded || mine || (run && !run.endedAt) || !session?.rotation?.length) return;
    const id = setTimeout(() => startMine(session.rotation![0], true), 0);
    return () => clearTimeout(id);
  }, [opts.autoStart, own, loaded, mine, run, session, startMine]);
  // Pause comes from the clock in use (the coach's room clock, or the rack clock the coach paused with it).
  const pause = usePauseState(on && (source === 'coach' ? isPaused(run) : isPaused(mine)));
  return { rack, run, now, state, source, nextBlock, startMine, stopMine, addMine, pause, stale };
}

/**
 * 2.4.3: the phone's rotation clock for every rack rotation workout: the position card (on a rack) or the clock alone
 * (not on a rack), with own-clock controls when the coach's clock isn't running.
 */
export function RotationClock({ rot, exercises }: { rot: Rotation; exercises: ResolvedExercise[] }) {
  if (!FLAGS.coachTools243) return <RotationNowCard rack={rot.rack} state={rot.state} exercises={exercises} />;
  const st = rot.state;
  const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  const live = st && !st.done;
  return (
    <Card style={{ gap: 8 }}>
      <Text style={{ fontSize: 13, color: colors.muted }}>{rot.source === 'coach' && live ? "Coach's clock" : live ? (rot.rack ? `${rot.rack.rackName}'s clock` : 'Your clock') : 'Rotation clock'}</Text>
      {live && rot.rack ? <RotationNowCard rack={rot.rack} state={st} exercises={exercises} pause={rot.pause} /> : null}
      {live && !rot.rack ? (
        <>
          <Text style={{ fontSize: 13, color: colors.muted }}>{`${st.block.group} · Round ${st.round + 1} of ${st.block.rounds} · You're not on a rack: follow the standard order.`}</Text>
          <Text accessibilityLiveRegion="polite" style={{ fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{`${pauseWord(rot.pause)} ${clock(st.secondsLeft)}`}</Text>
        </>
      ) : null}
      {live && rot.pause === 'paused' ? <Text style={{ fontSize: 13, color: colors.muted }}>Your coach paused the clock.</Text> : null}
      {live && rot.stale ? <Text style={{ fontSize: 13, color: colors.muted }}>May have changed.</Text> : null}
      {!live && st?.done ? <Text style={{ fontSize: 14 }}>{`Block ${st.block.group} done.`}</Text> : null}
      {rot.source !== 'coach' || !live ? (
        <Row style={{ gap: 8, flexWrap: 'wrap' }}>
          {live && rot.source === 'mine' ? <Button small kind="secondary" title="+15 s" onPress={() => rot.addMine(15)} /> : null}
          {live && rot.source === 'mine' ? <Button small kind="ghost" title="End block" onPress={rot.stopMine} /> : null}
          {rot.nextBlock ? <Button small title={`Start block ${rot.nextBlock.group} clock`} onPress={() => rot.startMine(rot.nextBlock!)} /> : null}
        </Row>
      ) : null}
      {!live && !rot.nextBlock && st?.done ? <Text style={{ fontSize: 13, color: colors.muted }}>Rotation finished.</Text> : null}
    </Card>
  );
}

/** F54 Today card: "Rack 2 · Rack rotation" and one start line per block. */
export function RotationToday({ session, rack, exercises }: { session: Session; rack: MyRack | null; exercises: ResolvedExercise[] }) {
  if (!FLAGS.rackRotation || session.format !== 'rack_rotation') return null;
  if (!rack) return <Text style={{ fontSize: 13, color: colors.muted }}>You&apos;re not on a rack today. Follow the standard order.</Text>;
  const k = rack.myIndex ?? 0;
  return (
    <Card style={{ gap: 4 }}>
      <Text style={{ fontSize: 15, fontWeight: '700' }}>{`${rack.rackName} · Rack rotation`}</Text>
      {(session.rotation ?? []).map((b) => {
        const s = startPosition(k, b);
        return <Text key={b.group} style={{ fontSize: 14 }}>{`${b.group} · You start at Position ${s + 1} (${myPositionName(b, s, exercises)})`}</Text>;
      })}
    </Card>
  );
}

/**
 * F54 workout header during a block: "Rack 2 · B · Round 2 of 4" (+ "· Build-up"), the current position, and the shared
 * countdown "Rotate in 0:42 → Position 4 (Dead Bug)". A spot position: "Spot the next lifter." (partner names stay off
 * until the rack-names flag is on).
 */
export function RotationNowCard({ rack, state, exercises, pause = null }: { rack: MyRack | null; state: RotationNow | null; exercises: ResolvedExercise[]; pause?: 'paused' | 'resumed' | null }) {
  if (!rack || !state || state.done) return null;
  const b = state.block;
  const k = rack.myIndex ?? 0;
  const pos = positionAt(k, state.tick, b);
  const next = positionAt(k, state.tick + 1, b);
  const clock = `${Math.floor(state.secondsLeft / 60)}:${String(state.secondsLeft % 60).padStart(2, '0')}`;
  const spot = b.positions[pos]?.kind === 'spot';
  const lastTick = state.tick + 1 >= b.rounds * b.positions.length;
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ fontSize: 13, color: colors.muted }}>{`${rack.rackName} · ${b.group} · Round ${state.round + 1} of ${b.rounds}${b.buildUpRound && state.round === 0 ? ' · Build-up' : ''}`}</Text>
      <Text style={{ fontSize: 20, fontWeight: '700' }}>{`Position ${pos + 1} · ${myPositionName(b, pos, exercises)}${b.positions[pos]?.reps ? ` × ${b.positions[pos].reps}` : ''}`}</Text>
      {spot ? <Text style={{ fontSize: 14 }}>Spot the next lifter. Nothing to log.</Text> : null}
      {/* 2.4.2 F62c: the cue (16 pt ink) and week note (13 pt muted) for this position. Spot positions have none. */}
      {!spot && FLAGS.plannerV3 ? (() => {
        const p = b.positions[pos];
        const pe = exercises.find((e) => e.group === b.group && (e.teamExerciseId ?? e.exerciseId) === p?.exerciseId);
        return pe?.notes && noteLines(pe.notes).some(isGeneratedLine) ? <CoachingNote notes={pe.notes} variant="athlete" /> : null;
      })() : null}
      <Text
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${pause === 'paused' ? 'Paused, ' : ''}Rotate in ${state.secondsLeft} seconds${lastTick ? '' : `, next Position ${next + 1}, ${myPositionName(b, next, exercises)}`}`}
        style={{ fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'], minHeight: 48 }}
      >
        {lastTick && !pause ? `Block ends in ${clock}` : `${pauseWord(pause)} ${clock}${lastTick ? '' : ` → Position ${next + 1} (${myPositionName(b, next, exercises)})`}`}
      </Text>
      <Text style={{ fontSize: 13, color: colors.muted }}>{b.positions.map((_, i) => (i === pos ? `[${i + 1} You]` : `${i + 1}`)).join('  ')}</Text>
    </View>
  );
}

/** Today (F54): the rack rotation card with this athlete's start positions. */
export function RotationTodayLive({ teamId, session, exercises }: { teamId: string; session: Session; exercises: ResolvedExercise[] }) {
  const { rack } = useRotation(teamId, session);
  return <RotationToday session={session} rack={rack} exercises={exercises} />;
}
