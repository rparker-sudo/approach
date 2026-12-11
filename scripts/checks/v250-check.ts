// 2.5.0 logic checks (docs/specs/v2.5.0.md acceptance criteria). Grows with each part.
import { adultWave, defaultWeeks } from '../../src/lib/general';
import { starterSessions, weeklySets } from '../../src/lib/starter';
import { layoutSize, styleInfo, suggestStyle } from '../../src/lib/room';
import { effortText, MAX_EFFORT_EXPLAINER, spellTempo } from '../../src/lib/presentation';
import { FLAGS } from '../../src/lib/flags';
import { isPaused, pauseRun, resumeRun, runState, type StationRun } from '../../src/lib/stations';
import { fillNoRack, rackSizeOf } from '../../src/lib/racks';
/* eslint-disable @typescript-eslint/no-require-imports */
declare const require: (m: string) => unknown;
declare const __dirname: string;
const fs = require('fs') as { readFileSync: (p: string, e: 'utf8') => string; readdirSync: (p: string) => string[] };
const path = require('path') as { join: (...p: string[]) => string };
const read = (f: string) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
let f = 0;
const ok = (c: boolean, m: string) => {
  console.log(c ? 'pass' : 'FAIL', m);
  if (!c) f++;
};

ok(FLAGS.clockPause && FLAGS.rackAssign && FLAGS.rackPick && FLAGS.uiRedesign250, 'flags clockPause, rackAssign, rackPick, uiRedesign250 are on');
{ const sc = read('src/components/StationControls.tsx'); const sb = read('src/lib/backend/supabase.ts');
  ok((sc.match(/await followPause\((r|next)\);[^\n]*\n\s*await backend\.saveStationRun/g) ?? []).length === 2, 'Pause/Resume: rack clocks are written before the room clock in both saves (a failed rack write leaves the room as it was)');
  ok(/update\(\{ paused_at: stamp, updated_at: stamp \}\)[^\n]*\.is\('paused_at', null\)/.test(sb), "Pause: every running rack clock pauses in one statement"); }

// ---- Part A: Pause ----
const t0 = Date.parse('2026-12-10T16:00:00Z');
const run: StationRun = { teamId: 't', day: '2026-12-10', sessionId: 's#A', round: 0, rounds: 4, stationSec: 60, transitionSec: 0, rotateAt: new Date(t0 + 42000).toISOString(), endedAt: null };
ok(runState(run, t0).secondsLeft === 42, 'A: running clock reads 0:42');
const p = pauseRun(run, t0);
ok(isPaused(p), 'A: pauseRun sets paused');
ok(runState(p, t0 + 5 * 60000).secondsLeft === 42 && runState(p, t0 + 5 * 60000).round === 0, 'A: paused clock stays at 0:42 five minutes later (no drift, no rotation)');
const r = resumeRun(p, t0 + 5 * 60000);
ok(!isPaused(r) && runState(r, t0 + 5 * 60000).secondsLeft === 42, 'A: Resume gives back the exact seconds left');
ok(runState(r, t0 + 5 * 60000 + 43000).round === 1, 'A: after Resume the clock rotates on time');
ok(runState({ ...p, rotateAt: new Date(Date.parse(p.rotateAt) + 15000).toISOString() }, t0 + 60000).secondsLeft === 57, 'A: +15 s while paused adds to the frozen time');
ok(!isPaused({ ...p, endedAt: new Date(t0).toISOString() }), 'A: an ended block is not paused');
ok(pauseRun(p, t0 + 9999).pausedAt === p.pausedAt, 'A: pausing twice keeps the first pause time');

const controls = read('src/components/StationControls.tsx');
ok(/canPause=\{!general\}/.test(controls) && /canPause = FLAGS\.clockPause && !general/.test(controls), 'A: no Pause on trainer teams; clockPause off hides it');
ok(controls.includes('Resume to rotate.') && /disabled=\{busy \|\| paused\}/.test(controls), 'A: Rotate now disabled while paused, with "Resume to rotate."');
ok(controls.includes("Couldn't reach the server. The clock didn't change. Try again.") && controls.includes("Reconnecting... Controls come back when you&apos;re online.") && controls.includes('Saving...'), 'A: F65d state strings');
ok(controls.includes('Space start · P pause · R rotate · ${plus} · E end'), 'A: web keyboard hint');
ok(/setRackClocksPaused/.test(controls), 'A: coach Pause and Resume move every rack clock');

