import { router, Stack, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import RackBoard from '../../components/RackBoard';
import StationControls from '../../components/StationControls';
import { Body, Button, Card, colors, H2, Note, Row, Text } from '../../components/ui';
import { LEVEL_NAME } from '../../lib/athlete';
import { backend, Member } from '../../lib/backend';
import { dateKey, today } from '../../lib/calendar';
import { showAlert } from '../../lib/dialog';
import { autoAssign, rackCountFor } from '../../lib/racks';
import type { RackDraft } from '../../lib/rackMoves';
import { useTeams } from '../../lib/team';
import { FLAGS } from '../../lib/flags';
import { emptyHere, HereState, loadHere, presentIds, saveHere, syncRacks, toggleHere } from '../../lib/whosHere';

const POLL_MS = 15000;

/**
 * 2.4.3 founder override: Start today's workout (coach). 1) Who's here: everyone starts not here; today's check-in marks
 * an athlete here (only whether one exists is read), and the coach can mark anyone here or not here (late arrivals too).
 * 2) Build racks from who's here (balanced). After that, late check-ins join the smallest rack on their own and the coach
 * can still drag anyone. 3) Start: the rotation or stations controls, and the board. Who's here stays on this device.
 */
export default function StartWorkout() {
  const { teamId } = useLocalSearchParams<{ teamId: string }>();
  const t = useTeams();
  const team = t.teams.find((x) => x.id === teamId);
  const roster: Member[] = (teamId && t.members[teamId]) || [];
  const day = dateKey(today());
  const [st, setSt] = useState<HereState>(() => emptyHere(day));
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [racks, setRacks] = useState<RackDraft[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [polled, setPolled] = useState(false);
  // 2.5.0 (rackPick): racks come from picks and the coach's placing; late arrivals join only once the clock has started.
  const [sizes, setSizes] = useState<number[] | null>(null);
  const [started, setStarted] = useState(false);

  // Device-only Who's here.
  useEffect(() => {
    let alive = true;
    loadHere(teamId, day).then((s) => alive && setSt(s));
    return () => {
      alive = false;
    };
  }, [teamId, day]);
  const update = (s: HereState) => {
    setSt(s);
    saveHere(teamId, s);
  };

  // Today's check-ins (ids only) and the saved racks, polled while this screen is open.
  const poll = useCallback(async () => {
    try {
      const [r, rk, counts, run] = await Promise.all([
        backend.listReadiness(teamId, day),
        backend.listRacks(teamId, day),
        FLAGS.rackPick ? backend.rackCounts(teamId, day) : Promise.resolve(null),
        FLAGS.rackPick ? backend.getStationRun(teamId, day) : Promise.resolve(null),
      ]);
      setChecked(new Set(r.map((x) => x.userId)));
      setPolled(true);
      const sorted = rk.sort((a, b) => a.sortOrder - b.sortOrder);
      setRacks(sorted.map((x) => ({ name: x.name, userIds: x.userIds, size: x.maxSize ?? null })));
      if (counts) setSizes(sorted.map((x) => counts.find((c) => c.groupId === x.id)?.rackSize ?? 4));
      setStarted(!!run);
    } catch {
      /* offline: keep the last values */
    }
  }, [teamId, day]);
  useEffect(() => {
    Promise.resolve().then(poll);
    const id = setInterval(poll, POLL_MS);
    return () => clearInterval(id);
  }, [poll]);

  const ids = roster.map((m) => m.userId);
  const nameOf = (u: string) => roster.find((m) => m.userId === u)?.name ?? (team?.kind === 'general' ? 'Client' : 'Athlete');
  const present = presentIds(ids, checked, st);
  const picks = FLAGS.rackPick && team?.kind !== 'general';
  const built = picks ? started : st.builtDay === day;

  // After today's racks are built: keep them in step with Who's here (late arrivals in, "not here" out).
  const presentKey = [...present].sort().join();
  useEffect(() => {
    if (!built || !racks || !roster.length || !polled) return;
    const res = syncRacks(racks, present, new Set(st.away), picks ? sizes ?? undefined : undefined);
    if (!res) return;
    backend
      .saveRacks(teamId, res.racks, day)
      .then(() => {
        setRacks(res.racks);
        if (res.added.length) setNote(res.added.map((a) => `${nameOf(a.userId)} → ${res.racks[a.rack].name}`).join(' · '));
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built, presentKey, racks?.length, roster.length, polled, sizes?.join()]);

  if (!team) return <Body muted>Team not found.</Body>;
  const g = team.kind === 'general';
  const word = g ? 'client' : 'athlete';

  async function build() {
    const chosen = roster.filter((m) => present.has(m.userId));
    if (!chosen.length) return;
    const count = racks?.length ? Math.min(racks.length, chosen.length) : rackCountFor(chosen.length, 'size', 3);
    const groups = autoAssign(
      chosen.map((m) => ({ userId: m.userId, level: m.level ?? null, position: m.position ?? null, groupId: m.groupId ?? null })),
      count,
      'balanced',
    );
    const next = groups.map((x, i) => ({ name: racks?.[i]?.name ?? `Rack ${i + 1}`, userIds: x.map((a) => a.userId) }));
    const go = async () => {
      setBusy(true);
      try {
        await backend.saveRacks(teamId, next, day);
        setRacks(next);
        update({ ...st, builtDay: day });
        setNote(null);
      } catch (e) {
        showAlert("Couldn't save racks", e instanceof Error ? e.message : 'Try again.');
      } finally {
        setBusy(false);
      }
    };
    if (racks?.some((r) => r.userIds.length)) {
      showAlert('Replace current racks?', `Racks are rebuilt from the ${chosen.length} ${word}${chosen.length === 1 ? '' : 's'} who are here.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace', onPress: () => void go() },
      ]);
    } else await go();
  }

  const here = roster.filter((m) => present.has(m.userId));
  const notHere = roster.filter((m) => !present.has(m.userId));
  const row = (m: Member, isHere: boolean) => (
    <Pressable
      key={m.userId}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isHere }}
      onPress={() => update(toggleHere(st, m.userId, !isHere))}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}
    >
      <Text style={{ fontSize: 18 }}>{isHere ? '☑' : '☐'}</Text>
      <Text style={{ flex: 1 }}>{m.name}</Text>
      {checked.has(m.userId) && !st.away.includes(m.userId) ? <Text style={{ fontSize: 12, color: colors.muted }}>Checked in</Text> : null}
      {m.level ? <Text style={{ fontSize: 12, color: colors.muted }}>{LEVEL_NAME[m.level]}</Text> : null}
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen options={{ title: 'Start workout' }} />
      <View style={{ flex: 1 }}>
        <ScrollBody>
          <Card>
            <H2>{`Who's here · ${here.length} of ${roster.length}`}</H2>
            <Text style={{ fontSize: 13, color: colors.muted }}>
              {`${g ? 'Clients' : 'Athletes'} show as here when they check in on their phone (scan the code on the board). Tap a name to mark someone here or not here, like a late arrival. This list stays on this device and isn't saved as attendance.`}
            </Text>
            {here.map((m) => row(m, true))}
            {notHere.length ? <Text style={{ fontSize: 13, fontWeight: '600', marginTop: 6 }}>Not checked in yet</Text> : null}
            {notHere.map((m) => row(m, false))}
          </Card>

          {picks ? null : (
          <Card>
            <H2>Racks</H2>
            <Button title={built ? 'Rebuild racks from who’s here' : 'Build racks from who’s here'} disabled={busy || !here.length} onPress={build} />
            {built ? <Text style={{ fontSize: 13, color: colors.muted }}>{`Late arrivals join the smallest rack when they check in or you mark them here.`}</Text> : null}
            {note ? <Note>{note}</Note> : null}
          </Card>
          )}
          {picks && note ? <Note>{note}</Note> : null}
          {racks?.length ? (
            <RackBoard
              racks={racks}
              roster={roster.filter((m) => present.has(m.userId) || racks.some((r) => r.userIds.includes(m.userId)))}
              general={g}
              onChange={(next) => {
                setRacks(next);
                backend.saveRacks(teamId, next, day).catch((e) => showAlert("Couldn't save racks", e instanceof Error ? e.message : 'Try again.'));
              }}
              onRename={(i, name) => {
                const next = racks.map((r, k) => (k === i ? { ...r, name } : r));
                setRacks(next);
                backend.saveRacks(teamId, next, day).catch(() => {});
              }}
            />
          ) : null}

          <H2>Start</H2>
          <StationControls team={team} />
          <Row style={{ gap: 8, flexWrap: 'wrap' }}>
            <View style={{ flex: 1, minWidth: 150 }}>
              <Button
                kind="secondary"
                title="Open coach board"
                onPress={() => {
                  if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(`${window.location.pathname.replace(/\/start\/[^/]+\/?$/, '')}/board/${team.id}`, '_blank', 'noopener');
                  else router.push(`/board/${team.id}`);
                }}
              />
            </View>
            <View style={{ flex: 1, minWidth: 150 }}>
              <Button kind="ghost" title="View workout" onPress={() => router.push({ pathname: '/today/[teamId]', params: { teamId: team.id } })} />
            </View>
          </Row>
        </ScrollBody>
      </View>
    </View>
  );
}

function ScrollBody({ children }: { children: ReactNode }) {
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 16 }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}
