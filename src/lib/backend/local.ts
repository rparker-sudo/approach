import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Program, TestBattery, WorkoutLog } from '../types';
import { COACH_TERMS_REASON, COACH_TERMS_VERSION } from '../coachTerms';
import { uid } from '../util';
import { easingFor } from '../resolve';
import {
  Account,
  Attendance,
  Backend,
  BackendError,
  boardName,
  canAttend,
  canBoard,
  canLog,
  canShareCheckIns,
  canTest,
  DEFAULT_TEAM_SETTINGS,
  e1rm,
  EffortInput,
  Group,
  LiveProgress,
  makeJoinCode,
  Member,
  normalizeCode,
  setsDone,
  SignUpInput,
  normalizePerms,
  NO_PERMS,
  Perms,
  permsFromStatus,
  Readiness,
  Team,
  TeamCalendar,
  TeamLog,
  TeamProgram,
  TestResult,
  TestSession,
  Rack,
  StationRun,
  clientOf,
  WarmupTemplate,
} from './types';
import { TRAINER_TERMS_VERSION } from '../trainerTerms';
import { setLevelOffKeys } from '../levelKeys';

/**
 * Demo mode: a pretend server stored on this device. Several accounts can
 * exist on one phone, so a coach and an athlete can try the full team flow
 * by signing out and back in. Nothing leaves the device.
 */

const KEY = 'load-and-launch/demo-server/v1';

type DB = {
  /** 2.2.1 §8: coachTermsVersion / coachTermsAcceptedAt mirror profiles.coach_terms_* (only the user writes them). */
  users: (Account & { password: string; coachTermsVersion?: string | null; coachTermsAcceptedAt?: string | null })[];
  teams: Team[];
  /** 2.4.0 (migration 011 warmup_templates): coach-private warm-up templates. */
  warmupTemplates?: (WarmupTemplate & { createdBy: string })[];
  members: {
    teamId: string;
    userId: string;
    joinedAt: string;
    groupId?: string | null;
    perms?: Perms;
    consentVersion?: number | null;
    consentRecordedAt?: string | null;
    consentRecordedBy?: string | null;
    /** Pass 1 data (migrated to perms on load). */
    consentStatus?: string;
    /** v2.2: level on this team (1–3); levelSetBy null = self-reported. */
    level?: number | null;
    levelSetBy?: string | null;
    levelSetAt?: string | null;
  }[];
  /** v2.2 pass 2: rack groups (D-026). */
  /** 2.5.0: racks are daily (`day`); racks saved before 2.5.0 have none. */
  racks?: (Rack & { teamId: string; day?: string })[];
  /** v2.2 pass 3: shared station timers. */
  stationRuns?: StationRun[];
  /** 2.4.3 rack clocks (demo): one per team, day and rack position. */
  rackClocks?: (StationRun & { rackOrder: number })[];
  /** v2.2: userId → the team whose lift program they follow (same as profiles.lift_program_team_id). */
  liftProgram?: Record<string, string | null>;
  programs: TeamProgram[];
  /** entries: the same JSON the server keeps in workout_logs.entries (2.3.0 F38 reads it for the trainer). */
  logs: (TeamLog & { entries?: WorkoutLog['entries'] })[];
  groups: Group[];
  calendars: TeamCalendar[];
  readiness: Readiness[];
  live: LiveProgress[];
  attendance: Attendance[];
  testSessions: TestSession[];
  tests: TestResult[];
  sessionUserId: string | null;
  /**
   * 2.3.0 (migration 009): the trainer Terms record and verification for general teams, kept apart from Team like the
   * server's column grants. Demo mode has no service role: tests (or a developer) set verifiedAt in demo storage.
   */
  /** 2.4.0 (Legal ruling #2): demo stand-in for the Vault secret 'level_adjust_key'. Never shown or sent anywhere. */
  levelKeySecret?: string;
  trainer?: Record<string, { termsVersion: string; acceptedAt: string; acceptedBy: string; confirmations: Record<string, string>; verifiedAt: string | null; verifiedBy: string | null }>;
};

const EMPTY: DB = {
  users: [],
  teams: [],
  members: [],
  programs: [],
  logs: [],
  groups: [],
  calendars: [],
  readiness: [],
  live: [],
  attendance: [],
  testSessions: [],
  tests: [],
  sessionUserId: null,
};

async function load(): Promise<DB> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const db = { ...EMPTY, ...(JSON.parse(raw) as DB) };
    db.programs = db.programs.map((p) => ({ ...p, groupKey: p.groupKey ?? 'all' })); // 1.0 data
    // 2.0 data: no pain notes (2.1), and memberships start with a consent status like the server's.
    db.readiness = db.readiness.map(({ painNote: _n, ...r }: Readiness & { painNote?: string }) => r);
    // Pass 1 data: one consent status → six permissions (same mapping as migration 004).
    db.members = db.members.map(({ consentStatus, ...m }) => {
      if (m.perms) return m;
      const isMinor = db.users.find((u) => u.id === m.userId)?.isMinor;
      return { ...m, perms: permsFromStatus(consentStatus, isMinor), consentVersion: consentStatus === 'training_only' || consentStatus === 'full' ? 1 : null };
    });
    db.teams = db.teams.map((t) => ({ ...t, kind: t.kind ?? 'volleyball', settings: { ...DEFAULT_TEAM_SETTINGS, ...(t.settings ?? {}) } }));
    // Live progress older than 24 hours is deleted.
    const cutoff = Date.now() - 864e5;
    db.live = db.live.filter((l) => new Date(l.updatedAt).getTime() >= cutoff);
    return db;
  } catch (e) {
    // Never fall back to EMPTY: the next save would write it over every account and team on this device.
    throw new Error(`Couldn't read this device's demo data: ${e instanceof Error ? e.message : e}`);
  }
}

async function save(db: DB) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* storage unavailable: demo data lasts until reload */
  }
  listeners.forEach((l) => l());
}

const listeners = new Set<() => void>();

const coachTermsOk = (u?: DB['users'][number]) => !!u && u.coachTermsVersion === COACH_TERMS_VERSION && !!u.coachTermsAcceptedAt;

function publicAccount(u: DB['users'][number]): Account {
  const { password: _pw, coachTermsVersion: _v, coachTermsAcceptedAt: _at, ...rest } = u;
  return { ...rest, ...(u.role === 'coach' ? { coachTermsAccepted: coachTermsOk(u) } : {}) };
}

async function me(db?: DB) {
  const d = db ?? (await load());
  const u = d.users.find((x) => x.id === d.sessionUserId);
  if (!u) throw new BackendError('Sign in first.');
  return { db: d, user: u };
}

const thisYear = () => new Date().getFullYear();

/** Same rule as the server's minor_from(): the year decides unless it's the one ambiguous year. */
function minorFrom(year: number, clientMinor: boolean) {
  const age = thisYear() - year;
  if (age < 18) return true;
  if (age > 18) return false;
  return clientMinor;
}

function permsOf(db: DB, teamId: string, userId: string): Perms | undefined {
  return db.members.find((m) => m.teamId === teamId && m.userId === userId)?.perms;
}

function isCoach(db: DB, teamId: string, userId: string | null) {
  return db.teams.some((t) => t.id === teamId && t.coachId === userId);
}

