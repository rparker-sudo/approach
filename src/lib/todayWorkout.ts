import { breakOn, planForDate, today } from './calendar';
import { scheduleFor, weekIndex } from './general';
import type { Program, Session, TestBattery } from './types';

/**
 * 2.4.3: today's session for a team program (the same lookup the station controls and the board use): the volleyball
 * calendar's plan for the date, or a general team's week view.
 */
export function todaySession(program: Program | undefined, general: boolean, date: Date = today()): { session?: Session; test?: TestBattery; onBreak: boolean } {
  if (!program) return { onBreak: false };
  if (general) {
    const w = weekIndex(program, date);
    const sid = w != null ? scheduleFor(program, w)[(date.getDay() + 6) % 7] : null;
    return { session: program.sessions.find((s) => s.id === sid), onBreak: false };
  }
  const plan = planForDate(program, date);
  return { session: program.sessions.find((s) => s.id === plan.sessionId), test: plan.test, onBreak: !!breakOn(program, date) };
}

/** The level the coach preview resolves at (the program's experience), as the session editor's preview does. */
export const previewLevel = (program: Program) => (program.experience === 'beginner' ? 1 : program.experience === 'intermediate' ? 2 : 3);