const board = read('src/app/board/[teamId].tsx');
ok(board.includes('PAUSED') && board.includes("' · Paused'"), 'A: board shows the word PAUSED and "· Paused" in the header');
ok(!/import[^\n]*(SessionSummary|CoachingNote)/.test(board), 'A/G-4: board imports neither SessionSummary nor CoachingNote');

const athlete = read('src/components/RotationAthlete.tsx') + read('src/app/workout.tsx');
ok(athlete.includes('Your coach paused the clock.') && athlete.includes("'Paused ·'") && athlete.includes("'Resumed ·'") && athlete.includes('May have changed.'), 'A: athlete strings (Paused, Resumed, coach paused, may have changed)');
ok(/restFrozenAt \?\? now/.test(athlete), "A: Pause freezes the athlete's own rest timer");

const sql = read('supabase/migrations/018_racks_daily_pause.sql');
ok(/where rack_clocks\.paused_at is null/.test(sql), "A: server: an athlete's save_my_rack_clock can't overwrite a paused rack clock");

// ---- Part B: easier rack assignment ----
const rk = [{ name: 'Rack 1', userIds: ['a', 'b', 'c', 'd', 'e'] }, { name: 'Rack 2', userIds: ['f'] }, { name: 'Rack 3', userIds: [] as string[] }];
const nr = ['g', 'h', 'i', 'j', 'k', 'l', 'm', 'n'].map((u, k) => ({ userId: u, level: (k % 3) + 1, position: null, groupId: null }));
const filled = fillNoRack(rk, [4, 4, 4], nr, () => 0.5);
ok(filled.racks[0].userIds.join() === 'a,b,c,d,e', 'B: Fill racks never moves anyone already placed (even over size)');
ok(filled.racks[1].userIds.length === 4 && filled.racks[2].userIds.length === 4 && filled.didntFit === 1, 'B: Fill racks respects each Rack size and counts who didn\'t fit');
ok(rackSizeOf(null, null, false) === 4 && rackSizeOf(null, null, true) === 3 && rackSizeOf(null, 5, false) === 5 && rackSizeOf(2, 5, true) === 2, 'B/C: Rack size: own, else 3 on a load-test day, else team default, else 4');
const rb = read('src/components/RackBoard.tsx');
const rs = read('src/app/racks.tsx');
ok(rb.includes('Over the rack size.') && rb.includes('rack size is ${size}') && rb.includes('Tap Place on a rack.') && rb.includes('All beginners: check this rack.'), 'B: over-size line and toast, placing bar, Y4');
ok(rs.includes('Racks athletes picked will change.') && rs.includes("Raise the rack size or place them by hand") && rs.includes('one coach for up to 15 high school athletes'), 'B: Shuffle asks first, Fill racks overflow toast, Y3');
ok(/names=\{\['Fewer', 'More'\]\}/.test(rs) && /min=\{1\} max=\{6\}/.test(rs), 'B: Rack size stepper 1–6 named Fewer and More');
ok(/const assign = FLAGS\.rackAssign && !g;/.test(rs), 'B: rackAssign off (or a trainer team) keeps the 2.4.4 racks screen');
for (const f2 of ['src/app/board/[teamId].tsx', 'src/components/RackCard.tsx', 'src/components/RotationAthlete.tsx', 'src/app/workout.tsx'])
  ok(!/Over the rack size|Suggested: 3 per bar|All beginners|one coach for up to/.test(read(f2)), `B: no rack-size line or Y-hint on ${f2}`);

