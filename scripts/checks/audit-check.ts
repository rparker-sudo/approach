// Audit fixes (Dec 1 2026): day counts across daylight-saving changes, and heavy legs never the day before a match.
process.env.TZ = 'America/Chicago'; // US clocks spring forward 2027-03-14 and fall back 2027-11-07
import { generateProgram } from '../../src/lib/generator';
import { daysBetween, isHeavyLegs, weekPlan } from '../../src/lib/calendar';
import { blockInfo } from '../../src/lib/progression';
let fail = 0; const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FAIL', m); } else console.log('pass', m); };

// 1. Whole days across both clock changes
ok(daysBetween(new Date(2027, 2, 8), new Date(2027, 2, 15)) === 7, 'spring forward week is 7 days');
ok(daysBetween(new Date(2027, 10, 1), new Date(2027, 10, 8)) === 7, 'fall back week is 7 days');
ok(daysBetween(new Date(2027, 2, 15, 23, 30), new Date(2027, 2, 8)) === -7, 'time of day ignored, negative works');

// 2. Block weeks don't slip a day after the clocks change
const wk = ['practice','practice','off','practice','practice','off','off'] as any;
const base = generateProgram({ position: 'Setter', phase: 'off', experience: 'intermediate', volleyballWeek: wk, liftDaysPerWeek: 3, liftDays: [0,2,4] });
const p: any = { ...base, blockStart: '2027-03-08', blockWeeks: 4, createdAt: '2027-03-08T12:00:00Z' };
ok(blockInfo(p, new Date(2027, 2, 15)).week === 2, 'Mon after spring forward is week 2');
ok(blockInfo(p, new Date(2027, 2, 29)).deload, 'deload starts on Monday Mar 29, not Tuesday');

// 3. Heavy legs with nothing to swap: moved off the day before the match, never left there
const heavy = base.sessions.find((s) => isHeavyLegs(s));
ok(!!heavy, 'generated program has a heavy-legs session');
if (heavy) {
  const monday = new Date(2027, 0, 4);
  const q: any = { ...base, liftSchedule: [null, null, null, null, heavy.id, null, null], events: [{ date: '2027-01-09', type: 'game' }] };
  const plan = weekPlan(q, monday);
  const at = plan.findIndex((d) => d.sessionId === heavy.id);
  ok(plan[4].sessionId !== heavy.id, `Fri heavy legs before a Sat game moves (${plan[4].note})`);
  ok(at < 0 || at !== 4, `lands on ${at < 0 ? 'no day (skipped)' : plan[at].date}, not the day before the game`);
  // Every day before a match is free of heavy legs
  ok(plan.every((d, i) => i === 6 || !['game', 'tournament'].includes(plan[i + 1].dayType) || !isHeavyLegs(q.sessions.find((s: any) => s.id === d.sessionId))), 'no heavy legs the day before any match');
}
console.log(fail ? `${fail} FAILED` : 'all passed'); process.exit(fail ? 1 : 0);
