// 2.5.0 logic checks (docs/specs/v2.5.0.md acceptance criteria). Grows with each part.
import { FLAGS } from '../../src/lib/flags';
import { isPaused, pauseRun, resumeRun, runState, type StationRun } from '../../src/lib/stations';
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

if (f) {
  console.log(`${f} FAIL`);
  process.exit(1);
}