// ---- Part C: athlete rack picks, daily racks ----
const card = read('src/components/RackCard.tsx');
ok(['Pick your rack', "Choose where you&apos;ll lift today.", 'just filled. Pick another.', 'All racks are full. Your coach will place you.', "You&apos;re not on a rack yet. Your coach will place you.", "Couldn't save your rack. Try again.", 'Connect to pick a rack.', 'May have changed.', 'Racks are set for today.', "'Full'", "'Yours'"].every((x) => card.includes(x)), 'C: pick card strings (F67a–b)');
ok(/const pickOn = FLAGS\.rackPick && canPick && !general;/.test(card), 'C: no pick card on trainer teams or with rackPick off');
ok(!/check.?in/i.test(card.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), 'C: the pick card never says check-in');
const types = read('src/lib/backend/types.ts');
const rc = types.match(/export type RackCount = \{([^}]*)\}/)?.[1] ?? '';
ok(rc.replace(/\s/g, '') === 'groupId:string;name:string;sortOrder:number;rackSize:number;members:number;names:string[];mine:boolean', 'C: the athlete payload has no unplaced list, roster total or unplaced count');
ok(!/whosHere|presentIds|markAttendance/.test(card), "C: a pick never touches Who's here or attendance");
ok(/FLAGS\.rackPick \? Array\.from\(\{ length: racks \}/.test(read('src/app/builder.tsx')), 'C: Build saves empty named racks');
ok(/picks \? null : \(/.test(read('src/app/start/[teamId].tsx')), 'C: the Start screen drops its build-racks step');
const mig = read('supabase/migrations/018_racks_daily_pause.sql');
ok(/pg_advisory_xact_lock/.test(mig) && /for update/.test(mig), 'C: picks are checked under a lock on the server');

// ---- Part D: redesign ----
const pkg = JSON.parse(read('package.json'));
const before = JSON.parse(read('scripts/checks/helpers/deps-2.4.4.json'));
const added = Object.keys(pkg.dependencies).filter((d) => !(d in before));
ok(added.sort().join() === 'react-native-reanimated,react-native-worklets', `D: only Reanimated and Worklets added (${added.join(', ')})`);
ok(/^\d/.test(pkg.dependencies['react-native-reanimated']) && /^\d/.test(pkg.dependencies['react-native-worklets']), 'D: both pinned exactly');
ok(!/shadcn|magicui|magic-ui|framer-motion|"motion"|tailwind|nativewind/i.test(read('package.json')), 'D: no shadcn, Magic UI, Motion or Tailwind');
const boardSrc = read('src/app/board/[teamId].tsx');
ok(!/components\/fx|reanimated|<Ticker|boxShadow|shadowSm/.test(boardSrc), 'D: the board has no effect, motion or shadow');
ok(!/SessionSummary|CoachingNote/.test(boardSrc), 'D: SessionSummary and CoachingNote stay off the board');
ok(!/reanimated/.test(read('src/components/fx.web.tsx')), 'D: web falls back to CSS (no Reanimated in the web build)');
ok(/if \(!on\) return <Pressable/.test(read('src/components/fx.tsx')) && /if \(!on\) return <>/.test(read('src/components/fx.tsx')), 'D: flag off mounts no animated component');
ok(!/[🏠🏋]/u.test(read('src/app/(tabs)/index.tsx') + read('src/app/session.tsx')), 'D: no emoji labels on Today or the session screen (PlaceLabel keeps them only with the flag off)');
const ui = read('src/components/ui.tsx');
ok(/Find a client/.test(read('src/components/general/ClientsScreen.tsx')) && /No client matches/.test(read('src/components/general/ClientsScreen.tsx')), 'D: trainer list says Find a client / No client matches');
ok(/Carbs before, protein after\./.test(read('src/app/(tabs)/fuel.tsx')), 'D: Fuel lead line');
ok(/Estimated strength, last 6 weeks/.test(read('src/app/(tabs)/progress.tsx')) && !/rising/i.test(read('src/app/(tabs)/progress.tsx')), 'D: chart label, no "rising"');
ok(/controlLine/.test(ui), 'D: controls use borderControl');
const tok = JSON.parse(read('src/lib/brand-tokens.json'));
ok(JSON.stringify(tok).includes('#8A8F97') && JSON.stringify(tok).includes('#FF6B6B') && JSON.stringify(tok).includes('#7A7F87'), 'D: contrast fixes in tokens (outside the flag)');

// ---- Part E: training presentation (P1–P5) ----
ok(effortText('RPE 7') === 'RPE 7 · about 3 reps left', 'E P1: RPE 7 · about 3 reps left');
ok(effortText('RPE 6–7') === 'RPE 6–7 · about 3–4 reps left', 'E P1: range RPE 6–7 · about 3–4 reps left');
ok(effortText('RPE 8') === 'RPE 8 · about 2 reps left', 'E P1: RPE 8 · about 2');
ok(effortText('RPE 6, tempo 3-1-1') === 'RPE 6 · about 4 reps left, 3 s down · 1 s pause · 1 s up', 'E P2: tempo spelled out');
ok(spellTempo('3-0-1') === '3 s down · no pause · 1 s up', 'E P2: 3-0-1 reads no pause');
ok(effortText('Max effort') === 'Max effort · every rep fast' && MAX_EFFORT_EXPLAINER === 'Move it as fast as you can. This is about speed, not the heaviest weight.', 'E P3: Max effort line and explainer');
ok(effortText('Light') === 'Light', 'E: other effort text unchanged');
const wk = read('src/app/workout.tsx');
ok(/Set \$\{si \+ 1\} of \$\{entry\.sets\.length\} · \$\{pe\.reps\} reps/.test(wk) && !/rpe:/i.test(wk.match(/type LoggedSet[^}]*}/)?.[0] ?? ''), 'E P5: target in each set row; no per-set RPE');
ok(/info\.howTo\.cues\[0\]/.test(wk), 'E P4: catalog cue when the row has no intent cue');
ok(!/presentation/.test(boardSrc), 'E: nothing from Part E on the board');