/** On boards: boards permission and not hidden (same as the server's on_boards). */
function onBoards(db: DB, teamId: string, userId: string) {
  const u = db.users.find((x) => x.id === userId);
  return canBoard(permsOf(db, teamId, userId)) && (u?.boardNameMode ?? 'short') !== 'hidden';
}

/** Coaches see rows only for current members (2.1); everyone sees their own. */
function visibleTo(db: DB, viewerId: string | null, teamId: string, rowUserId: string) {
  if (rowUserId === viewerId) return true;
  const t = db.teams.find((x) => x.id === teamId);
  return !!t && t.coachId === viewerId && db.members.some((m) => m.teamId === teamId && m.userId === rowUserId);
}

/** Same as the server's lift_team_of(): the athlete's choice if still a member, else the first-joined team. */
function liftTeamOf(db: DB, userId: string): string | null {
  const mine = db.members.filter((m) => m.userId === userId).sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
  const pick = db.liftProgram?.[userId];
  if (pick && mine.some((m) => m.teamId === pick)) return pick;
  return mine[0]?.teamId ?? null;
}

/** Lower level across the athlete's teams (Q-7). */
function resolveLevelOf(db: DB, userId: string): number | null {
  const lv = db.members.filter((m) => m.userId === userId && m.level != null).map((m) => m.level!);
  return lv.length ? Math.min(...lv) : null;
}

const plusDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
const isoDow = (day: string) => (new Date(`${day}T12:00:00`).getDay() + 6) % 7;

function onBreak(db: DB, teamId: string, day: string) {
  const cal = db.calendars.find((c) => c.teamId === teamId);
  return !!cal?.events.some((e) => e.type === 'break' && day >= e.date && day <= (e.endDate ?? e.date));
}

/** Same as has_match_within_48h(): any team's game or tournament on day..day+2 (calendar, or the usual week of the whole-team program). */
function matchWithin48h(db: DB, userId: string, day: string) {
  for (const m of db.members.filter((x) => x.userId === userId)) {
    const events = db.calendars.find((c) => c.teamId === m.teamId)?.events ?? [];
    const week = db.programs.find((p) => p.teamId === m.teamId && p.groupKey === 'all')?.program.volleyballWeek;
    for (let k = 0; k <= 2; k++) {
      const d = plusDays(day, k);
      const onDay = events.filter((e) => e.date === d && e.type !== 'break');
      if (onDay.some((e) => e.type === 'game' || e.type === 'tournament')) return true;
      if (!onDay.length && week && (week[isoDow(d)] === 'game' || week[isoDow(d)] === 'tournament')) return true;
    }
  }
  return false;
}

/** Same as the server's can_load_test(): returns no reason. */
function canLoadTest(db: DB, userId: string, day: string, teamId?: string | null): boolean {
  const team = teamId ?? liftTeamOf(db, userId);
  if (!team) return false;
  const tm = db.members.find((m) => m.teamId === team && m.userId === userId);
  if (!tm || !canTest(tm.perms)) return false;
  if (matchWithin48h(db, userId, day) || onBreak(db, team, day)) return false;
  if (db.readiness.some((r) => r.userId === userId && r.day === day && (r.pain || (r.sleep + r.energy + (6 - r.soreness)) / 3 <= 2 || r.soreness >= 4))) {
    return false;
  }
  const minor = db.users.find((u) => u.id === userId)?.isMinor ?? true;
  if (minor) {
    const coachId = db.teams.find((t) => t.id === team)?.coachId;
    if (tm.level == null || tm.level < 2 || !tm.levelSetBy || tm.levelSetBy !== coachId) return false;
    if (db.members.some((o) => o.userId === userId && o.teamId !== team && o.level === 1 && o.levelSetBy)) return false;
  } else if ((resolveLevelOf(db, userId) ?? 2) < 2) return false;
  return true;
}

/** Leaving or being removed from a team removes the athlete from its racks (the rack keeps its name). */
function dropFromRacks(db: DB, teamId: string, userId: string) {
  db.racks = (db.racks ?? []).map((r) => (r.teamId === teamId ? { ...r, userIds: r.userIds.filter((u) => u !== userId) } : r));
}

const isGeneralTeam = (db: DB, teamId: string) => db.teams.find((t) => t.id === teamId)?.kind === 'general';

/** Same as the server's general_team_open(): verified by the service role. */
const generalOpen = (db: DB, teamId: string) => !!db.trainer?.[teamId]?.verifiedAt;

/** Same as general_team_can_post(): open and on the current trainer Terms. */
const generalCanPost = (db: DB, teamId: string) => generalOpen(db, teamId) && db.trainer?.[teamId]?.termsVersion === TRAINER_TERMS_VERSION;

