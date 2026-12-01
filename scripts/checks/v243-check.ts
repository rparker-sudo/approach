// 2.4.3 logic checks (coachTools243): board fit, rack moves and undo.
import { fitAll, fitRackGrid, fitRings, fitStations, ringChrome, RING_GAP, RING_PAD, SECTION_GAP, SECTION_HEADER, TILE_GAP_LIVE } from '../../src/lib/boardFit';
import { FLAGS } from '../../src/lib/flags';
/* eslint-disable @typescript-eslint/no-require-imports */
declare const require: (m: string) => unknown;
declare const __dirname: string;
const fs = require('fs') as { readFileSync: (p: string, e: 'utf8') => string };
const path = require('path') as { join: (...p: string[]) => string };
const read = (f: string) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
import { dropTarget, moveAthlete, swapAthletes } from '../../src/lib/rackMoves';
import { emptyHere, presentIds, syncRacks, toggleHere } from '../../src/lib/whosHere';
import { rotationRun, rotationState } from '../../src/lib/rotationRun';
let f = 0; const ok = (c: boolean, m: string) => { console.log(c ? 'pass' : 'FAIL', m); if (!c) f++; };

ok(FLAGS.coachTools243 === true, 'flag coachTools243 is on');

// Rings: every rack fits in the body at common projector/laptop sizes, for 1–12 racks.
const screens = [[1872, 820], [1318, 540], [976, 560], [1232, 600]];
let ringsFit = true; const bad: string[] = [];
for (const [w, h] of screens) for (let n = 1; n <= 12; n++) {
  const { size, cols } = fitRings(n, w, h);
  const rows = Math.ceil(n / cols);
  const cardW = size + RING_PAD * 2 + 2;
  const cardH = size + ringChrome(size);
  const totalW = cols * cardW + (cols - 1) * RING_GAP;
  const totalH = rows * cardH + (rows - 1) * RING_GAP;
  if (totalW > w + 0.5 || totalH > h + 0.5) { ringsFit = false; bad.push(`${w}x${h} n=${n} ${totalW}x${totalH}`); }
}
ok(ringsFit, `rings: all racks fit (1–12 racks, 4 screen sizes)${bad.length ? ' ' + bad.join(', ') : ''}`);
ok(fitRings(3, 1872, 820).size > fitRings(9, 1872, 820).size, 'rings: fewer racks get bigger rings');
ok(fitRings(6, 1872, 820).size >= 260, `rings: 6 racks at 1920×1080 stay readable (${fitRings(6, 1872, 820).size}px)`);

// Stations: all cards fit.
let stOk = true;
for (const [w, h] of screens) for (let n = 2; n <= 8; n++) {
  const r = fitStations(n, 4, w, h, 72);
  const cols = Math.max(1, Math.floor((w + 16) / (r.cardW + 16)));
  const rows = Math.ceil(n / cols);
  if (rows * r.cardH + (rows - 1) * 16 > h + 0.5) stOk = false;
}
ok(stOk, 'stations: all station cards fit (2–8 stations, 4 screen sizes)');

// Live view by rack: 6 racks of 3 and 9 racks of 3 fit on one page at 1920×1080.
const g6 = fitRackGrid([3, 3, 3, 3, 3, 3], 1872, 820);
const g9 = fitRackGrid([3, 3, 3, 3, 3, 3, 3, 3, 2], 1872, 820);
ok(!!g6 && !!g9, 'live by rack: 6 and 9 racks fit without paging at 1920×1080');
if (g6) ok(Math.ceil(6 / g6.cols) * g6.cellH + (Math.ceil(6 / g6.cols) - 1) * 20 <= 820, 'live by rack: cells fit the height');
// 2.4.4: never pages. Every rack fits at every size: whole cells (title + tile rows) inside the body, both directions.
const rackFits = (counts: number[], w: number, h: number) => {
  const g = fitRackGrid(counts, w, h);
  if (!g) return false;
  const rows = Math.ceil(counts.length / g.cols);
  const maxN = Math.max(...counts);
  const tileRows = Math.ceil(maxN / g.inner);
  const cellNeedH = SECTION_HEADER + tileRows * g.tileH + (tileRows - 1) * TILE_GAP_LIVE;
  const cellNeedW = g.inner * g.tileW + (g.inner - 1) * TILE_GAP_LIVE;
  return g.cols * g.cellW + (g.cols - 1) * SECTION_GAP <= w && rows * g.cellH + (rows - 1) * SECTION_GAP <= h && cellNeedH <= g.cellH && cellNeedW <= g.cellW;
};
const bad2: string[] = [];
for (const [w, h] of [[1872, 820], [1318, 540], [976, 560], [700, 380]]) for (const R of [1, 2, 4, 6, 9, 12]) for (const n of [1, 3, 5, 8]) if (!rackFits(Array(R).fill(n), w, h)) bad2.push(`${w}x${h} ${R}×${n}`);
ok(!bad2.length, `live by rack: every rack fits with no paging (6 rack counts × 4 sizes × 4 screens)${bad2.length ? ' · ' + bad2.slice(0, 5).join(', ') : ''}`);
ok(rackFits(Array(30).fill(4), 900, 400) && fitRackGrid(Array(30).fill(4), 900, 400)!.compact, 'live by rack: a room far too big still fits, with compact tiles');
ok(!fitRackGrid([3, 3, 3, 3], 1872, 820)!.compact, 'live by rack: a normal room keeps full tiles');
const fa = fitAll(40, 1318, 540);
ok(Math.ceil(40 / Math.floor((1318 + 12) / (fa.w + 12))) * (fa.h + 12) - 12 <= 540, 'one grid: 40 athletes fit at 1366×768 with no paging');

