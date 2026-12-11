/**
 * 2.4.0 Training v3 feature flags (spec "Build plan"). Build-time constants: each defaults on only when its part's
 * acceptance criteria pass (`reports/training-v3-acceptance.md`); off hides the feature cleanly.
 *  - catalogV3: the remaining 51 catalog v3 exercises, the 5 equipment items, link updates, Olympic derivatives by level,
 *    and movement-ladder resolution (exercise-catalog-v3.md, program-design §8a).
 *  - rackRotation: the Rack rotation session format (program-design §4b).
 *  - generatorV3: the v3 volleyball generator (program-design §1–§9). Off = the 2.3.0 generator, unchanged.
 *  - plannerV3 (2.4.2, D-068.6): program length planner, "Your weight room" step, rack-aware generation, coaching layer and
 *    cooldown, Today's racks (program-planner-v3.md; spec v2.4.2 Parts A–E). Off = the 2.4.1 builder and generator with no
 *    other change; none of F57–F62 or F64 render. Existing programs keep working either way.
 *  - coachTools243 (2.4.3, founder request 12/1): the board fits every rack on screen and shows a clock, progress, warm-up and
 *    cooldown; "Reset workout" on the Team screen; "View workout" for today from coach home; drag-and-drop racks with Undo.
 *    Off = 2.4.2 behaviour.
 * 2.5.0 (docs/specs/v2.5.0.md §Flags; Ryan Dec 9–10). Kill switch = flag flip plus redeploy.
 *  - clockPause: Part A, Pause for the room clock. Off = no Pause, Resume or "Paused"; `paused_at` is ignored.
 *  - rackAssign: Part B, easier rack assignment (search, No rack, tap to place, Rack size). Off = the 2.4.4 racks screen.
 *  - rackPick: Part C pick card on athlete Today. Off = no pick card.
 *  - uiRedesign250: Part D redesign and Part E training display. Off = the 2.4.4 look (the contrast tokens stay). Removed in
 *    2.5.1 with the old styles.
 */
export const FLAGS = {
  catalogV3: true,
  rackRotation: true,
  generatorV3: true,
  plannerV3: true,
  coachTools243: true,
  clockPause: true,
  rackAssign: true,
  rackPick: true,
  uiRedesign250: true,
};