/** Demo stand-in for public.level_off_key(): a keyed hash of team id + user id under this device's secret. */
function keyedLevelKey(secret: string, teamId: string, userId: string): string {
  const str = `${secret}:${teamId}:${userId}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    h1 = Math.imul(h1 ^ str.charCodeAt(i), 16777619) >>> 0;
    h2 = Math.imul(h2 ^ str.charCodeAt(str.length - 1 - i), 2246822519) >>> 0;
  }
  return `k${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/** Same as the 2.3.0 team_programs select policy: volleyball members see every program; general clients see team-wide, own group, own. */
function programVisible(db: DB, viewerId: string | null, p: TeamProgram) {
  if (!isGeneralTeam(db, p.teamId) || isCoach(db, p.teamId, viewerId)) return true;
  const m = db.members.find((x) => x.teamId === p.teamId && x.userId === viewerId);
  if (!m) return false;
  return p.groupKey === 'all' || (!!m.groupId && p.groupKey === m.groupId) || clientOf(p.groupKey) === viewerId;
}

/** Local YYYY-MM-DD (same as calendar dateKey; kept here so the demo backend has no app imports). */
function localDay(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 2.5.0, as migration 018: the day must be within a day of today. */
function checkDay(day: string) {
  if (day < localDay(-1) || day > localDay(1)) throw new BackendError('That day is out of range.');
}

/**
 * 2.5.0, as rack_counts(): the day's first rack call. If the day has no racks, the last day's names and sizes carry
 * over, empty; past days (and racks saved before 2.5.0) go with their members.
 */
/** Returns whether anything changed, so readers save (and wake board listeners) only then; saving on every read looped the board. */
function rollRacks(db: DB, teamId: string, day: string, coach: boolean): boolean {
  const all = db.racks ?? [];
  const before = all.length;
  let added = 0;
  if (!all.some((r) => r.teamId === teamId && r.day === day)) {
    const past = all.filter((r) => r.teamId === teamId && (!r.day || r.day < day));
    const last = past.map((r) => r.day ?? '').sort().pop();
    if (last !== undefined) {
      const src = past.filter((r) => (r.day ?? '') === last);
      all.push(...src.map((r) => ({ id: uid(), teamId, name: r.name, sortOrder: r.sortOrder, maxSize: r.maxSize ?? null, day, userIds: [] })));
      added = src.length;
    }
  }
  // Only the coach's calls delete past days (migration 018; an athlete's wrong date must not wipe today).
  db.racks = coach ? all.filter((r) => !(r.teamId === teamId && (!r.day || r.day < day))) : all;
  return added > 0 || db.racks.length !== before + added;
}

/** 2.5.0 Rack size: the rack's own, else 3 on a load-test day, else the team default, else 4. */
function rackSizeOf(db: DB, teamId: string, day: string, r: { maxSize?: number | null }): number {
  if (r.maxSize != null) return r.maxSize;
  if (db.testSessions.some((x) => x.teamId === teamId && x.day === day && (x.battery === 'full' || x.battery === 'mid'))) return 3;
  return db.teams.find((t) => t.id === teamId)?.settings.rackSize ?? 4;
}

/** 2.4.3: the athlete's rack position (sort order) on a team, as the server's my_rack_order (2.5.0: today's racks only). */
function rackOrderOf(db: DB, teamId: string, userId: string): number | null {
  const racks = (db.racks ?? []).filter((r) => r.teamId === teamId && !!r.day && r.day >= localDay(-1) && r.day <= localDay(1)).sort((a, b) => a.sortOrder - b.sortOrder);
  const r = racks.find((x) => x.userIds.includes(userId));
  return r ? r.sortOrder : null;
}

function coachOf(db: DB, teamId: string, userId: string) {
  const t = db.teams.find((x) => x.id === teamId);
  if (!t) throw new BackendError("That team doesn't exist anymore.");
  if (t.coachId !== userId) throw new BackendError('Only the team coach can do that.');
  return t;
}

export const localBackend: Backend = {
  mode: 'local',

  async getAccount() {
    const db = await load();
    const u = db.users.find((x) => x.id === db.sessionUserId);
    return u ? publicAccount(u) : null;
  },

  async signUp(input: SignUpInput) {
    const db = await load();
    const email = input.email.trim().toLowerCase();
    if (!email.includes('@')) throw new BackendError('Enter a valid email address.');
    if (input.password.length < 6) throw new BackendError('Use a password with at least 6 characters.');
    if (db.users.some((u) => u.email === email)) throw new BackendError('That email already has an account. Sign in instead.');
    if (thisYear() - input.birthYear < 13) throw new BackendError('Not eligible.');
    const isMinor = minorFrom(input.birthYear, input.isMinor);
    const role = input.role === 'coach' && !isMinor ? input.role : ('athlete' as const);
    const terms = role === 'coach' && input.coachTermsVersion === COACH_TERMS_VERSION;
    const user = {
      id: uid(),
      email,
      name: input.name.trim(),
      // Coach accounts are for adults 18 and older.
      role,
      position: input.position ?? null,
      birthYear: input.birthYear,
      isMinor,
      password: input.password,
      coachTermsVersion: terms ? COACH_TERMS_VERSION : null,
      coachTermsAcceptedAt: terms ? new Date().toISOString() : null,
    };
    db.users.push(user);
    db.sessionUserId = user.id;
    await save(db);
    return publicAccount(user);
  },

  async signIn(email, password) {
    const db = await load();
    const u = db.users.find((x) => x.email === email.trim().toLowerCase());
    if (!u || u.password !== password) throw new BackendError("That email and password don't match. Try again.");
    db.sessionUserId = u.id;
    await save(db);
    return publicAccount(u);
  },

  async requestPasswordReset() {
    throw new BackendError("Demo mode can't send email. Accounts here are saved on this device only.");
  },

  async consumeAuthLink() {
    return null;
  },

  async updatePassword(password) {
    const { db, user } = await me();
    if (password.length < 6) throw new BackendError('Use a password with at least 6 characters.');
    user.password = password;
    await save(db);
  },

  async acceptCoachTerms() {
    const { db, user } = await me();
    if (user.role !== 'coach') throw new BackendError('The Coach Terms are for coach accounts.');
    const u = user as DB['users'][number];
    if (!(u.coachTermsVersion === COACH_TERMS_VERSION && u.coachTermsAcceptedAt)) u.coachTermsAcceptedAt = new Date().toISOString();
    u.coachTermsVersion = COACH_TERMS_VERSION;
    await save(db);
    return publicAccount(u);
  },

  async signOut() {
    const db = await load();
    db.sessionUserId = null;
    await save(db);
  },

  async updateAccount(patch) {
    const { db, user } = await me();
    Object.assign(user, patch);
    await save(db);
    return publicAccount(user);
  },

  async setBirthYear(year, clientMinor) {
    const { db, user } = await me();
    if (thisYear() - year < 13) throw new BackendError('Not eligible.');
    if (user.birthYear == null) {
      user.birthYear = year;
      user.isMinor = minorFrom(year, clientMinor);
    }
    if (user.isMinor === false) {
      db.members = db.members.map((m) =>
        m.userId === user.id && !m.perms?.participation ? { ...m, perms: { ...(m.perms ?? NO_PERMS), participation: true } } : m,
      );
    }
    await save(db);
    return publicAccount(user);
  },

  async deleteMyAccount() {
    const { db, user } = await me();
    const owned = new Set(db.teams.filter((t) => t.coachId === user.id).map((t) => t.id));
    const gone = (teamId: string, userId?: string) => owned.has(teamId) || userId === user.id;
    db.users = db.users.filter((u) => u.id !== user.id);
    db.teams = db.teams.filter((t) => !owned.has(t.id));
    db.members = db.members
      .filter((m) => !gone(m.teamId, m.userId))
      .map((m) => (m.consentRecordedBy === user.id ? { ...m, consentRecordedBy: null } : m));
    db.programs = db.programs.filter((p) => !owned.has(p.teamId));
    db.logs = db.logs.filter((l) => !gone(l.teamId, l.userId));
    db.groups = db.groups.filter((g) => !owned.has(g.teamId));
    db.calendars = db.calendars.filter((c) => !owned.has(c.teamId));
    db.readiness = db.readiness.filter((r) => !gone(r.teamId, r.userId));
    db.live = db.live.filter((r) => !gone(r.teamId, r.userId));
    db.attendance = db.attendance.filter((r) => !gone(r.teamId, r.userId));
    db.testSessions = db.testSessions.filter((r) => !owned.has(r.teamId));
    db.tests = db.tests.filter((r) => !gone(r.teamId, r.userId));
    db.sessionUserId = null;
    await save(db);
  },

  async setBoardNameMode(mode) {
    const { db, user } = await me();
    user.boardNameMode = mode;
    await save(db);
    return publicAccount(user);
  },

  async setMyChoices(p) {
    const { db, user } = await me();
    if (user.isMinor !== false) throw new BackendError("Your coach records these from your parent's form.");
    const perms = normalizePerms({ ...p, participation: true });
    db.members = db.members.map((m) =>
      m.userId === user.id ? { ...m, perms, consentVersion: 2, consentRecordedAt: new Date().toISOString(), consentRecordedBy: user.id } : m,
    );
    await save(db);
  },

  async listMyTeams() {
    const { db, user } = await me();
    const ids =
      user.role === 'coach'
        ? db.teams.filter((t) => t.coachId === user.id).map((t) => t.id)
        : db.members.filter((m) => m.userId === user.id).map((m) => m.teamId);
    return db.teams
      .filter((t) => ids.includes(t.id))
      .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) // athletes: joined order (same as the server)
      .map((t) => ({
        ...t,
        coachName: db.users.find((u) => u.id === t.coachId)?.name,
        myGroupId: user.role === 'coach' ? undefined : db.members.find((m) => m.teamId === t.id && m.userId === user.id)?.groupId ?? null,
        myPerms: user.role === 'coach' ? undefined : permsOf(db, t.id, user.id),
        myConsentVersion: user.role === 'coach' ? undefined : db.members.find((m) => m.teamId === t.id && m.userId === user.id)?.consentVersion ?? null,
        ...(user.role === 'coach'
          ? {}
          : (() => {
              const m = db.members.find((x) => x.teamId === t.id && x.userId === user.id);
              return { myLevel: m?.level ?? null, myLevelConfirmed: !!m?.levelSetBy, isLiftProgram: liftTeamOf(db, user.id) === t.id };
            })()),
      }));
  },

  async createTeam(name) {
    const { db, user } = await me();
    if (user.role !== 'coach') throw new BackendError('Only coaches can create teams.');
    let code = makeJoinCode();
    while (db.teams.some((t) => t.joinCode === code)) code = makeJoinCode();
    const team: Team = {
      id: uid(),
      name: name.trim(),
      joinCode: code,
      coachId: user.id,
      coachName: user.name,
      createdAt: new Date().toISOString(),
      settings: { ...DEFAULT_TEAM_SETTINGS },
      kind: 'volleyball',
    };
    db.teams.push(team);
    await save(db);
    return team;
  },

  async createGeneralTeam(name, confirmations) {
    const { db, user } = await me();
    if (user.role !== 'coach') throw new BackendError('Only coaches and trainers can create teams.');
    if (!name.trim()) throw new BackendError('Give your team a name.');
    const c = confirmations as Record<string, unknown>;
    if (!['terms', 'adults_responsible', 'no_cobranding'].every((k) => typeof c?.[k] === 'string' && c[k])) {
      throw new BackendError('Tick all three boxes to create a general team.');
    }
    let code = makeJoinCode();
    while (db.teams.some((t) => t.joinCode === code)) code = makeJoinCode();
    const now = new Date().toISOString();
    const team: Team = {
      id: uid(),
      name: name.trim(),
      joinCode: code,
      coachId: user.id,
      coachName: user.name,
      createdAt: now,
      settings: { ...DEFAULT_TEAM_SETTINGS, effortBoard: false },
      kind: 'general',
    };
    db.teams.push(team);
    db.trainer = {
      ...(db.trainer ?? {}),
      [team.id]: { termsVersion: TRAINER_TERMS_VERSION, acceptedAt: now, acceptedBy: user.id, confirmations: { ...confirmations }, verifiedAt: null, verifiedBy: null },
    };
    await save(db);
    return team;
  },

  async trainerStatus(teamId) {
    const { db, user } = await me();
    if (!isCoach(db, teamId, user.id) || !isGeneralTeam(db, teamId)) return null;
    const r = db.trainer?.[teamId];
    return { verifiedAt: r?.verifiedAt ?? null, termsVersion: r?.termsVersion ?? null, currentTerms: TRAINER_TERMS_VERSION };
  },

  async acceptTrainerTerms(teamId) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id);
    const r = db.trainer?.[teamId];
    if (!r) throw new BackendError('Only general teams have trainer Terms.');
    r.termsVersion = TRAINER_TERMS_VERSION;
    r.acceptedAt = new Date().toISOString();
    r.acceptedBy = user.id;
    await save(db);
  },

  async renameTeam(teamId, name) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id).name = name.trim();
    await save(db);
  },

  async deleteTeam(teamId) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id);
    db.teams = db.teams.filter((t) => t.id !== teamId);
    db.members = db.members.filter((m) => m.teamId !== teamId);
    db.programs = db.programs.filter((p) => p.teamId !== teamId);
    db.logs = db.logs.filter((l) => l.teamId !== teamId);
    db.groups = db.groups.filter((g) => g.teamId !== teamId);
    db.calendars = db.calendars.filter((c) => c.teamId !== teamId);
    db.readiness = db.readiness.filter((r) => r.teamId !== teamId);
    db.live = db.live.filter((r) => r.teamId !== teamId);
    db.attendance = db.attendance.filter((r) => r.teamId !== teamId);
    db.testSessions = db.testSessions.filter((r) => r.teamId !== teamId);
    db.tests = db.tests.filter((r) => r.teamId !== teamId);
    db.racks = (db.racks ?? []).filter((r) => r.teamId !== teamId);
    await save(db);
  },

  async listMembers(teamId) {
    const { db } = await me();
    return db.members
      .filter((m) => m.teamId === teamId)
      .map((m): Member => {
        const u = db.users.find((x) => x.id === m.userId);
        return {
          userId: m.userId,
          name: u?.name ?? 'Athlete',
          position: u?.position ?? null,
          joinedAt: m.joinedAt,
          groupId: m.groupId ?? null,
          isMinor: u?.isMinor ?? null,
          perms: m.perms ?? { ...NO_PERMS },
          consentVersion: m.consentVersion ?? null,
          level: m.level ?? null,
          levelConfirmed: !!m.levelSetBy,
          levelSetAt: m.levelSetAt ?? null,
        };
      });
  },

  async removeMember(teamId, userId) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id);
    db.members = db.members.filter((m) => !(m.teamId === teamId && m.userId === userId));
    dropFromRacks(db, teamId, userId);
    await save(db);
  },

  async setMySelfLevel(teamId, level) {
    const { db, user } = await me();
    const m = db.members.find((x) => x.teamId === teamId && x.userId === user.id);
    if (!m || m.level != null || m.levelSetBy) return;
    m.level = level;
    await save(db);
  },

  async setMemberLevel(teamId, userId, level) {
    const { db, user } = await me();
    if (!isCoach(db, teamId, user.id)) throw new BackendError('Only the team coach can set levels.');
    const m = db.members.find((x) => x.teamId === teamId && x.userId === userId);
    if (!m) throw new BackendError("That athlete isn't on the team.");
    m.level = level;
    m.levelSetBy = user.id;
    m.levelSetAt = new Date().toISOString();
    await save(db);
  },

  async memberLevels(teamId, table = {}) {
    const { db, user } = await me();
    if (!isCoach(db, teamId, user.id)) return [];
    // 2.2.1 J1 (same as member_levels): only the adjusted exercises, never another team's level.
    return db.members
      .filter((m) => m.teamId === teamId)
      .map((m) => {
        const lvl = resolveLevelOf(db, m.userId);
        const adjusted: Record<string, string | null> = {};
        if (m.level != null && lvl != null && lvl < m.level) {
          for (const [k, row] of Object.entries(table)) {
            if (Array.isArray(row) && row.length === 3 && row[lvl - 1] !== row[m.level - 1]) adjusted[k] = row[lvl - 1];
          }
        }
        return { userId: m.userId, teamLevel: m.level ?? null, confirmed: !!m.levelSetBy, setAt: m.levelSetAt ?? null, adjusted };
      });
  },

  async setLiftProgram(teamId) {
    const { db, user } = await me();
    if (teamId && !db.members.some((m) => m.teamId === teamId && m.userId === user.id)) throw new BackendError("You're not on that team.");
    db.liftProgram = { ...(db.liftProgram ?? {}), [user.id]: teamId };
    await save(db);
  },

  async membersFollowingOther(teamId) {
    const { db, user } = await me();
    if (!isCoach(db, teamId, user.id)) return [];
    return db.members.filter((m) => m.teamId === teamId && liftTeamOf(db, m.userId) !== teamId).map((m) => m.userId);
  },

  async membersReturning(teamId) {
    const { db, user } = await me();
    if (!isCoach(db, teamId, user.id)) return [];
    // Demo mode only has team log summaries, so this uses every team's logs on this device (the server uses the athlete's whole history).
    return db.members
      .filter((m) => m.teamId === teamId)
      .filter((m) => {
        const logs = db.logs.filter((l) => l.userId === m.userId).map((l) => ({ date: l.date }) as WorkoutLog);
        return easingFor(logs).active;
      })
      .map((m) => m.userId);
  },

  async testingEligibility(teamId, day) {
    const { db, user } = await me();
    if (!isCoach(db, teamId, user.id)) return {};
    return Object.fromEntries(db.members.filter((m) => m.teamId === teamId).map((m) => [m.userId, canLoadTest(db, m.userId, day, teamId)]));
  },

  async recordConsent(teamId, userId, perms) {
    const { db, user } = await me();
    if (!isCoach(db, teamId, user.id)) throw new BackendError('Only the team coach can record consent.');
    if (isGeneralTeam(db, teamId)) throw new BackendError('Clients choose these themselves.');
    if (!coachTermsOk(user as DB['users'][number])) throw new BackendError(COACH_TERMS_REASON);
    if (db.users.find((u) => u.id === userId)?.isMinor === false) throw new BackendError('Adults choose these themselves.');
    const m = db.members.find((x) => x.teamId === teamId && x.userId === userId);
    if (!m) throw new BackendError("That athlete isn't on the team.");
    const p = normalizePerms(perms);
    m.perms = p;
    m.consentVersion = p.participation ? 2 : null;
    m.consentRecordedAt = p.participation ? new Date().toISOString() : null;
    m.consentRecordedBy = p.participation ? user.id : null;
    await save(db);
  },

  async setGymEquipment(teamId, equipment) {
    const { db, user } = await me();
    const t = coachOf(db, teamId, user.id);
    // Same as migration 010: general teams only, known equipment ids only.
    if (t.kind !== 'general') throw new BackendError('Only trainer teams have a gym equipment profile.');
    t.gymEquipment = [...new Set(equipment)];
    await save(db);
  },

  async deleteMyCheckins() {
    const { db, user } = await me();
    const before = db.readiness.length;
    db.readiness = db.readiness.filter((r) => r.userId !== user.id);
    await save(db);
    return before - db.readiness.length;
  },

  async clientLogs(teamId, userId, sinceIso) {
    const db = await load();
    return db.logs
      .filter((l) => l.teamId === teamId && l.userId === userId && l.date >= sinceIso && visibleTo(db, db.sessionUserId, teamId, l.userId))
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((l) => ({ ...l, entries: l.entries ?? [] }));
  },

  async clientCheckins(teamId, userId, sinceDay) {
    const db = await load();
    return db.readiness
      .filter(
        (r) =>
          r.teamId === teamId &&
          r.userId === userId &&
          r.day >= sinceDay &&
          (r.userId === db.sessionUserId || (visibleTo(db, db.sessionUserId, teamId, r.userId) && canShareCheckIns(permsOf(db, teamId, r.userId)))),
      )
      .sort((a, b) => b.day.localeCompare(a.day));
  },

  async listWarmupTemplates(teamId) {
    const { db, user } = await me();
    // Same as the RLS in migration 011: only the team's coach, only their own templates.
    if (!isCoach(db, teamId, user.id)) return [];
    return (db.warmupTemplates ?? [])
      .filter((w) => w.teamId === teamId && w.createdBy === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ createdBy: _c, ...w }) => w);
  },

  async saveWarmupTemplate(teamId, name, items) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id);
    const n = name.trim();
    if (n.length < 1 || n.length > 60) throw new BackendError('Name the template (up to 60 characters).');
    const row = { id: uid(), teamId, name: n, items, createdAt: new Date().toISOString(), createdBy: user.id };
    db.warmupTemplates = [...(db.warmupTemplates ?? []), row];
    await save(db);
    const { createdBy: _c, ...w } = row;
    return w;
  },

  async deleteWarmupTemplate(id) {
    const { db, user } = await me();
    const row = (db.warmupTemplates ?? []).find((w) => w.id === id);
    if (!row || row.createdBy !== user.id) return;
    db.warmupTemplates = (db.warmupTemplates ?? []).filter((w) => w.id !== id);
    for (const t of db.teams) if (t.settings?.defaultWarmupTemplateId === id) t.settings = { ...t.settings, defaultWarmupTemplateId: null };
    await save(db);
  },

  async updateTeamSettings(teamId, patch) {
    const { db, user } = await me();
    const t = coachOf(db, teamId, user.id);
    // Migration 011 trigger: the default template must be one of this team's templates.
    if (patch.defaultWarmupTemplateId && !(db.warmupTemplates ?? []).some((w) => w.id === patch.defaultWarmupTemplateId && w.teamId === teamId)) {
      throw new BackendError('That warm-up template belongs to another team.');
    }
    if (patch.defaultWarmup && !['approach', 'template', 'none'].includes(patch.defaultWarmup)) throw new BackendError('Choose Approach Strength, My template, or None.');
    t.settings = { ...DEFAULT_TEAM_SETTINGS, ...t.settings, ...patch };
    await save(db);
  },

  async boardMembers(teamId) {
    const db = await load();
    const viewer = db.sessionUserId;
    if (!isCoach(db, teamId, viewer) && !db.members.some((m) => m.teamId === teamId && m.userId === viewer)) return [];
    return db.members
      .filter((m) => m.teamId === teamId && onBoards(db, teamId, m.userId) && liftTeamOf(db, m.userId) === teamId)
      .map((m) => {
        const u = db.users.find((x) => x.id === m.userId);
        return { userId: m.userId, boardName: boardName(u?.name ?? '', u?.boardNameMode ?? 'short') ?? 'Athlete', groupId: m.groupId ?? null };
      });
  },

  async shareLiveProgress(p) {
    const { db, user } = await me();
    if (!canBoard(permsOf(db, p.teamId, user.id))) throw new BackendError('Boards are off for you on this team.');
    const row: LiveProgress = { ...p, userId: user.id, updatedAt: new Date().toISOString() };
    db.live = [...db.live.filter((l) => !(l.teamId === p.teamId && l.userId === user.id && l.day === p.day)), row];
    await save(db);
  },

  async listLiveProgress(teamId, day) {
    const db = await load();
    const viewer = db.sessionUserId;
    return db.live.filter(
      (l) => l.teamId === teamId && l.day === day && (l.userId === viewer || (isCoach(db, teamId, viewer) && onBoards(db, teamId, l.userId))),
    );
  },

  async bestsSince(teamId, sinceIso) {
    const db = await load();
    const out: Record<string, number> = {};
    for (const l of db.logs) {
      if (l.teamId === teamId && l.date >= sinceIso && (l.prCount ?? 0) > 0 && visibleTo(db, db.sessionUserId, teamId, l.userId)) {
        out[l.userId] = (out[l.userId] ?? 0) + (l.prCount ?? 0);
      }
    }
    return out;
  },

  async teamEffort(teamId, since) {
    const db = await load();
    const viewer = db.sessionUserId;
    const coach = isCoach(db, teamId, viewer);
    const team = db.teams.find((t) => t.id === teamId);
    if (!coach && !(db.members.some((m) => m.teamId === teamId && m.userId === viewer) && (team?.settings?.effortBoard ?? true))) return [];
    return db.members
      .filter((m) => m.teamId === teamId && (onBoards(db, teamId, m.userId) || m.userId === viewer))
      // 2.2.1 J3 (same as team_effort): teammates only get athletes ranked on this team, plus their own row.
      .filter((m) => coach || m.userId === viewer || liftTeamOf(db, m.userId) === teamId)
      .map((m): EffortInput => {
        const u = db.users.find((x) => x.id === m.userId);
        const me = m.userId === viewer;
        const mode = me && u?.boardNameMode === 'hidden' ? 'short' : u?.boardNameMode ?? 'short';
        const perms = m.perms;
        const sinceMs = new Date(`${since}T00:00:00`).getTime() - 864e5;
        // FA-4 Jump gains: inches gained in touch + broad jump, latest vs first since the start date. Never %.
        let jumpGain: number | null = null;
        if (canTest(perms)) {
          let any = false;
          let sum = 0;
          for (const id of ['touch', 'broad'] as const) {
            const list = db.tests.filter((x) => x.teamId === teamId && x.userId === m.userId && x.testId === id && !x.voided && x.day >= since).sort((a, b) => a.day.localeCompare(b.day));
            if (list.length >= 2) {
              any = true;
              sum += list[list.length - 1].value - list[0].value;
            }
          }
          if (any) jumpGain = Math.round(sum * 10) / 10;
        }
        return {
          userId: m.userId,
          boardName: boardName(u?.name ?? '', mode) ?? 'Athlete',
          groupId: m.groupId ?? null,
          isMe: me,
          ranked: liftTeamOf(db, m.userId) === teamId,
          logs: db.logs
            .filter((l) => l.teamId === teamId && l.userId === m.userId && new Date(l.date).getTime() >= sinceMs)
            .map((l) => ({ at: l.date, session: l.sessionName, minutes: l.durationMin ?? null, kind: l.kind ?? 'lift' })),
          attendance: canAttend(perms)
            ? db.attendance.filter((a) => a.teamId === teamId && a.userId === m.userId && a.day >= since && a.minutes > 0).map((a) => ({ day: a.day, kind: a.kind, minutes: a.minutes }))
            : null,
          jumpGain,
        };
      });
  },

  async boardTests(teamId, day) {
    const db = await load();
    if (!isCoach(db, teamId, db.sessionUserId)) return [];
    return db.members
      .filter((m) => m.teamId === teamId && onBoards(db, teamId, m.userId) && canTest(m.perms))
      .map((m) => {
        const mine = db.tests.filter((x) => x.teamId === teamId && x.userId === m.userId && !x.voided);
        const today = mine.filter((x) => x.day === day);
        const jumps = (['touch', 'broad', 'throw'] as const).filter((id) => today.some((x) => x.testId === id));
        return {
          userId: m.userId,
          jumpsDone: jumps.length,
          strengthDone: today.some((x) => x.reps != null),
          changes: jumps.map((id) => {
            const list = mine.filter((x) => x.testId === id);
            const latest = today.filter((x) => x.testId === id).pop()!;
            const prev = list.filter((x) => x !== latest && x.day <= day && list.indexOf(x) < list.indexOf(latest)).pop();
            return { test: id, unit: latest.unit, delta: prev ? Math.round((latest.value - prev.value) * 10) / 10 : null };
          }),
        };
      });
  },

  async listRacks(teamId, day) {
    const db = await load();
    const viewer = db.sessionUserId;
    checkDay(day);
    if (rollRacks(db, teamId, day, isCoach(db, teamId, viewer))) await save(db);
    const racks = (db.racks ?? []).filter((r) => r.teamId === teamId && r.day === day).sort((a, b) => a.sortOrder - b.sortOrder);
    const strip = ({ teamId: _t, day: _d, ...r }: Rack & { teamId: string; day?: string }) => ({ ...r, maxSize: r.maxSize ?? null });
    if (isCoach(db, teamId, viewer)) return racks.map(strip);
    return racks.map((r) => ({ ...strip(r), userIds: r.userIds.filter((u) => u === viewer) }));
  },

  async saveRacks(teamId, racks, day) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id);
    checkDay(day);
    rollRacks(db, teamId, day, true);
    const current = new Set(db.members.filter((m) => m.teamId === teamId).map((m) => m.userId));
    const placed = new Set<string>();
    const next = racks.map((r, i) => ({
      id: uid(),
      teamId,
      day,
      name: (r.name.trim() || `Rack ${i + 1}`).slice(0, 20),
      sortOrder: i,
      // Rack size never limits the coach; 1–6 or none.
      maxSize: r.size != null && r.size >= 1 && r.size <= 6 ? r.size : null,
      // At most one rack per athlete per team; only current members.
      userIds: r.userIds.filter((u) => current.has(u) && !placed.has(u) && (placed.add(u), true)),
    }));
    db.racks = [...(db.racks ?? []).filter((r) => !(r.teamId === teamId && r.day === day)), ...next];
    await save(db);
  },

  async rackCounts(teamId, day) {
    const { db, user } = await me();
    if (!isCoach(db, teamId, user.id) && !db.members.some((m) => m.teamId === teamId && m.userId === user.id)) throw new BackendError('Not on this team.');
    checkDay(day);
    if (rollRacks(db, teamId, day, isCoach(db, teamId, user.id))) await save(db);
    return (db.racks ?? [])
      .filter((r) => r.teamId === teamId && r.day === day)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((r) => {
        const people = r.userIds.map((u) => db.users.find((x) => x.id === u)).sort((a, b) => (a?.name ?? '').localeCompare(b?.name ?? ''));
        return {
          groupId: r.id,
          name: r.name,
          sortOrder: r.sortOrder,
          rackSize: rackSizeOf(db, teamId, day, r),
          members: r.userIds.length,
          // Board-name rules: consented and not hidden shows the board name; anyone else "Athlete". Never the unplaced.
          names: people.map((p) => (p && onBoards(db, teamId, p.id) ? boardName(p.name, p.boardNameMode ?? 'short') ?? 'Athlete' : 'Athlete')),
          mine: r.userIds.includes(user.id),
        };
      });
  },

  async pickMyRack(teamId, groupId) {
    const { db, user } = await me();
    if (!db.members.some((m) => m.teamId === teamId && m.userId === user.id)) throw new BackendError('Not on this team.');
    if (!canLog(permsOf(db, teamId, user.id))) throw new BackendError('Your coach will place you.');
    const g = (db.racks ?? []).find((r) => r.id === groupId && r.teamId === teamId);
    if (!g || !g.day) throw new BackendError('That rack is gone. Pick another.');
    checkDay(g.day);
    if ((db.stationRuns ?? []).some((r) => r.teamId === teamId && r.day === g.day)) throw new BackendError('Racks are set for today.');
    if (g.userIds.filter((u) => u !== user.id).length >= rackSizeOf(db, teamId, g.day, g)) throw new BackendError('Rack full.');
    db.racks = (db.racks ?? []).map((r) => (r.teamId === teamId ? { ...r, userIds: r.id === g.id ? [...r.userIds.filter((u) => u !== user.id), user.id] : r.userIds.filter((u) => u !== user.id) } : r));
    await save(db);
  },

  async setRackClocksPaused(teamId, day, paused) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id);
    const now = Date.now();
    db.rackClocks = (db.rackClocks ?? []).map((c) => {
      if (c.teamId !== teamId || c.day !== day) return c;
      if (paused) return c.pausedAt ? c : { ...c, pausedAt: new Date(now).toISOString() };
      if (!c.pausedAt) return c;
      return { ...c, pausedAt: null, rotateAt: new Date(new Date(c.rotateAt).getTime() + Math.max(0, now - new Date(c.pausedAt).getTime())).toISOString() };
    });
    await save(db);
  },

  async getStationRun(teamId, day) {
    const db = await load();
    const viewer = db.sessionUserId;
    if (!isCoach(db, teamId, viewer) && !db.members.some((m) => m.teamId === teamId && m.userId === viewer)) return null;
    return (db.stationRuns ?? []).find((r) => r.teamId === teamId && r.day === day) ?? null;
  },

  async saveStationRun(run) {
    const { db, user } = await me();
    coachOf(db, run.teamId, user.id);
    db.stationRuns = [...(db.stationRuns ?? []).filter((r) => !(r.teamId === run.teamId && r.day === run.day)), run];
    await save(db);
  },

  async clearStationRun(teamId, day) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id);
    db.stationRuns = (db.stationRuns ?? []).filter((r) => !(r.teamId === teamId && r.day === day));
    db.rackClocks = (db.rackClocks ?? []).filter((r) => !(r.teamId === teamId && r.day === day));
    await save(db);
  },

  async getMyRackClock(teamId, day) {
    const { db, user } = await me();
    const k = rackOrderOf(db, teamId, user.id);
    if (k == null) return null;
    const c = (db.rackClocks ?? []).find((r) => r.teamId === teamId && r.day === day && r.rackOrder === k);
    if (!c) return null;
    const { rackOrder: _k, ...run } = c;
    return run;
  },

  async listRackClocks(teamId, day) {
    const db = await load();
    if (!isCoach(db, teamId, db.sessionUserId)) return [];
    return (db.rackClocks ?? []).filter((r) => r.teamId === teamId && r.day === day);
  },

  async saveMyRackClock(run, onlyIfAbsent) {
    const { db, user } = await me();
    const k = rackOrderOf(db, run.teamId, user.id);
    if (k == null) throw new BackendError('You are not on a rack.');
    const list = db.rackClocks ?? [];
    const cur = list.find((r) => r.teamId === run.teamId && r.day === run.day && r.rackOrder === k);
    if (cur && onlyIfAbsent) return;
    // 2.5.0: an athlete's phone can't move or unpause a paused rack clock (as migration 018).
    if (cur?.pausedAt) return;
    db.rackClocks = [...list.filter((r) => !(r.teamId === run.teamId && r.day === run.day && r.rackOrder === k)), { ...run, pausedAt: null, rackOrder: k }];
    await save(db);
  },

  async clearLiveProgress(teamId, day) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id);
    db.live = db.live.filter((l) => !(l.teamId === teamId && l.day === day));
    await save(db);
  },

  async myRack(teamId, day) {
    const { db, user } = await me();
    const r = (db.racks ?? []).find((x) => x.teamId === teamId && x.day === day && x.userIds.includes(user.id));
    if (!r) return null;
    // Partner names stay off until Legal confirms box 4 covers them (B5): count only, same as the server flag.
    // 2.4.0: order in the rack group by user id (same as migration 012's my_index).
    const myIndex = [...r.userIds].sort().indexOf(user.id);
    return { groupId: r.id, rackName: r.name, partners: r.userIds.filter((u) => u !== user.id).length, partnerNames: null, others: null, myIndex };
  },

  subscribeBoard(_teamId, onChange, onStatus) {
    listeners.add(onChange);
    onStatus?.(true);
    return () => listeners.delete(onChange);
  },

  async markAttendance(a) {
    const { db, user } = await me();
    const coach = isCoach(db, a.teamId, user.id);
    if (!coach && a.userId !== user.id) throw new BackendError('Only the team coach can do that.');
    if (!canAttend(permsOf(db, a.teamId, a.userId))) throw new BackendError('Attendance is off for this athlete.');
    const key = (x: Attendance) => x.teamId === a.teamId && x.userId === a.userId && x.day === a.day && x.kind === a.kind;
    const existing = db.attendance.find(key);
    // The coach's entry wins: athletes can't change a row the coach marked.
    if (!coach && existing && existing.markedBy !== user.id) throw new BackendError('Your coach already marked this one.');
    db.attendance = db.attendance.filter((x) => !key(x));
    if (a.minutes != null || coach) {
      db.attendance.push({ teamId: a.teamId, userId: a.userId, day: a.day, kind: a.kind, minutes: a.minutes ?? 0, markedBy: user.id });
    }
    await save(db);
  },

  async listAttendance(teamId, since) {
    const db = await load();
    return db.attendance.filter((x) => x.teamId === teamId && x.day >= since && visibleTo(db, db.sessionUserId, teamId, x.userId));
  },

  async confirmSupervision(teamId, day, battery: TestBattery) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id);
    if (isGeneralTeam(db, teamId)) throw new BackendError("Testing isn't part of general teams.");
    if (!coachTermsOk(user as DB['users'][number])) throw new BackendError(COACH_TERMS_REASON);
    const existing = db.testSessions.find((x) => x.teamId === teamId && x.day === day && x.groupKey === 'all');
    if (existing) return existing;
    const row: TestSession = { teamId, groupKey: 'all', day, coachId: user.id, confirmedAt: new Date().toISOString(), battery };
    db.testSessions.push(row);
    await save(db);
    return row;
  },

  async getTestSessions(teamIds, day) {
    const db = await load();
    return db.testSessions.filter((x) => teamIds.includes(x.teamId) && x.day === day);
  },

  async addTestResult(t) {
    const { db, user } = await me();
    const coach = isCoach(db, t.teamId, user.id);
    if (!coach && t.userId !== user.id) throw new BackendError('Only the team coach can do that.');
    if (isGeneralTeam(db, t.teamId)) throw new BackendError("Testing isn't part of general teams.");
    if (!canTest(permsOf(db, t.teamId, t.userId))) throw new BackendError("Testing isn't turned on for you on this team.");
    if (t.reps != null && !db.testSessions.some((x) => x.teamId === t.teamId && x.day === t.day && x.battery !== 'jump')) {
      throw new BackendError("Strength checks open when your coach confirms they're supervising.");
    }
    if (t.reps != null && !canLoadTest(db, t.userId, t.day, t.teamId)) throw new BackendError('Not eligible for testing today.');
    const row: TestResult = { ...t, id: uid(), e1rm: t.unit === 'lb' && t.reps != null ? e1rm(t.value, t.reps) : null, voided: false };
    db.tests.push(row);
    await save(db);
    return row;
  },

  async listTestResults(teamId, forUser) {
    const db = await load();
    return db.tests
      .filter((x) => x.teamId === teamId && (!forUser || x.userId === forUser) && visibleTo(db, db.sessionUserId, teamId, x.userId))
      .sort((a, b) => a.day.localeCompare(b.day));
  },

  async updateTestResult(id, patch) {
    const { db, user } = await me();
    const row = db.tests.find((x) => x.id === id);
    if (!row) return;
    coachOf(db, row.teamId, user.id);
    Object.assign(row, patch);
    if (row.unit === 'lb' && row.reps != null) row.e1rm = e1rm(row.value, row.reps);
    await save(db);
  },

  async postProgram(teamId, groupKey, program: Program) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id);
    if (isGeneralTeam(db, teamId)) {
      if (!generalCanPost(db, teamId)) throw new BackendError('You can post once your team is open.');
      const target = clientOf(groupKey);
      if (target && !db.members.some((m) => m.teamId === teamId && m.userId === target)) throw new BackendError("That client isn't on the team.");
    }
    const tp: TeamProgram = { teamId, groupKey, program, updatedAt: new Date().toISOString() };
    db.programs = [...db.programs.filter((p) => !(p.teamId === teamId && p.groupKey === groupKey)), tp];
    await save(db);
    return tp;
  },

  async getPrograms(teamIds) {
    const db = await load();
    // Legal ruling #2, same as level_off_keys() (migration 011): the coach gets every member's key, a member only their own.
    const viewer = db.sessionUserId;
    if (!db.levelKeySecret) {
      db.levelKeySecret = `${uid()}${uid()}`;
      await save(db);
    }
    const rows = db.members
      .filter((m) => teamIds.includes(m.teamId) && (m.userId === viewer || isCoach(db, m.teamId, viewer)))
      .map((m) => ({ teamId: m.teamId, userId: m.userId, key: keyedLevelKey(db.levelKeySecret!, m.teamId, m.userId) }));
    setLevelOffKeys(teamIds, rows);
    return db.programs.filter((p) => teamIds.includes(p.teamId) && programVisible(db, viewer, p));
  },

  async joinTeam(code) {
    const { db, user } = await me();
    const team = db.teams.find((t) => t.joinCode === normalizeCode(code));
    if (!team) {
      throw new BackendError(
        "Teams aren't shared between phones yet: this app is in demo mode. Ask your coach to connect team sync (Supabase), then try the code again.",
      );
    }
    if (team.kind === 'general' && !db.members.some((m) => m.teamId === team.id && m.userId === user.id)) {
      // Same as join_team (compliance T1, T3): adults only, and only once the trainer is verified.
      if (user.isMinor !== false) throw new BackendError('This team is for adults 18 and older.');
      if (!generalOpen(db, team.id)) throw new BackendError("This trainer's team isn't open yet.");
    }
    if (!db.members.some((m) => m.teamId === team.id && m.userId === user.id)) {
      // Minors join with nothing on (coach records the form); adults with participation only.
      db.members.push({
        teamId: team.id,
        userId: user.id,
        joinedAt: new Date().toISOString(),
        perms: { ...NO_PERMS, participation: user.isMinor === false },
        consentVersion: null,
      });
      // Joining a second team keeps the current program (TM-2): pin it before the new membership could change the default.
      const others = db.members.filter((m) => m.userId === user.id && m.teamId !== team.id);
      if (others.length && !db.liftProgram?.[user.id]) {
        const first = [...others].sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))[0];
        db.liftProgram = { ...(db.liftProgram ?? {}), [user.id]: first.teamId };
      }
      await save(db);
    }
    return { ...team, coachName: db.users.find((u) => u.id === team.coachId)?.name };
  },

  async leaveTeam(teamId) {
    const { db, user } = await me();
    db.members = db.members.filter((m) => !(m.teamId === teamId && m.userId === user.id));
    dropFromRacks(db, teamId, user.id);
    // Leaving the program team falls back to the remaining team (liftTeamOf), or the personal program.
    if (db.liftProgram?.[user.id] === teamId) db.liftProgram = { ...db.liftProgram, [user.id]: null };
    await save(db);
  },

  async listGroups(teamId) {
    const db = await load();
    // 2.3.0: in general teams a client sees only their own group's name.
    if (isGeneralTeam(db, teamId) && !isCoach(db, teamId, db.sessionUserId)) {
      const mine = db.members.find((m) => m.teamId === teamId && m.userId === db.sessionUserId)?.groupId;
      return db.groups.filter((g) => g.teamId === teamId && g.id === mine);
    }
    return db.groups.filter((g) => g.teamId === teamId);
  },

  async createGroup(teamId, name, positionHint) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id);
    const g: Group = { id: uid(), teamId, name: name.trim(), positionHint: positionHint ?? null };
    db.groups.push(g);
    await save(db);
    return g;
  },

  async renameGroup(groupId, name) {
    const { db, user } = await me();
    const g = db.groups.find((x) => x.id === groupId);
    if (!g) throw new BackendError("That group doesn't exist anymore.");
    coachOf(db, g.teamId, user.id);
    g.name = name.trim();
    await save(db);
  },

  async deleteGroup(groupId) {
    const { db, user } = await me();
    const g = db.groups.find((x) => x.id === groupId);
    if (!g) return;
    coachOf(db, g.teamId, user.id);
    db.groups = db.groups.filter((x) => x.id !== groupId);
    db.members = db.members.map((m) => (m.groupId === groupId ? { ...m, groupId: null } : m));
    db.programs = db.programs.filter((p) => !(p.teamId === g.teamId && p.groupKey === groupId));
    await save(db);
  },

  async assignGroup(teamId, userId, groupId) {
    const { db, user } = await me();
    coachOf(db, teamId, user.id);
    db.members = db.members.map((m) => (m.teamId === teamId && m.userId === userId ? { ...m, groupId } : m));
    await save(db);
  },

  async getCalendars(teamIds) {
    const db = await load();
    return db.calendars.filter((c) => teamIds.includes(c.teamId));
  },

  async postCalendar(cal) {
    const { db, user } = await me();
    coachOf(db, cal.teamId, user.id);
    const c: TeamCalendar = { ...cal, updatedAt: new Date().toISOString() };
    db.calendars = [...db.calendars.filter((x) => x.teamId !== cal.teamId), c];
    await save(db);
    return c;
  },

  async submitReadiness(r) {
    const { db, user } = await me();
    if (!db.members.some((m) => m.teamId === r.teamId && m.userId === user.id)) throw new BackendError("You're not on that team.");
    if (!canShareCheckIns(permsOf(db, r.teamId, user.id))) throw new BackendError('Check-ins need parent consent.');
    db.readiness = [...db.readiness.filter((x) => !(x.teamId === r.teamId && x.userId === user.id && x.day === r.day)), { ...r, userId: user.id }];
    await save(db);
  },

  async listReadiness(teamId, day) {
    const db = await load();
    return db.readiness
      .filter(
        (r) =>
          r.teamId === teamId &&
          r.day === day &&
          (r.userId === db.sessionUserId || (visibleTo(db, db.sessionUserId, teamId, r.userId) && canShareCheckIns(permsOf(db, teamId, r.userId)))),
      )
      .map((r) => ({ ...r, userName: db.users.find((u) => u.id === r.userId)?.name ?? 'Athlete' }));
  },

  async addLog(log: WorkoutLog, teamId) {
    const { db, user } = await me();
    if (db.logs.some((l) => l.id === log.id)) return;
    if (!canLog(permsOf(db, teamId, user.id))) throw new BackendError('Logging needs parent consent.');
    db.logs.push({
      id: log.id,
      teamId,
      userId: user.id,
      userName: user.name,
      sessionName: log.sessionName,
      date: log.date,
      setsDone: setsDone(log),
      note: log.note,
      prCount: log.prCount ?? 0,
      durationMin: log.durationMin ?? null,
      kind: log.kind ?? 'lift',
      entries: log.entries,
    });
    await save(db);
  },

  async listTeamLogs(teamId, sinceIso) {
    const db = await load();
    return db.logs
      .filter((l) => l.teamId === teamId && l.date >= sinceIso && visibleTo(db, db.sessionUserId, teamId, l.userId))
      .sort((a, b) => b.date.localeCompare(a.date));
  },

  subscribe(_teamIds, onChange) {
    listeners.add(onChange);
    return () => listeners.delete(onChange);
  },
};
