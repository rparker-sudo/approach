import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { backend, isDemoMode } from '../lib/backend';
import { useStore } from '../lib/store';
import { teamProgramId, useTeams } from '../lib/team';
import { formatDate } from '../lib/util';
import ScreenHeader from './ScreenHeader';
import CreateTeamFlow from './general/CreateTeamFlow';
import { gateState, isGeneral } from '../lib/general';
import { Ticker } from './fx';
import { Body, Button, Card, colors, Field, fonts, H2, Icon, NetTape, Note, Pill, Row, Text } from './ui';
import { useTeamProgramFor } from './EffortBoard';
import { FLAGS } from '../lib/flags';
import { todaySession } from '../lib/todayWorkout';
import type { Team } from '../lib/backend';

/** Monday 00:00 of this week. */
export function weekStart(d = new Date()) {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
}

/** Coach home: the teams this coach manages. */
export default function TeamHome() {
  const { data } = useStore();
  const { account, teams, members, logs, postedFor, hasUnposted, syncing, lastError, refresh, createTeam, trainerStatus } = useTeams();
  const [creating, setCreating] = useState(false);
  const insets = useSafeAreaInsets();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      const t = await createTeam(name);
      setName('');
      setAdding(false);
      router.push(`/team/${t.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't create the team.");
    } finally {
      setBusy(false);
    }
  }

  const since = weekStart().toISOString();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 16, paddingTop: insets.top + 12, paddingBottom: 48, gap: 16 }}
      refreshControl={<RefreshControl refreshing={syncing} onRefresh={refresh} tintColor={colors.muted} />}
      keyboardShouldPersistTaps="handled"
    >
      <ScreenHeader title="Team" subtitle={account ? `Coach ${account.name}` : data.profile?.name} />

      {!account ? (
        <Card>
          <NetTape />
          <H2>Sign in to manage teams</H2>
          <Body muted>Create a team for your athletes or clients. They join with your code.</Body>
          <Button title="Sign in or create account" onPress={() => router.push('/account')} />
        </Card>
      ) : (
        <>
          {isDemoMode ? (
            <Note>Demo mode: teams live on this device only. Connect Supabase to sync with athletes&apos; phones.</Note>
          ) : null}
          {lastError ? <Text style={{ color: colors.errorText, fontSize: 13 }}>{lastError}</Text> : null}
          {backend.needsUpdate?.() ? (
            <Note>
              Your database needs the 2.0 update for groups, the team calendar and check-ins. In Supabase → SQL Editor, run
              supabase/migrations/002_approach_2.sql (see the README). Everything else keeps working.
            </Note>
          ) : null}

          {teams.length === 0 && !adding && !creating ? (
            <Card>
              <NetTape />
              <H2>No teams yet</H2>
              <Body muted>Make a team for each roster, like Varsity or JV. Athletes join with the team&apos;s code.</Body>
            </Card>
          ) : null}

          {teams.map((t) => {
            const roster = members[t.id] ?? [];
            if (isGeneral(t)) {
              // 2.3.0: a general team's card (Trainer/Client wording; gate state instead of the volleyball workout status).
              const gate = gateState(trainerStatus[t.id], (data.openSeen ?? []).includes(t.id));
              const programs = data.programs.filter((p) => p.teamId === t.id && !p.groupKey?.startsWith('draft:')).length;
              return (
                <Pressable key={t.id} accessibilityRole="button" onPress={() => router.push(`/team/${t.id}`)}>
                  <Card>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <H2>{t.name}</H2>
                        <Text style={{ fontSize: 13, color: colors.muted }}>
                          {roster.length} {roster.length === 1 ? 'client' : 'clients'} · Code {t.joinCode}
                        </Text>
                      </View>
                      <Icon name="chevron.right" size={14} color={colors.faint} />
                    </Row>
                    <Row style={{ gap: 6, flexWrap: 'wrap' }}>
                      {gate === 'not_open' ? <Pill text="Not open yet" /> : gate === 'paused' ? <Pill text="Paused" bg={colors.day.game} /> : gate === 'terms' ? <Pill text="Trainer Terms changed" bg={colors.day.game} /> : null}
                      <Pill text={`${programs} ${programs === 1 ? 'program' : 'programs'} posted`} />
                    </Row>
                    <TodayLine team={t} />
                  </Card>
                </Pressable>
              );
            }
            const weekLogs = (logs[t.id] ?? []).filter((l) => l.date >= since);
            const trained = new Set(weekLogs.map((l) => l.userId)).size;
            const local = data.programs.find((p) => p.id === teamProgramId(t.id));
            const tp = postedFor(t.id);
            const status = hasUnposted(t.id) && (local || tp) ? 'Changes not posted' : tp ? `Posted ${formatDate(tp.updatedAt)}` : 'No workout posted';
            const programName = local?.name ?? tp?.program.name;
            return (
              <Pressable key={t.id} accessibilityRole="button" onPress={() => router.push(`/team/${t.id}`)}>
                <Card>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <H2>{t.name}</H2>
                      <Text style={{ fontSize: 13, color: colors.muted }}>
                        {roster.length} {roster.length === 1 ? 'athlete' : 'athletes'} · Code {t.joinCode}
                      </Text>
                    </View>
                    {colors.redesign && roster.length ? (
                      // 2.5.0 F75 (coach only): ScoreNumber with ticker; a check at 100% replaces the achievement pill.
                      <View accessible accessibilityLabel={`${trained}/${roster.length} trained this week`} style={{ alignItems: 'flex-end' }}>
                        <Row style={{ gap: 4 }}>
                          {trained === roster.length ? <Icon name="checkmark" size={16} color={colors.ink} /> : null}
                          <Ticker value={trained} render={(n) => <Text style={{ fontFamily: fonts.display, fontSize: 32, lineHeight: 36 }}>{`${n}/${roster.length}`}</Text>} />
                        </Row>
                        <Text style={{ fontSize: 12, color: colors.muted }}>trained this week</Text>
                      </View>
                    ) : null}
                    <Icon name="chevron.right" size={14} color={colors.faint} />
                  </Row>
                  <Row style={{ gap: 6, flexWrap: 'wrap' }}>
                    <Pill text={status} bg={status === 'Changes not posted' ? colors.day.game : undefined} />
                    {roster.length && !colors.redesign ? (
                      <Pill
                        text={`${trained}/${roster.length} trained this week`}
                        achievement={trained > 0 && trained === roster.length}
                      />
                    ) : null}
                  </Row>
                  {programName ? <Text style={{ fontSize: 13, color: colors.muted }}>{programName}</Text> : null}
                  <TodayLine team={t} />
                </Card>
              </Pressable>
            );
          })}

          {adding ? (
            <Card>
              <H2>New team</H2>
              <Field placeholder="Team name, e.g. Varsity" value={name} onChangeText={setName} autoFocus maxLength={60} />
              {error ? <Text style={{ color: colors.errorText, fontSize: 13 }}>{error}</Text> : null}
              <Row>
                <View style={{ flex: 1 }}>
                  <Button kind="ghost" title="Cancel" onPress={() => setAdding(false)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button title={busy ? 'Creating…' : 'Create'} disabled={!name.trim() || busy} onPress={add} />
                </View>
              </Row>
            </Card>
          ) : creating ? (
            <CreateTeamFlow
              onCancel={() => setCreating(false)}
              volleyball={() => {
                setCreating(false);
                setAdding(true);
              }}
            />
          ) : (
            <Button title="New team" icon="plus" onPress={() => setCreating(true)} />
          )}
        </>
      )}
    </ScrollView>
  );
}

/**
 * 2.4.3 (coachTools243): today's session on the team card, with "View workout" (the whole day's workout). The team
 * program's session (group programs show on the workout screen).
 */
function TodayLine({ team }: { team: Team }) {
  const programFor = useTeamProgramFor(team.id);
  if (!FLAGS.coachTools243) return null;
  const prog = programFor(null);
  if (!prog) return null;
  const { session, test, onBreak } = todaySession(prog, isGeneral(team));
  const text = test ? 'Today: Testing day' : session ? `Today: ${session.name}` : onBreak ? 'Today: Break' : 'Today: Rest day';
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <Text style={{ fontSize: 14, fontWeight: '600', flex: 1 }} numberOfLines={1}>
        {text}
      </Text>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`View today's workout for ${team.name}`}
        onPress={(e) => {
          e.stopPropagation?.();
          router.push({ pathname: '/today/[teamId]', params: { teamId: team.id } });
        }}
        style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}
      >
        <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink, textDecorationLine: 'underline' }}>View workout</Text>
      </Pressable>
    </Row>
  );
}
