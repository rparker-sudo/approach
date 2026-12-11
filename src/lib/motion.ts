/**
 * 2.5.0 F71 motion tokens: the one place durations and easing live (no per-screen values).
 * Brand guide §6: the only effects are E1–E8; transform and opacity only; nothing loops; none on the board.
 */
export const MOTION = {
  press: 100,
  enter: 280,
  ticker: 450,
  beam: 1200,
  shimmer: 1400,
  /** Skeletons appear only after this much waiting (E4). */
  skeletonDelay: 300,
  /** E7 check draw. */
  check: 160,
  /** E8 stagger: 8 px rise, 30 ms apart, 6 items at most. */
  stagger: { rise: 8, gap: 30, max: 6 },
  /** Ease-out (0.2, 0.8, 0.2, 1). */
  easing: [0.2, 0.8, 0.2, 1] as const,
  spring: { damping: 18, stiffness: 220 },
  pressScale: 0.98,
  pressOpacity: 0.85,
};