// Rack moves (drag-and-drop).
const R = [{ name: 'Rack 1', userIds: ['a', 'b'] }, { name: 'Rack 2', userIds: ['c'] }];
const m1 = moveAthlete(R, 'a', 1);
ok(JSON.stringify(m1.map((r) => r.userIds)) === '[["b"],["c","a"]]' && R[0].userIds.length === 2, 'move: a to Rack 2 (appended; input untouched)');
ok(JSON.stringify(moveAthlete(R, 'c', null).map((r) => r.userIds)) === '[["a","b"],[]]', 'move: c to Unassigned');
ok(moveAthlete(R, 'a', 0) === R && moveAthlete(R, 'z', null) === R, 'move: same rack / unassigned to unassigned is a no-op');
ok(JSON.stringify(swapAthletes(R, 'a', 'c').map((r) => r.userIds)) === '[["c","b"],["a"]]', 'swap: a and c trade places');
ok(JSON.stringify(swapAthletes(R, 'z', 'b').map((r) => r.userIds)) === '[["a","z"],["c"]]', 'swap: an unassigned athlete takes the other\'s spot');
const all = (x: typeof R) => x.flatMap((r) => r.userIds).sort().join();
ok(all(swapAthletes(R, 'a', 'c')) === 'a,b,c' && all(moveAthlete(R, 'b', 1)) === 'a,b,c', 'moves keep each athlete exactly once');
const cols = [{ index: null, rect: { x: 0, y: 0, w: 100, h: 300 } }, { index: 0, rect: { x: 110, y: 0, w: 100, h: 300 } }];
const chips = [{ userId: 'a', rect: { x: 115, y: 40, w: 90, h: 44 } }];
const d1 = dropTarget({ x: 150, y: 60 }, cols, chips, 'c');
const d2 = dropTarget({ x: 150, y: 200 }, cols, chips, 'c');
const d3 = dropTarget({ x: 150, y: 60 }, cols, chips, 'a');
ok(d1?.kind === 'swap' && d2?.kind === 'move' && d2.index === 0 && d3?.kind === 'move' && dropTarget({ x: 500, y: 5 }, cols, chips, 'c') === null, 'drop: on a chip swaps, on a column moves, on itself moves, outside does nothing');

