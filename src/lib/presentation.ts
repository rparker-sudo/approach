/**
 * 2.5.0 Part E (docs/content/presentation-2.5.0.md): display-only wording for effort text the app already stores.
 * Never changes stored text or resolveSession output; never used on boards.
 */

/** P1: RPE 8 ≈ 2 reps left, 7 ≈ 3, 6 ≈ 4. Always "about". */
const left = (rpe: number) => Math.max(0, 10 - rpe);

/** P2: "tempo 3-1-1" → "3 s down · 1 s pause · 1 s up" (down, pause, up); a 0 pause reads "no pause". */
export function spellTempo(t: string): string {
  const m = t.match(/^(\d+)-(\d+)-(\d+)$/);
  if (!m) return t;
  const [, d, p, u] = m;
  return `${d} s down · ${p === '0' ? 'no pause' : `${p} s pause`} · ${u} s up`;
}

/** P1–P3: the effort line athletes and clients see. */
export function effortText(effort: string): string {
  let out = effort.replace(/tempo\s+(\d+-\d+-\d+)/i, (_m, t: string) => spellTempo(t));
  out = out.replace(/RPE\s*(\d+)(?:\s*[–-]\s*(\d+))?/i, (m, a: string, b?: string) => {
    if (!b) return `RPE ${a} · about ${left(+a)} reps left`;
    const [lo, hi] = [left(+b), left(+a)].sort((x, y) => x - y);
    return `RPE ${a}–${b} · about ${lo}–${hi} reps left`;
  });
  return /^max effort$/i.test(out.trim()) ? 'Max effort · every rep fast' : out;
}

/** P3: shown by default under power rows. */
export const MAX_EFFORT_EXPLAINER = 'Move it as fast as you can. This is about speed, not the heaviest weight.';
export const isMaxEffort = (effort: string) => /^max effort$/i.test(effort.trim());
