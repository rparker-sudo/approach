import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useTeamProgramFor } from '../../components/EffortBoard';
import SessionView from '../../components/SessionView';
import { Body, Card, colors, H2, Screen, Text } from '../../components/ui';
import { today } from '../../lib/calendar';
import { isGeneral } from '../../lib/general';
import { resolveSession } from '../../lib/resolve';
import { BATTERY_LABEL } from '../../lib/testing';
import { ALL, useTeams } from '../../lib/team';
import { previewLevel, todaySession } from '../../lib/todayWorkout';

/**
 * 2.4.3 (coachTools243): today's whole workout for a team, from coach home. One section per group that has its own
 * program (else the team program). The team-level preview (resolved at the program's experience, as the session
 * editor's preview does). Coach-only screen; never on a board.
 */
export default function TodayWorkout() {
  const { teamId } = useLocalSearchParams<{ teamId: string }>();
  const t = useTeams();
  const team = t.teams.find((x) => x.id === teamId);
  const programFor = useTeamProgramFor(teamId ?? '');
  if (!team) return <Screen><Body muted>Team not found.</Body></Screen>;
  const general = isGeneral(team);
  const groups = t.groups[team.id] ?? [];
  const keys = [ALL, ...groups.map((g) => g.id)];
  const seen = new Set<string>();
  const sections = keys
    .map((k) => {
      const prog = programFor(k === ALL ? null : k);
      if (!prog || seen.has(prog.id)) return null;
      seen.add(prog.id);
      return { key: k, label: k === ALL ? null : groups.find((g) => g.id === k)?.name ?? null, prog, ...todaySession(prog, general) };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  const dateLine = today().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

  return (
    <Screen>
      <Stack.Screen options={{ title: "Today's workout" }} />
      <Text style={{ fontSize: 13, color: colors.muted }}>{`${team.name} · ${dateLine}`}</Text>
      {!sections.length ? <Body muted>No program yet. Build one from the Team screen.</Body> : null}
      {sections.map((x) => (
        <View key={x.key} style={{ gap: 12 }}>
          {sections.length > 1 || x.label ? <H2>{x.label ?? 'Team'}</H2> : null}
          {x.test ? (
            <Card>
              <Text style={{ fontSize: 16, fontWeight: '700' }}>{`Testing day: ${BATTERY_LABEL[x.test]}`}</Text>
              <Text style={{ fontSize: 13, color: colors.muted }}>Run it from the Testing screen.</Text>
            </Card>
          ) : x.onBreak && !x.session ? (
            <Card>
              <Text style={{ fontSize: 16, fontWeight: '700' }}>Break. No lifting today.</Text>
            </Card>
          ) : !x.session ? (
            <Card>
              <Text style={{ fontSize: 16, fontWeight: '700' }}>No workout today.</Text>
              <Text style={{ fontSize: 13, color: colors.muted }}>Rest day.</Text>
            </Card>
          ) : (
            <TodaySection prog={x.prog} session={x.session} />
          )}
        </View>
      ))}
    </Screen>
  );
}

function TodaySection({ prog, session }: { prog: NonNullable<ReturnType<ReturnType<typeof useTeamProgramFor>>>; session: NonNullable<ReturnType<typeof todaySession>['session']> }) {
  const resolved = resolveSession(prog, session, { level: previewLevel(prog), logs: [], minor: true }, today());
  const format = session.format === 'rack_rotation' ? ' · Rack rotation' : session.format === 'stations' ? ' · Stations' : '';
  return (
    <>
      <Text style={{ fontSize: 20, fontWeight: '700' }}>{session.name}</Text>
      <Text style={{ fontSize: 13, color: colors.muted }}>{`${session.focus}${format} · About ${resolved.estMinutes} min`}</Text>
      <SessionView program={prog} session={session} resolved={resolved} viewer="coach" />
    </>
  );
}