// Who's here (founder override): absent by default, check-in or the coach marks here; coach can mark not here.
const roster = ['a', 'b', 'c', 'd'];
let H = emptyHere('2026-12-01');
ok(presentIds(roster, new Set(), H).size === 0, "who's here: everyone starts not here");
ok([...presentIds(roster, new Set(['a', 'b']), H)].sort().join() === 'a,b', "who's here: today's check-in marks an athlete here");
H = toggleHere(H, 'c', true);
ok([...presentIds(roster, new Set(['a', 'b']), H)].sort().join() === 'a,b,c', "who's here: the coach adds a late arrival");
H = toggleHere(H, 'a', false);
ok([...presentIds(roster, new Set(['a', 'b']), H)].sort().join() === 'b,c', "who's here: the coach marks a checked-in athlete not here");
const racks2 = [{ name: 'Rack 1', userIds: ['b'] }, { name: 'Rack 2', userIds: ['c', 'a'] }];
const sy = syncRacks(racks2, new Set(['b', 'c', 'd']), new Set(['a']));
const sy0 = syncRacks(racks2, new Set(), new Set());
ok(!!sy && sy.removed.join() === 'a' && sy.added.length === 1 && sy.added[0].userId === 'd' && sy.racks.every((r) => r.userIds.length === 1 || r.userIds.length === 2) && sy.racks.flatMap((r) => r.userIds).sort().join() === 'b,c,d', 'racks follow who\'s here: late arrival joins the smallest rack, not-here comes off');
ok(sy0 === null, 'racks: an empty who\'s-here list (still loading) never takes anyone off');
ok(syncRacks([{ name: 'R', userIds: ['b'] }], new Set(['b'])) === null, 'racks unchanged when who\'s here matches');

// Rack clock: the same run shape as the coach's clock (rotationRun / rotationState).
const sess = { id: 's1', name: 'Day 1', focus: '', exercises: [], format: 'rack_rotation', rotation: [{ group: 'A', positions: [{ kind: 'exercise', exerciseId: 'x' }, { kind: 'exercise', exerciseId: 'y' }], rounds: 2, rotationSec: 90 }] } as never;
const rr = rotationRun('t', '2026-12-01', sess, (sess as { rotation: never[] }).rotation[0], 0);
const rs0 = rotationState(rr, sess, 1000);
ok(!!rs0 && rs0.block.group === 'A' && rs0.round === 0 && rr.rounds === 4 && rr.stationSec === 90, 'rack clock: block A, 2 positions × 2 rounds = 4 rotations of 90 s');

// Copy: claim-word search (incl. "durability") on every 2.4.3 file's strings. "Check in" is the founder override and is
// listed for Legal rather than blocked here.
{
  const files = ['src/components/TodayTools.tsx', 'src/components/RackBoard.tsx', 'src/components/SessionView.tsx', 'src/app/today/[teamId].tsx', 'src/app/start/[teamId].tsx', 'src/app/racks.tsx', 'src/components/RotationAthlete.tsx', 'src/components/StationControls.tsx', 'src/app/board/[teamId].tsx', 'src/components/TeamHome.tsx', 'src/lib/whosHere.ts'];
  const code = files.map(read).join('\n').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l)).join('\n');
  const strings = [...code.matchAll(/'([^'\n]{12,})'|"([^"\n]{12,})"|`([^`\n]{12,})`/g)].map((m) => m[1] ?? m[2] ?? m[3]).filter((x) => !/^[a-z-./]+$/.test(x) && !/import|from /.test(x));
  const claim = /durabilit|injur|prevent|rehab|treat|cure|guarantee|bulletproof|heal|therap|recover fully|pain[- ]free|reduces soreness|helps you recover|ends fresh|max test|1RM|max out/i;
  const hits = strings.filter((x) => claim.test(x));
  ok(!hits.length, `copy: claim-word search (incl. "durability") on 2.4.3 strings (${strings.length} strings)${hits.length ? ' · ' + hits.join(' | ') : ''}`);
}
// G-4: nothing new on boards.
{
  const board = read('src/app/board/[teamId].tsx');
  ok(!/SessionSummary|CoachingNote|WarmupCard|CooldownCard|SessionView/.test(board), 'G-4: the board imports no SessionSummary, CoachingNote, WarmupCard, CooldownCard or SessionView');
  ok(!/readiness|listReadiness|checked in/i.test(board.split('\n').filter((l: string) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n').replace(/Scan to check in/g, '')), 'board: no check-in data (only the "Scan to check in" code)');
}
// Data: the only new server pieces are migration 015 (a policy) and 016 (rack_clocks, no user id).
{
  const m16 = read('supabase/migrations/016_rack_clocks.sql');
  const cols = (m16.match(/create table if not exists public\.rack_clocks \(([\s\S]*?)\n\);/) ?? ['', ''])[1];
  ok(!/user_id|name|level|weight|load|rpe|readiness|pain/i.test(cols.replace(/rack_order|session_id/g, '')), 'migration 016: rack_clocks holds no user id, name, level, load, RPE or check-in');
  ok(!/create table/i.test(read('supabase/migrations/015_coach_clears_live_progress.sql')), 'migration 015: a policy only, no table');
}

if (f) process.exitCode = 1;
