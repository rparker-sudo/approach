import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  Account,
  backend,
  Attendance,
  AttendanceKind,
  BackendError,
  BoardNameMode,
  canLog,
  canShareCheckIns,
  canTest,
  Group,
  NO_PERMS,
  LiveProgress,
  Member,
  MemberLevel,
  Perms,
  Readiness,
  SignUpInput,
  Team,
  TeamCalendar,
  TeamLog,
  TeamProgram,
  TeamSettings,
  TestResult,
  TestSession,
  TrainerConfirmations,
  TrainerStatus,
} from './backend';
import { isGeneral } from './general';
import { addDays, dateKey, today } from './calendar';
import { LEVEL_OF, setCurrentUserId } from './athlete';
import { isLow } from './readiness';
import { levelTable } from './resolve';
import { withTeamWarmup } from './warmupTeam';
import { useStore } from './store';
import { needsV3Rollover, rolloverV3 } from './rollover';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { allLevelOffKeys, clearLevelOffKeys, restoreLevelOffKeys, type LevelKeyRow } from './levelKeys';
import type { AppData, CalendarEvent, LocalTeamCalendar, Position, Program, ReadinessEntry, TestBattery } from './types';

/**
 * Team sync: keeps this device in step with the server.
 *  - Athletes: the posted workout for their group (or the whole team) is mirrored
 *    into their programs as "team-<teamId>" and becomes their plan. The team calendar
 *    (matches, lightened days) is merged in. Logged workouts and check-ins are sent up.
 *  - Coaches: teams, groups, rosters, one workout per group, the shared calendar,
 *    today's readiness and recent athlete logs.
 */

export const ALL = 'all';

/** Local program id for a team workout. Athletes always use the whole-team id. */
export const teamProgramId = (teamId: string, groupKey: string = ALL) =>
  groupKey === ALL ? `team-${teamId}` : `team-${teamId}-${groupKey}`;

/** 2.3.0 general teams: a program the trainer is building, not yet posted to anyone (target chosen at Post, F36). */
export const isDraftKey = (groupKey?: string) => !!groupKey?.startsWith('draft:');

const postedKey = (teamId: string, groupKey: string = ALL) => `${teamId}:${groupKey}`;

/** Position → suggested group (for "Auto-create by position"). */
export const POSITION_GROUPS: { name: string; positions: Position[] }[] = [
  { name: 'Hitters', positions: ['Outside Hitter', 'Opposite'] },
  { name: 'Middles', positions: ['Middle Blocker'] },
  { name: 'Setters', positions: ['Setter'] },
  { name: 'Liberos / DS', positions: ['Libero / DS'] },
];

export type ReadinessSummary = {
  checkedIn: number;
  roster: number;
  low: Readiness[];
  pain: Readiness[];
  /** Coach should consider lightening the day. */
  suggest: boolean;
};

// "Run down" rule shared with testing-day eligibility (P6.4).
export { isLow } from './readiness';

/** Suggest lightening when ≥ 3 athletes, or ≥ 30% of those checked in, are run down. */
export function summarizeReadiness(list: Readiness[], roster: number): ReadinessSummary {
  const low = list.filter(isLow);
  const pain = list.filter((r) => r.pain);
  const suggest = low.length >= 3 || (list.length >= 2 && low.length / list.length >= 0.3);
  return { checkedIn: list.length, roster, low, pain, suggest };
}