// ---- Part F: S1, S2, planner 3–4 per rack for minors ----
const gf = defaultWeeks('general', 12).map((w) => w.rpe);
ok(gf.slice(0, 4).every((r) => r >= 6 && r <= 7) && gf.slice(4).filter((_, k) => (k + 5) % 4 !== 0).every((r) => r >= 7 && r <= 8) && gf.every((r) => r <= 8), `F S1: General fitness weeks 1–4 at 6–7, 7–8 from week 5, never above 8 (${gf.join(',')})`);
ok(adultWave('general', 1, 5).rpe === 7 && adultWave('general', 3, 7).rpe === 8 && adultWave('general', 1, 1).rpe === 6, 'F S1: wave by program week');
const eqAll = ['barbell', 'rack', 'bench', 'dumbbells', 'cable', 'pullup-bar', 'machines', 'bands', 'kettlebells'] as never;
ok(starterSessions('muscle', 3, eqAll)[0].focus === 'Full body', 'F S2: a 3-day Muscle plan starts with Full body');
for (const n of [2, 3, 4, 5]) {
  const w = weeklySets(starterSessions('muscle', n, eqAll));
  ok(w.push >= 10 && w.pull >= 10 && w.lower >= 10, `F S2: Muscle ${n}-day weekly sets push ${w.push}, pull ${w.pull}, lower ${w.lower} (each ≥ 10)`);
}
ok(layoutSize(5, true) === 4 && layoutSize(6, true) === 4 && layoutSize(5, false) === 5 && layoutSize(4, true) === 4 && layoutSize(3, true) === 3, 'F planner: groups of 3–4 with a minor; 5 stays for adult-only teams');
ok(suggestStyle(4, 20, 60).style === 'rack_rotation', 'F planner: 5 per rack still suggests Rack rotation');
ok(styleInfo('rack_rotation', 4, 0, 5, true).some((l) => / of 4 \(balanced mix\)/.test(l)), 'F planner: Build line says racks of 4 with a minor');

if (f) {
  console.log(`${f} FAIL`);
  process.exit(1);
}
