import { router } from 'expo-router';
import { effortText, isMaxEffort, MAX_EFFORT_EXPLAINER } from '../lib/presentation';
import { Pressable } from 'react-native';
import { CoachingNote, CooldownCard, SessionSummary } from './Coaching';
import VersionLine, { DroppedLine, NotesLines } from './VersionLine';
import WarmupCard from './WarmupCard';
import { Body, Card, colors, display, H2, Text } from './ui';
import { cooldownMinutes } from '../lib/coaching';
import { CATEGORY_LABEL, getExercise } from '../lib/exercises';
import { FLAGS } from '../lib/flags';
import { INTENSITY_LABEL, TALK_TEST } from '../lib/general';
import { formatRest } from '../lib/generator';
import type { ResolvedSession } from '../lib/resolve';
import { SESSION_TYPE_LABEL, sessionType, warmupMinutes } from '../lib/warmup';
import type { Program, Session } from '../lib/types';

/**
 * A whole session, read-only: warm-up, summary, every exercise (sets × reps · effort · rest, notes, cue), cooldown.
 * Used by the athlete's session screen (their resolved version, G-1) and, from 2.4.3, by the coach's "Today's workout"
 * (the team-level preview). Never used on a board.
 */
export default function SessionView({ program, session, resolved, viewer }: { program: Program; session: Session; resolved: ResolvedSession; viewer: 'athlete' | 'coach' }) {
  const general = !!program.general;
  const cd = resolved.exercises.filter((e) => e.group === 'CD');
  return (
    <>
      {resolved.warmup ? (
        <WarmupCard
          warmup={resolved.warmup}
          minutes={Math.round(warmupMinutes(resolved.warmup, { phase: program.phase, home: resolved.home }))}
          typeLabel={SESSION_TYPE_LABEL[sessionType({ ...session, exercises: resolved.exercises })]}
          done={[]}
          coachWord={general ? 'trainer' : 'coach'}
        />
      ) : null}
      <SessionSummary lines={resolved.summary} />
      {resolved.exercises.filter((e) => e.group !== 'CD').map((e, i) => {
        const info = getExercise(e.exerciseId);
        if (e.cardio) {
          return (
            <Card key={`${e.exerciseId}-${i}`} style={{ gap: 6 }}>
              <Text style={[display(12), { color: colors.muted }]}>Cardio</Text>
              <H2>{`${info.name} · ${e.cardio.minutes} min · ${INTENSITY_LABEL[e.cardio.intensity]}`}</H2>
              <Text style={{ fontSize: 13, color: colors.muted }}>{TALK_TEST[e.cardio.intensity]}</Text>
              {e.notes ? <Text style={{ fontSize: 13 }}>Trainer: {e.notes}</Text> : null}
            </Card>
          );
        }
        return (
          <Card key={`${e.exerciseId}-${i}`} style={{ gap: 6 }}>
            <Text style={[display(12), { color: colors.muted }]}>{CATEGORY_LABEL[info.category]}</Text>
            <Pressable accessibilityRole="link" onPress={() => router.push(`/exercise/${info.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <H2>{info.name}</H2>
            </Pressable>
            {viewer === 'athlete' ? <VersionLine exerciseId={e.exerciseId} teamExerciseId={e.teamExerciseId} teamId={program.teamId} /> : null}
            <Text style={{ fontSize: 16, fontWeight: '600' }}>
              {e.sets} × {e.reps} <Text style={{ fontSize: 13, color: colors.muted }}>· {viewer === 'athlete' ? effortText(e.effort) : e.effort} · Rest {formatRest(e.restSecResolved)}</Text>
            </Text>
            {viewer === 'athlete' && isMaxEffort(e.effort) ? <Body muted style={{ fontSize: 13 }}>{MAX_EFFORT_EXPLAINER}</Body> : null}
            {e.notes ? <CoachingNote notes={e.notes} variant={viewer} prefix={FLAGS.plannerV3 && resolved.summary ? null : viewer === 'coach' ? null : general ? 'Trainer' : 'Coach'} /> : null}
            <Body muted style={{ fontSize: 13 }}>{info.cue}</Body>
          </Card>
        );
      })}
      {cd.length ? (
        <CooldownCard rows={cd} minutes={cooldownMinutes(cd)} together={session.format === 'rack_rotation' || session.format === 'stations'} coachSet={resolved.source === 'coach'} done={false} />
      ) : null}
      <DroppedLine count={resolved.dropped} />
      <NotesLines notes={resolved.notes} />
    </>
  );
}