type TeamState = {
  account: Account | null;
  checked: boolean;
  /** The session couldn't be checked (offline): not the same as signed out. */
  accountUnknown: boolean;
  teams: Team[];
  members: Record<string, Member[]>;
  groups: Record<string, Group[]>;
  logs: Record<string, TeamLog[]>;
  /** Today's check-ins (coach). */
  readiness: Record<string, Readiness[]>;
  postedFor: (teamId: string, groupKey?: string) => TeamProgram | undefined;
  syncing: boolean;
  lastError: string | null;
  refresh: () => Promise<void>;
  signUp: (input: SignUpInput) => Promise<Account>;
  signIn: (email: string, password: string) => Promise<Account>;
  /** Log out: back to Welcome (2.2.1 §9). Removes this device's profile; on-device history stays. */
  signOut: () => Promise<void>;
  /** Accept the current Coach Terms (2.2.1 §8). */
  acceptCoachTerms: () => Promise<void>;
  /** Signed in another way (a password-reset link). */
  setSignedIn: (a: Account) => void;
  createTeam: (name: string) => Promise<Team>;
  renameTeam: (teamId: string, name: string) => Promise<void>;
  deleteTeam: (teamId: string) => Promise<void>;
  removeMember: (teamId: string, userId: string) => Promise<void>;
  joinTeam: (code: string) => Promise<Team>;
  leaveTeam: (teamId: string) => Promise<void>;
  /** Coach: send one group's workout (and any calendar changes) to the athletes. */
  postTeamProgram: (teamId: string, groupKey?: string) => Promise<void>;
  /** Coach: send everything unposted for a team. */
  postTeam: (teamId: string) => Promise<void>;
  /** Does the team have changes the athletes haven't got yet? */
  hasUnposted: (teamId: string) => boolean;
  createGroup: (teamId: string, name: string, positionHint?: string | null) => Promise<Group>;
  renameGroup: (groupId: string, name: string) => Promise<void>;
  deleteGroup: (groupId: string) => Promise<void>;
  assignGroup: (teamId: string, userId: string, groupId: string | null) => Promise<void>;
  /** Create Hitters/Middles/Setters/Liberos and put athletes in by position. */
  autoGroupByPosition: (teamId: string) => Promise<void>;
  /** Coach edits the team calendar (shared by every group). Marked unposted. */
  setTeamEvents: (teamId: string, events: CalendarEvent[]) => void;
  /** Coach greenlights (or undoes) a lighter day for a group or the whole team. Posts right away. */
  setLightDay: (teamId: string, groupKey: string, day: string, light: boolean) => Promise<void>;
  /** Athlete daily check-in. */
  checkIn: (entry: Omit<ReadinessEntry, 'sentTo'>) => void;
  /** Athletes: this team's permissions (last known, so it works offline). */
  consentFor: (teamId: string | undefined) => Perms | undefined;
  /** Coach records a minor's form-v2 boxes. */
  recordConsent: (teamId: string, userId: string, perms: Perms) => Promise<void>;
  /** Adults: boxes 2–6 for themselves. */
  setMyChoices: (p: Omit<Perms, 'participation'>) => Promise<void>;
  setBoardNameMode: (mode: BoardNameMode) => Promise<void>;
  updateTeamSettings: (teamId: string, patch: Partial<TeamSettings>) => Promise<void>;
  /** Athlete: share sets done with the coach board (only with boards permission). */
  shareLiveProgress: (p: Omit<LiveProgress, 'userId' | 'updatedAt'>) => void;
  /** Recent attendance (coach: the roster's; athlete: their own), per team. */
  attendance: Record<string, Attendance[]>;
  markAttendance: (a: { teamId: string; userId: string; day: string; kind: AttendanceKind; minutes: number | null }) => Promise<void>;
  /** Today's supervision confirmations per team. */
  testSessions: Record<string, TestSession | undefined>;
  confirmSupervision: (teamId: string, day: string, battery: TestBattery) => Promise<void>;
  /** Test results (coach: the roster's; athlete: their own), per team. */
  testResults: Record<string, TestResult[]>;
  addTestResult: (r: Omit<TestResult, 'id' | 'e1rm' | 'voided'>) => Promise<TestResult>;
  updateTestResult: (teamId: string, id: string, patch: Partial<Pick<TestResult, 'value' | 'reps' | 'voided'>>) => Promise<void>;
  /** Deletes the account on the server; the caller then erases local data. */
  deleteAccount: () => Promise<void>;
  /** v2.2 coach: per-team level info (numbers only, never another team's name), who follows another team's program,
   *  who is returning from a break, and today's testing eligibility (no reason). */
  coachExtras: Record<string, CoachExtras>;
  setMemberLevel: (teamId: string, userId: string, level: number) => Promise<void>;
  /** v2.2 athlete: choose which team's lifting program to follow. */
  setLiftProgram: (teamId: string) => Promise<void>;
  /** 2.3.0 trainers: verification and Terms status per general team (null for volleyball teams). */
  trainerStatus: Record<string, TrainerStatus | null>;
  createGeneralTeam: (name: string, confirmations: TrainerConfirmations) => Promise<Team>;
  acceptTrainerTerms: (teamId: string) => Promise<void>;
  /** 2.3.0 F36: post a program (draft or posted) to all clients, a group, or one client (`client:<uid>`), from startDate. */
  postGeneral: (teamId: string, sourceProgramId: string, targetKey: string, startDate: string) => Promise<void>;
  /** 2.3.0 F40: save the gym equipment profile. */
  setGymEquipment: (teamId: string, equipment: import('./types').Equipment[]) => Promise<void>;
  /** 2.3.0 F43: delete every check-in (server and this phone). */
  deleteMyCheckins: () => Promise<void>;
};

export type CoachExtras = {
  levels: Record<string, MemberLevel>;
  followingOther: string[];
  returning: string[];
  eligibleToday: Record<string, boolean>;
};

const Ctx = createContext<TeamState | null>(null);

const LOG_WINDOW_DAYS = 28;

/** No connection (as opposed to the server refusing this one write). */
function isOffline(e: unknown) {
  return /reach|network|fetch/i.test(e instanceof Error ? e.message : String(e));
}

function message(e: unknown) {
  return e instanceof BackendError || e instanceof Error ? e.message : 'Something went wrong.';
}

/** Light dates that apply to a group: the whole team's plus the group's own. */
function lightFor(cal: { lightDates: Record<string, string[]> } | undefined, groupKey: string): string[] {
  if (!cal) return [];
  return [...new Set([...(cal.lightDates[ALL] ?? []), ...(groupKey === ALL ? [] : cal.lightDates[groupKey] ?? [])])];
}

type Snapshot = { teams: Team[]; posted: TeamProgram[]; calendars: TeamCalendar[]; groups: Record<string, Group[]> };

