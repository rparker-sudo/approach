// 2.5.0 Part C: the demo backend (local.ts) matches migration 018 for daily racks, picks and Rack size.
import './helpers/storage-shim';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { localBackend as b } from '../../src/lib/backend/local';
import { resumeRackClocks, type RackClockRow } from '../../src/lib/stations';
const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const y = new Date(Date.now() - 864e5); const yday = `${y.getFullYear()}-${String(y.getMonth()+1).padStart(2,'0')}-${String(y.getDate()).padStart(2,'0')}`;
const P = { participation: true, checkins: true, shareCheckins: true, boards: true, attendance: true, testing: true };
const N = { participation: false, checkins: false, shareCheckins: false, boards: false, attendance: false, testing: false };
const users = [{ id: 'c1', email: 'c@x.test', name: 'Coach', role: 'coach', password: 'p' }, ...['Jordan Miller', 'Ava Reed', 'Riley Kim', 'Noor Ali'].map((n, i) => ({ id: 'a' + i, email: `a${i}@x.test`, name: n, role: 'athlete', isMinor: true, boardNameMode: 'short', password: 'p' }))];
const db = { users, teams: [{ id: 't', name: 'T', joinCode: 'A', coachId: 'c1', createdAt: '', kind: 'volleyball', settings: { rackSize: null } }], members: users.slice(1).map((u, i) => ({ teamId: 't', userId: u.id, joinedAt: '', perms: i === 3 ? N : i === 2 ? { ...P, boards: false } : P, consentVersion: 2 })),
  racks: [{ id: 'old', teamId: 't', name: 'Squat', sortOrder: 0, day: yday, maxSize: 2, userIds: ['a0'] }, { id: 'old2', teamId: 't', name: 'Bench', sortOrder: 1, day: yday, maxSize: null, userIds: [] }, { id: 'pre', teamId: 't', name: 'Pre', sortOrder: 0, userIds: ['a1'] }],
  programs: [], logs: [], groups: [], calendars: [], readiness: [], live: [], attendance: [], testSessions: [], tests: [], sessionUserId: 'a1' };
let f = 0; const ok = (c: boolean, m: string) => { console.log(c ? 'pass' : 'FAIL', m); if (!c) f++; };
const as = async (u: string) => { const raw = JSON.parse((await AsyncStorage.getItem('load-and-launch/demo-server/v1'))!); raw.sessionUserId = u; await AsyncStorage.setItem('load-and-launch/demo-server/v1', JSON.stringify(raw)); };
const err = async (p: Promise<unknown>) => { try { await p; return ''; } catch (e) { return (e as Error).message; } };
(async () => {
  await AsyncStorage.setItem('load-and-launch/demo-server/v1', JSON.stringify(db));
  let c = await b.rackCounts('t', day);
  ok(c.map((x) => `${x.name}:${x.rackSize}:${x.members}`).join() === 'Squat:2:0,Bench:4:0', 'C1 names and sizes carry over, empty; pre-2.5.0 rack dropped');
  ok(!(await b.myRack('t', yday)), 'C1 yesterday\'s pick is gone');
  const sq = c[0].groupId;
  await as('a0'); await b.pickMyRack('t', sq);
  await as('a1'); await b.pickMyRack('t', sq);
  await as('a2'); ok((await err(b.pickMyRack('t', sq))) === 'Rack full.', 'C2 full rack rejected for athletes');
  await b.pickMyRack('t', c[1].groupId);
  await as('a1'); c = await b.rackCounts('t', day);
  ok(c[0].names.join() === 'Ava R.,Jordan M.' && c[1].names.join() === 'Athlete', 'C3 names follow board-name rules ("Athlete" without the boards box)');
  ok(c[0].mine && !c[1].mine, 'C3 mine marks the athlete\'s rack');
  await b.pickMyRack('t', c[1].groupId); c = await b.rackCounts('t', day);
  ok(c[0].members === 1 && c[1].members === 2, 'C3 Change moves the athlete');
  await as('a3'); ok((await err(b.pickMyRack('t', c[0].groupId))) === 'Your coach will place you.', 'C5 no pick without recorded consent');
  await as('c1'); await b.saveStationRun({ teamId: 't', day, sessionId: 's', round: 0, rounds: 2, stationSec: 60, transitionSec: 0, rotateAt: new Date().toISOString(), endedAt: null });
  await as('a0'); ok((await err(b.pickMyRack('t', c[1].groupId))) === 'Racks are set for today.', 'A1 picking closes at Start');
  // Audit fix (Ryan, Dec 10): an athlete's phone a day ahead copies names but never wipes today; the coach's call deletes.
  const tmr = new Date(Date.now() + 864e5); const tday = `${tmr.getFullYear()}-${String(tmr.getMonth()+1).padStart(2,'0')}-${String(tmr.getDate()).padStart(2,'0')}`;
  await as('a1'); const before = (await b.rackCounts('t', day)).map((x) => x.members).join();
  await b.rackCounts('t', tday);
  ok((await b.rackCounts('t', day)).map((x) => x.members).join() === before, "an athlete's call with tomorrow's date leaves today's racks and picks");
  await as('c1'); await b.rackCounts('t', tday);
  ok((await b.listRacks('t', day)).length === 0, "the coach's call with a new day deletes past days");
  let wakes = 0;
  const stop = b.subscribeBoard('t', () => wakes++, () => {});
  await as('c1'); await b.listRacks('t', day); await b.rackCounts('t', day);
  stop();
  ok(wakes === 0, 'reading racks on a rolled day never wakes the board (the demo board looped on this)');
  // Coach Resume on a bad connection (audit item 3): every row is tried, a failure throws (the room clock stays paused),
  // and pressing Resume again resumes only the rows still paused, each moved on by its own paused time.
  const t0 = Date.parse('2026-12-10T17:00:00Z');
  const iso = (ms: number) => new Date(ms).toISOString();
  const clocks: RackClockRow[] = [0, 1, 2].map((i) => ({ rack_order: i, rotate_at: iso(t0 + 30_000 + i * 1000), paused_at: iso(t0) }));
  const done = new Map<number, string>();
  let drop = 1;
  const write = async (r: RackClockRow, patch: Record<string, string | null>) => { if (r.rack_order === drop) throw new Error('offline'); done.set(r.rack_order, patch.rotate_at as string); };
  let threw = false;
  try { await resumeRackClocks(clocks, t0 + 10_000, write); } catch { threw = true; }
  ok(threw && done.size === 2 && !done.has(1), 'Resume with one failed rack write: the other racks resume and the call fails, so the room stays paused');
  drop = -1;
  await resumeRackClocks(clocks.filter((c) => !done.has(c.rack_order)), t0 + 12_000, write);
  ok(done.get(0) === iso(t0 + 40_000) && done.get(1) === iso(t0 + 43_000) && done.get(2) === iso(t0 + 42_000), 'Resume again: only the rack still paused moves, by its own paused time (12 s), and none moves twice');
  if (f) process.exit(1);
})();