/** Mirror posted team workouts + team calendars into local programs. */
function applyPosted(d: AppData, role: 'coach' | 'athlete', snap: Snapshot): AppData {
  const teamIds = new Set(snap.teams.map((t) => t.id));
  let programs = d.programs.filter((p) => !p.teamId || teamIds.has(p.teamId)); // drop teams you left / deleted
  const teamCalendars = { ...(d.teamCalendars ?? {}) };

  if (role === 'coach') {
    for (const t of snap.teams) {
      const server = snap.calendars.find((c) => c.teamId === t.id);
      if (!teamCalendars[t.id]?.unposted) {
        // 1.0 kept the calendar inside the team workout; carry those dates over until a team calendar exists.
        const legacy =
          programs.find((p) => p.teamId === t.id && p.events?.length)?.events ??
          snap.posted.find((tp) => tp.teamId === t.id && tp.program.events?.length)?.program.events;
        teamCalendars[t.id] = {
          events: server?.events ?? teamCalendars[t.id]?.events ?? legacy ?? [],
          lightDates: server?.lightDates ?? teamCalendars[t.id]?.lightDates ?? {},
        };
      }
      // Group workouts whose group was deleted go away.
      const keys = new Set([ALL, ...(snap.groups[t.id] ?? []).map((g) => g.id)]);
      // 2.3.0 general teams also keep client programs and drafts.
      const extra = (k: string) => isGeneral(t) && (k.startsWith('client:') || isDraftKey(k));
      programs = programs.filter((p) => p.teamId !== t.id || keys.has(p.groupKey ?? ALL) || extra(p.groupKey ?? ALL));
    }
    for (const tp of snap.posted) {
      const team = snap.teams.find((t) => t.id === tp.teamId);
      const id = teamProgramId(tp.teamId, tp.groupKey);
      const local = programs.find((p) => p.id === id);
      if (local?.unposted) continue; // keep the coach's unposted edits
      if (local?.postedAt === tp.updatedAt) continue;
      const group = (snap.groups[tp.teamId] ?? []).find((g) => g.id === tp.groupKey);
      const mirrored: Program = {
        ...tp.program,
        id,
        teamId: tp.teamId,
        teamName: team?.name,
        groupKey: tp.groupKey,
        groupName: group?.name,
        postedAt: tp.updatedAt,
        unposted: false,
      };
      programs = local ? programs.map((p) => (p.id === id ? mirrored : p)) : [mirrored, ...programs];
    }
    // Every team program shows the (local) team calendar.
    programs = programs.map((p) => {
      if (!p.teamId) return p;
      const cal = teamCalendars[p.teamId];
      const group = (snap.groups[p.teamId] ?? []).find((g) => g.id === p.groupKey);
      const team = snap.teams.find((x) => x.id === p.teamId);
      const gym = isGeneral(team) && team?.gymEquipment?.length ? { equipment: team.gymEquipment } : {};
      return { ...p, ...gym, events: cal?.events ?? p.events, lightDates: lightFor(cal, p.groupKey ?? ALL), groupName: group?.name ?? p.groupName };
    });
  } else {
    // v2.2 (TM-2): one lifting program. Only the program team's workout is mirrored; the other teams add their
    // practices and matches to the schedule, labeled with the team name (breaks only as a label: they don't stop lifting).
    const liftTeam = snap.teams.find((t) => t.isLiftProgram) ?? snap.teams[0];
    const otherEvents: CalendarEvent[] = snap.teams
      .filter((t) => t.id !== liftTeam?.id)
      .flatMap((t) => (snap.calendars.find((c) => c.teamId === t.id)?.events ?? []).map((e) => ({ ...e, teamName: t.name, test: undefined, roomMinutes: undefined })))
      .map(({ test: _t, ...e }) => e);
    for (const t of snap.teams) {
      if (t.id !== liftTeam?.id) {
        programs = programs.filter((p) => p.id !== teamProgramId(t.id) && !(isGeneral(t) && p.teamId === t.id));
        continue;
      }
      if (isGeneral(t)) {
        // 2.3.0 (A4): a client follows every program posted to them: their own, their group's and the whole team's (the
        // server returns only those). Each is its own local program; Today lists every session due (G-1 per session).
        const rank = (k: string) => (k.startsWith('client:') ? 0 : k === ALL ? 2 : 1);
        const mine = snap.posted.filter((x) => x.teamId === t.id).sort((a, b) => rank(a.groupKey) - rank(b.groupKey));
        const ids = new Set(mine.map((x) => teamProgramId(t.id, x.groupKey)));
        programs = programs.filter((p) => p.teamId !== t.id || ids.has(p.id));
        const cal = snap.calendars.find((c) => c.teamId === t.id);
        for (const tp of [...mine].reverse()) {
          const id = teamProgramId(t.id, tp.groupKey);
          const group = (snap.groups[t.id] ?? []).find((g) => g.id === tp.groupKey);
          const mirrored: Program = {
            ...tp.program,
            id,
            teamId: t.id,
            teamName: t.name,
            groupKey: tp.groupKey,
            groupName: group?.name,
            general: true,
            // F40: the gym profile as saved now (removed equipment switches each client to the closest exercise).
            ...(t.gymEquipment?.length ? { equipment: t.gymEquipment } : {}),
            author: t.coachName ?? tp.program.author,
            postedAt: tp.updatedAt,
            unposted: false,
            events: (cal?.events ?? []).filter((e) => e.type === 'break'),
            lightDates: lightFor(cal, tp.groupKey),
          };
          const local = programs.find((p) => p.id === id);
          const same = local && JSON.stringify(local) === JSON.stringify(mirrored);
          if (!same) programs = local ? programs.map((p) => (p.id === id ? mirrored : p)) : [mirrored, ...programs];
        }
        continue;
      }
      const mine = t.myGroupId ? snap.posted.find((tp) => tp.teamId === t.id && tp.groupKey === t.myGroupId) : undefined;
      const tp = mine ?? snap.posted.find((x) => x.teamId === t.id && x.groupKey === ALL);
      const id = teamProgramId(t.id);
      if (!tp) {
        programs = programs.filter((p) => p.id !== id);
        continue;
      }
      const cal = snap.calendars.find((c) => c.teamId === t.id);
      const group = mine ? (snap.groups[t.id] ?? []).find((g) => g.id === mine.groupKey) : undefined;
      const local = programs.find((p) => p.id === id);
      const mirrored: Program = {
        ...tp.program,
        id,
        teamId: t.id,
        teamName: t.name,
        groupKey: tp.groupKey,
        groupName: group?.name,
        author: t.coachName ?? tp.program.author,
        postedAt: tp.updatedAt,
        unposted: false,
        events: [...(cal?.events ?? tp.program.events ?? []).map(({ teamName: _n, ...e }) => e), ...otherEvents],
        lightDates: lightFor(cal, tp.groupKey),
      };
      const same = local && JSON.stringify(local) === JSON.stringify(mirrored);
      if (!same) programs = local ? programs.map((p) => (p.id === id ? mirrored : p)) : [mirrored, ...programs];
    }
  }

  let activeProgramId = d.activeProgramId;
  if (!programs.some((p) => p.id === activeProgramId)) activeProgramId = null;
  let liftTeamId = d.liftTeamId;
  let teamLevels = d.teamLevels;
  if (role === 'athlete') {
    // The program team's workout is the plan (general teams: the client's own program first, then group, then team-wide).
    const liftId = (snap.teams.find((t) => t.isLiftProgram) ?? snap.teams[0])?.id;
    const teamProgram = programs.find((p) => p.teamId && p.teamId === liftId) ?? programs.find((p) => p.teamId);
    if (teamProgram) activeProgramId = teamProgram.id;
    liftTeamId = (snap.teams.find((t) => t.isLiftProgram) ?? snap.teams[0])?.id ?? null;
    teamLevels = Object.fromEntries(snap.teams.map((t) => [t.id, { level: t.myLevel ?? null, confirmed: !!t.myLevelConfirmed, teamName: t.name }]));
  }
  return { ...d, programs, activeProgramId, teamCalendars, liftTeamId, teamLevels };
}

export function TeamProvider({ children }: { children: ReactNode }) {
  const store = useStore();
  const { mutate, data } = store;
  const [account, setAccount] = useState<Account | null>(null);
  // 2.4.0: resolveFor needs the athlete's id for the per-athlete level toggle.
  setCurrentUserId(account?.id);
  const [checked, setChecked] = useState(false);
  const [accountUnknown, setAccountUnknown] = useState(false);
  const [teams, setTeams] = useState<Team[]>([]);
  const [members, setMembers] = useState<Record<string, Member[]>>({});
  const [groups, setGroups] = useState<Record<string, Group[]>>({});
  const [logs, setLogs] = useState<Record<string, TeamLog[]>>({});
  const [readiness, setReadiness] = useState<Record<string, Readiness[]>>({});
  const [posted, setPosted] = useState<Record<string, TeamProgram>>({});
  const postedRef = useRef(posted);
  useEffect(() => {
    postedRef.current = posted;
  }, [posted]);
  const [attendance, setAttendance] = useState<Record<string, Attendance[]>>({});
  const [testSessions, setTestSessions] = useState<Record<string, TestSession | undefined>>({});
  const [testResults, setTestResults] = useState<Record<string, TestResult[]>>({});
  const [coachExtras, setCoachExtras] = useState<Record<string, CoachExtras>>({});
  const [trainerStatus, setTrainerStatus] = useState<Record<string, TrainerStatus | null>>({});
  const [syncing, setSyncing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const accountRef = useRef<Account | null>(account);
  const postProgramRef = useRef<((teamId: string, groupKey: string) => Promise<void>) | null>(null);
  const dataRef = useRef(data);
  const teamsRef = useRef<Team[]>(teams);
  const membersRef = useRef<Record<string, Member[]>>(members);
  // Legal ruling #2: the level-adjust keys this account was given, kept on this device for offline starts.
  const levelKeysKey = account ? `approach.levelKeys.${account.id}` : null;
  const [, setLevelKeysTick] = useState(0);
  useEffect(() => {
    if (!levelKeysKey) return;
    AsyncStorage.getItem(levelKeysKey)
      .then((raw) => {
        if (!raw) return;
        restoreLevelOffKeys(JSON.parse(raw) as LevelKeyRow[]);
        setLevelKeysTick((n) => n + 1);
      })
      .catch(() => {});
  }, [levelKeysKey]);
  // Latest values for async callbacks. Declared before the other effects so it runs first.
  useEffect(() => {
    accountRef.current = account;
    dataRef.current = data;
    teamsRef.current = teams;
    membersRef.current = members;
  });

  const flushLogs = useCallback(async () => {
    // Only teams where the athlete may log (parent consent on file, or an adult).
    const allowed = new Set(teamsRef.current.filter((t) => canLog(t.myPerms)).map((t) => t.id));
    const pending = dataRef.current.logs.filter((l) => l.teamId && !l.synced && allowed.has(l.teamId));
    const sent: string[] = [];
    let refused: string | null = null;
    for (const l of pending) {
      try {
        await backend.addLog(l, l.teamId!);
        sent.push(l.id);
      } catch (e) {
        if (isOffline(e)) break; // try again on the next refresh
        refused = message(e); // this log stays unsent and retries later; it must not hold back the rest
      }
    }
    if (sent.length) {
      mutate((d) => ({ ...d, logs: d.logs.map((l) => (sent.includes(l.id) ? { ...l, synced: true } : l)) }));
    }
    return refused;
  }, [mutate]);

  /** Send today's and yesterday's check-ins to every team that hasn't got them yet (a check-in made offline before midnight still arrives). */
  const flushReadiness = useCallback(async () => {
    const days = [dateKey(addDays(today(), -1)), dateKey(today())];
    let refused: string | null = null;
    for (const day of days) {
      const entry = (dataRef.current.readinessLog ?? []).find((r) => r.day === day);
      if (!entry) continue;
      const sent: string[] = [];
      for (const t of teamsRef.current) {
        if (entry.sentTo.includes(t.id) || !canShareCheckIns(t.myPerms)) continue;
        try {
          await backend.submitReadiness({ teamId: t.id, day, sleep: entry.sleep, soreness: entry.soreness, energy: entry.energy, pain: entry.pain });
          sent.push(t.id);
        } catch (e) {
          if (isOffline(e)) return refused;
          refused = message(e);
        }
      }
      if (sent.length) {
        mutate((d) => ({
          ...d,
          readinessLog: (d.readinessLog ?? []).map((r) => (r.day === day ? { ...r, sentTo: [...new Set([...r.sentTo, ...sent])] } : r)),
        }));
      }
    }
    return refused;
  }, [mutate]);

  const refresh = useCallback(async () => {
    const acct = accountRef.current;
    if (!acct) return;
    setSyncing(true);
    let refused: string | null = null;
    try {
      let t = await backend.listMyTeams();
      // v2.2 1.1: the server doesn't know the athlete's experience, so the app fills in the self-reported level once.
      const exp = dataRef.current.profile?.experience;
      if (acct.role === 'athlete' && exp) {
        const missing = t.filter((x) => x.myLevel == null && !x.myLevelConfirmed);
        if (missing.length) {
          await Promise.all(missing.map((x) => backend.setMySelfLevel(x.id, LEVEL_OF[exp]).catch(() => {})));
          t = await backend.listMyTeams();
        }
      }
      const ids = t.map((x) => x.id);
      const [tps, cals, grp] = await Promise.all([
        backend.getPrograms(ids),
        backend.getCalendars(ids),
        Promise.all(ids.map((id) => backend.listGroups(id))),
      ]);
      const groupMap = Object.fromEntries(ids.map((id, i) => [id, grp[i]]));
      AsyncStorage.setItem(`approach.levelKeys.${acct.id}`, JSON.stringify(allLevelOffKeys())).catch(() => {});
      setTeams(t);
      teamsRef.current = t;
      setGroups(groupMap);
      setPosted(Object.fromEntries(tps.map((p) => [postedKey(p.teamId, p.groupKey), p])));
      mutate((d) => ({
        ...applyPosted(d, acct.role, { teams: t, posted: tps, calendars: cals, groups: groupMap }),
        teamConsent: acct.role === 'athlete' ? Object.fromEntries(t.map((x) => [x.id, x.myPerms ?? { ...NO_PERMS }])) : {},
      }));
      const day = dateKey(today());
      const attSince = dateKey(new Date(Date.now() - 2 * 864e5));
      const [sessions, att] = await Promise.all([backend.getTestSessions(ids, day), Promise.all(ids.map((id) => backend.listAttendance(id, attSince)))]);
      setTestSessions(Object.fromEntries(ids.map((id) => [id, sessions.find((x) => x.teamId === id)])));
      setAttendance(Object.fromEntries(ids.map((id, i) => [id, att[i]])));
      if (acct.role === 'coach') {
        // 2.4.1 R-5: a posted 2.3.0-generated team program whose block has ended continues with a v3 block; the coach's app
        // rebuilds and posts it (no action needed). Coach-built programs are never touched (needsV3Rollover).
        for (const tp of tps) {
          if (!needsV3Rollover(tp.program)) continue;
          const local = dataRef.current.programs.find((x) => x.id === teamProgramId(tp.teamId, tp.groupKey));
          const base = local && !local.unposted ? local : { ...tp.program, id: teamProgramId(tp.teamId, tp.groupKey), teamId: tp.teamId, groupKey: tp.groupKey };
          const next = rolloverV3(base);
          mutate((d) => ({ ...d, programs: d.programs.some((x) => x.id === next.id) ? d.programs.map((x) => (x.id === next.id ? { ...next, unposted: true } : x)) : [...d.programs, { ...next, unposted: true }] }));
          dataRef.current = { ...dataRef.current, programs: dataRef.current.programs.some((x) => x.id === next.id) ? dataRef.current.programs.map((x) => (x.id === next.id ? { ...next, unposted: true } : x)) : [...dataRef.current.programs, { ...next, unposted: true }] };
          await postProgramRef.current?.(tp.teamId, tp.groupKey).catch(() => {});
        }
        const since = new Date(Date.now() - LOG_WINDOW_DAYS * 864e5).toISOString();
        const [m, l, r, tr] = await Promise.all([
          Promise.all(ids.map((id) => backend.listMembers(id))),
          Promise.all(ids.map((id) => backend.listTeamLogs(id, since))),
          Promise.all(ids.map((id) => backend.listReadiness(id, day))),
          Promise.all(ids.map((id) => backend.listTestResults(id))),
        ]);
        setMembers(Object.fromEntries(ids.map((id, i) => [id, m[i]])));
        setLogs(Object.fromEntries(ids.map((id, i) => [id, l[i]])));
        setReadiness(Object.fromEntries(ids.map((id, i) => [id, r[i]])));
        setTestResults(Object.fromEntries(ids.map((id, i) => [id, tr[i]])));
        const extras = await Promise.all(
          ids.map(async (id): Promise<CoachExtras> => {
            const [lv, fo, ret, el] = await Promise.all([
              backend.memberLevels(id, levelTable(tps.filter((p) => p.teamId === id).map((p) => p.program))),
              backend.membersFollowingOther(id),
              backend.membersReturning(id),
              backend.testingEligibility(id, day),
            ]);
            return { levels: Object.fromEntries(lv.map((x) => [x.userId, x])), followingOther: fo, returning: ret, eligibleToday: el };
          }),
        );
        setCoachExtras(Object.fromEntries(ids.map((id, i) => [id, extras[i]])));
        const gs = await Promise.all(t.map((x) => (isGeneral(x) ? backend.trainerStatus(x.id).catch(() => null) : Promise.resolve(null))));
        setTrainerStatus(Object.fromEntries(ids.map((id, i) => [id, gs[i]])));
      } else {
        const tr = await Promise.all(t.map((x) => (canTest(x.myPerms) ? backend.listTestResults(x.id, acct.id) : Promise.resolve([] as TestResult[]))));
        setTestResults(Object.fromEntries(ids.map((id, i) => [id, tr[i]])));
        // P6.7: the latest strength check per lift sets starting weights (even if it's lower).
        mutate((d) => ({ ...d, strengthEstimates: latestEstimates(tr.flat()) }));
        const logErr = await flushLogs();
        const checkInErr = await flushReadiness();
        refused = logErr ?? checkInErr;
      }
      setLastError(refused); // a write the server refused stays shown
    } catch (e) {
      setLastError(message(e));
    } finally {
      setSyncing(false);
    }
  }, [mutate, flushLogs, flushReadiness]);

  // Restore the signed-in account on launch.
  useEffect(() => {
    backend
      .getAccount()
      .then((a) => setAccount(a))
      .catch(() => {
        setAccount(null);
        setAccountUnknown(true);
      })
      .finally(() => setChecked(true));
  }, []);

  // The signed-in account decides coach vs athlete mode (and age) on this device.
  useEffect(() => {
    if (!account) return;
    const age = account.birthYear != null ? { birthYear: account.birthYear, isMinor: account.isMinor ?? true } : {};
    mutate((d) =>
      d.profile &&
      (!d.profile.hasAccount ||
        d.profile.role !== account.role ||
        (account.name && d.profile.name !== account.name) ||
        (account.birthYear != null && (d.profile.birthYear !== account.birthYear || d.profile.isMinor !== (account.isMinor ?? true))))
        ? { ...d, profile: { ...d.profile, role: account.role, name: account.name || d.profile.name, hasAccount: true, ...age } }
        : d,
    );
    // Accounts from before 2.1: send the age answered on this device once.
    const p = dataRef.current.profile;
    if (account.birthYear == null && p?.birthYear != null) {
      backend
        .setBirthYear(p.birthYear, p.isMinor ?? true)
        .then((a) => setAccount(a))
        .catch(() => {});
    }
  }, [account, mutate]);

  // Refresh when the account changes and whenever the app comes back to the foreground.
  useEffect(() => {
    if (!account) return;
    // Fetching from the server is syncing with an external system.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [account, refresh]);

  // Live updates while the app is open.
  const teamKey = teams.map((t) => t.id).join(',');
  useEffect(() => {
    if (!account || !teamKey) return;
    return backend.subscribe(teamKey.split(','), () => refresh());
  }, [account, teamKey, refresh]);

  // Send newly logged team workouts and check-ins right away.
  const pendingCount = data.logs.filter((l) => l.teamId && !l.synced).length;
  useEffect(() => {
    if (account?.role === 'athlete' && pendingCount > 0) flushLogs();
  }, [account, pendingCount, flushLogs]);
  const todayEntry = (data.readinessLog ?? []).find((r) => r.day === dateKey(today()));
  const readinessPending = !!todayEntry && teams.some((t) => canShareCheckIns(t.myPerms) && !todayEntry.sentTo.includes(t.id));
  useEffect(() => {
    if (account?.role === 'athlete' && readinessPending) flushReadiness();
  }, [account, readinessPending, flushReadiness]);

  const postCalendarIfNeeded = useCallback(
    async (teamId: string, force = false) => {
      const cal = dataRef.current.teamCalendars?.[teamId];
      if (!cal || (!cal.unposted && !force)) return;
      await backend.postCalendar({ teamId, events: cal.events, lightDates: cal.lightDates });
      mutate((d) => ({ ...d, teamCalendars: { ...(d.teamCalendars ?? {}), [teamId]: { ...cal, unposted: false } } }));
    },
    [mutate],
  );

  const postProgram = useCallback(
    async (teamId: string, groupKey: string) => {
      const local = dataRef.current.programs.find((p) => p.id === teamProgramId(teamId, groupKey));
      if (!local) throw new BackendError('Build a workout for this group first.');
      // 2.4.0 (§1.1, D-045): no builder blocks at post (effort, circuits, stations, weekly days). Only the §0.2 items
      // (consent, verification, testing rules) still stop anything, and those live in their own flows and the server.
      // F50: stamp the team's default warm-up and limited-space setting into sessions the coach hasn't edited.
      const settings = teamsRef.current.find((x) => x.id === teamId)?.settings;
      const tpl = settings?.defaultWarmup === 'template' && settings.defaultWarmupTemplateId
        ? (await backend.listWarmupTemplates(teamId).catch(() => [])).find((w) => w.id === settings.defaultWarmupTemplateId)
        : undefined;
      const local2 = { ...local, sessions: local.sessions.map((ses) => withTeamWarmup(ses, settings, tpl)) };
      const team = teamsRef.current.find((t) => t.id === teamId);
      // The calendar travels separately (team_calendars); per-date lift choices stay with the program.
      const { unposted: _u, postedAt: _p, lightDates: _l, ...program } = local2;
      const tp = await backend.postProgram(teamId, groupKey, { ...program, author: accountRef.current?.name, forName: team?.name });
      mutate((d) => ({
        ...d,
        programs: d.programs.map((p) => (p.id === local.id ? { ...p, unposted: false, postedAt: tp.updatedAt } : p)),
      }));
      setPosted((s) => ({ ...s, [postedKey(teamId, groupKey)]: tp }));
      // The new program may have exercises the level table didn't cover (2.2.1 J1): refresh this team's adjustments.
      const progs = [tp.program, ...Object.values(postedRef.current).filter((p) => p.teamId === teamId && p.groupKey !== groupKey).map((p) => p.program)];
      backend
        .memberLevels(teamId, levelTable(progs))
        .then((lv) => setCoachExtras((cur) => (cur[teamId] ? { ...cur, [teamId]: { ...cur[teamId], levels: Object.fromEntries(lv.map((x) => [x.userId, x])) } } : cur)))
        .catch(() => {});
    },
    [mutate],
  );
  useEffect(() => {
    postProgramRef.current = postProgram;
  }, [postProgram]);


  /** Update the coach's local team calendar and copy it onto every program of that team. */
  const writeCalendar = useCallback(
    (teamId: string, fn: (c: LocalTeamCalendar) => LocalTeamCalendar, unposted: boolean) => {
      mutate((d) => {
        const cur = d.teamCalendars?.[teamId] ?? { events: [], lightDates: {} };
        const next = { ...fn(cur), unposted };
        return {
          ...d,
          teamCalendars: { ...(d.teamCalendars ?? {}), [teamId]: next },
          programs: d.programs.map((p) => (p.teamId === teamId ? { ...p, events: next.events, lightDates: lightFor(next, p.groupKey ?? ALL) } : p)),
        };
      });
    },
    [mutate],
  );

  /** Forget the account's team data on this device (sign out / account deleted). */
  const clearTeamState = useCallback(() => {
    setAccount(null);
    setTeams([]);
    setMembers({});
    setGroups({});
    setLogs({});
    setReadiness({});
    setPosted({});
    setAttendance({});
    setTestSessions({});
    setTestResults({});
    setCoachExtras({});
    setTrainerStatus({});
    mutate((d) => {
      const programs = d.programs.filter((p) => !p.teamId);
      return {
        ...d,
        programs,
        teamCalendars: {},
        teamConsent: {},
        teamLevels: {},
        liftTeamId: null,
        activeProgramId: programs.some((p) => p.id === d.activeProgramId) ? d.activeProgramId : null,
      };
    });
  }, [mutate]);

  const value = useMemo<TeamState>(
    () => ({
      account,
      checked,
      accountUnknown,
      teams,
      members,
      groups,
      logs,
      readiness,
      postedFor: (teamId, groupKey = ALL) => posted[postedKey(teamId, groupKey)],
      syncing,
      lastError,
      refresh,
      async signUp(input) {
        const a = await backend.signUp(input);
        setAccount(a);
        return a;
      },
      async signIn(email, password) {
        const a = await backend.signIn(email, password);
        setAccountUnknown(false);
        setAccount(a);
        return a;
      },
      async signOut() {
        await backend.signOut();
        clearLevelOffKeys();
        clearTeamState();
        mutate((d) => ({ ...d, profile: null }));
      },
      async acceptCoachTerms() {
        const a = await backend.acceptCoachTerms();
        setAccount(a);
      },
      setSignedIn(a) {
        setAccountUnknown(false);
        setAccount(a);
      },
      async deleteAccount() {
        await backend.deleteMyAccount();
        clearTeamState();
      },
      consentFor(teamId) {
        if (!teamId) return undefined;
        return teams.find((t) => t.id === teamId)?.myPerms ?? data.teamConsent?.[teamId];
      },
      async recordConsent(teamId, userId, perms) {
        await backend.recordConsent(teamId, userId, perms);
        await refresh();
      },
      async setMyChoices(p) {
        await backend.setMyChoices(p);
        await refresh();
      },
      async setBoardNameMode(mode) {
        const a = await backend.setBoardNameMode(mode);
        setAccount(a);
      },
      async updateTeamSettings(teamId, patch) {
        await backend.updateTeamSettings(teamId, patch);
        await refresh();
      },
      shareLiveProgress(p) {
        const team = teams.find((x) => x.id === p.teamId);
        if (!team?.myPerms?.boards) return;
        backend.shareLiveProgress(p).catch(() => {}); // the board is best-effort
      },
      attendance,
      async markAttendance(a) {
        await backend.markAttendance(a);
        const list = await backend.listAttendance(a.teamId, dateKey(new Date(Date.now() - 2 * 864e5)));
        setAttendance((s) => ({ ...s, [a.teamId]: list }));
      },
      testSessions,
      async confirmSupervision(teamId, day, battery) {
        const ts = await backend.confirmSupervision(teamId, day, battery);
        setTestSessions((s) => ({ ...s, [teamId]: ts }));
      },
      testResults,
      async addTestResult(r) {
        const saved = await backend.addTestResult(r);
        setTestResults((s) => {
          const next = { ...s, [r.teamId]: [...(s[r.teamId] ?? []), saved] };
          if (accountRef.current?.role === 'athlete') mutate((d) => ({ ...d, strengthEstimates: latestEstimates(Object.values(next).flat()) }));
          return next;
        });
        return saved;
      },
      async updateTestResult(teamId, id, patch) {
        await backend.updateTestResult(id, patch);
        const list = await backend.listTestResults(teamId);
        setTestResults((s) => ({ ...s, [teamId]: list }));
      },
      coachExtras,
      async setMemberLevel(teamId, userId, level) {
        await backend.setMemberLevel(teamId, userId, level);
        await refresh();
      },
      async setLiftProgram(teamId) {
        await backend.setLiftProgram(teamId);
        await refresh();
      },
      async createTeam(name) {
        const t = await backend.createTeam(name);
        await refresh();
        return t;
      },
      async renameTeam(teamId, name) {
        await backend.renameTeam(teamId, name);
        await refresh();
      },
      async deleteTeam(teamId) {
        await backend.deleteTeam(teamId);
        await refresh();
      },
      async removeMember(teamId, userId) {
        await backend.removeMember(teamId, userId);
        await refresh();
      },
      async joinTeam(code) {
        const t = await backend.joinTeam(code);
        await refresh();
        return t;
      },
      async leaveTeam(teamId) {
        await backend.leaveTeam(teamId);
        await refresh();
      },
      async postTeamProgram(teamId, groupKey = ALL) {
        await postCalendarIfNeeded(teamId);
        await postProgram(teamId, groupKey);
      },
      async postTeam(teamId) {
        await postCalendarIfNeeded(teamId);
        const unposted = dataRef.current.programs.filter((p) => p.teamId === teamId && !isDraftKey(p.groupKey) && (p.unposted || !posted[postedKey(teamId, p.groupKey ?? ALL)]));
        for (const p of unposted) await postProgram(teamId, p.groupKey ?? ALL);
      },
      hasUnposted(teamId) {
        if (data.teamCalendars?.[teamId]?.unposted) return true;
        return data.programs.some((p) => p.teamId === teamId && !isDraftKey(p.groupKey) && (p.unposted || !posted[postedKey(teamId, p.groupKey ?? ALL)]));
      },
      trainerStatus,
      async setGymEquipment(teamId, equipment) {
        await backend.setGymEquipment(teamId, equipment);
        await refresh();
      },
      async deleteMyCheckins() {
        await backend.deleteMyCheckins();
        mutate((d) => ({ ...d, readinessLog: [] }));
      },
      async createGeneralTeam(name, confirmations) {
        const t = await backend.createGeneralTeam(name, confirmations);
        await refresh();
        return t;
      },
      async acceptTrainerTerms(teamId) {
        await backend.acceptTrainerTerms(teamId);
        await refresh();
      },
      async postGeneral(teamId, sourceProgramId, targetKey, startDate) {
        const source = dataRef.current.programs.find((p) => p.id === sourceProgramId);
        if (!source) throw new BackendError("Couldn't post. Your program is saved as a draft.");
        const id = teamProgramId(teamId, targetKey);
        const groupName = (groups[teamId] ?? []).find((g) => g.id === targetKey)?.name;
        const { draftTarget: _dt, forName: _fn, ...plan } = source;
        const copy: Program = { ...plan, id, teamId, groupKey: targetKey, groupName, startDate, general: true, unposted: true };
        mutate((d) => ({ ...d, programs: [copy, ...d.programs.filter((p) => p.id !== id)] }));
        dataRef.current = { ...dataRef.current, programs: [copy, ...dataRef.current.programs.filter((p) => p.id !== id)] };
        await postCalendarIfNeeded(teamId);
        await postProgram(teamId, targetKey);
        // A draft becomes the posted program.
        if (isDraftKey(source.groupKey)) mutate((d) => ({ ...d, programs: d.programs.filter((p) => p.id !== source.id) }));
      },
      async createGroup(teamId, name, positionHint) {
        const g = await backend.createGroup(teamId, name, positionHint);
        await refresh();
        return g;
      },
      async renameGroup(groupId, name) {
        await backend.renameGroup(groupId, name);
        await refresh();
      },
      async deleteGroup(groupId) {
        await backend.deleteGroup(groupId);
        await refresh();
      },
      async assignGroup(teamId, userId, groupId) {
        await backend.assignGroup(teamId, userId, groupId);
        await refresh();
      },
      async autoGroupByPosition(teamId) {
        const existing = await backend.listGroups(teamId);
        const roster = await backend.listMembers(teamId);
        for (const pg of POSITION_GROUPS) {
          let g = existing.find((x) => x.name === pg.name);
          if (!g) g = await backend.createGroup(teamId, pg.name, pg.positions.join(','));
          for (const m of roster) {
            if (!m.groupId && m.position && pg.positions.includes(m.position)) await backend.assignGroup(teamId, m.userId, g.id);
          }
        }
        await refresh();
      },
      setTeamEvents(teamId, events) {
        writeCalendar(teamId, (c) => ({ ...c, events }), true);
      },
      async setLightDay(teamId, groupKey, day, light) {
        const cur = dataRef.current.teamCalendars?.[teamId] ?? { events: [], lightDates: {} };
        const list = new Set(cur.lightDates[groupKey] ?? []);
        if (light) list.add(day);
        else list.delete(day);
        const next: LocalTeamCalendar = { events: cur.events, lightDates: { ...cur.lightDates, [groupKey]: [...list].sort() } };
        writeCalendar(teamId, () => next, true);
        // The coach's decision goes out right away.
        await backend.postCalendar({ teamId, events: next.events, lightDates: next.lightDates });
        writeCalendar(teamId, () => next, false);
      },
      checkIn(entry) {
        mutate((d) => ({
          ...d,
          readinessLog: [...(d.readinessLog ?? []).filter((r) => r.day !== entry.day), { ...entry, sentTo: [] }].slice(-60),
        }));
      },
    }),
    [account, checked, accountUnknown, teams, members, groups, logs, readiness, posted, attendance, testSessions, testResults, coachExtras, trainerStatus, syncing, lastError, refresh, mutate, data, postCalendarIfNeeded, postProgram, writeCalendar, clearTeamState],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Latest non-voided estimate per tested lift (exercise id → e1RM). Later tests replace earlier ones. */
export function latestEstimates(results: TestResult[]): Record<string, { e1rm: number; day: string }> {
  const out: Record<string, { e1rm: number; day: string }> = {};
  for (const r of [...results].sort((a, b) => a.day.localeCompare(b.day))) {
    if (r.voided || r.e1rm == null) continue;
    out[r.testId] = { e1rm: r.e1rm, day: r.day };
  }
  return out;
}

export function useTeams(): TeamState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTeams must be used inside TeamProvider');
  return v;
}
