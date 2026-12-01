/**
 * 2.4.3 drag-and-drop racks (coachTools243): pure moves on the coach's rack draft. `target` null = Unassigned.
 * Each athlete is on at most one rack (as saveRacks requires).
 */
export type RackDraft = { name: string; userIds: string[] };

/** Move one athlete to a rack (appended) or to Unassigned. No-op when they're already there. */
export function moveAthlete(racks: RackDraft[], userId: string, target: number | null): RackDraft[] {
  const from = racks.findIndex((r) => r.userIds.includes(userId));
  if (from === target || (from < 0 && target == null)) return racks;
  const next = racks.map((r) => ({ ...r, userIds: r.userIds.filter((u) => u !== userId) }));
  if (target != null && next[target]) next[target].userIds.push(userId);
  return next;
}

/** Swap two athletes' places (each takes the other's rack and spot). Either may be unassigned. */
export function swapAthletes(racks: RackDraft[], a: string, b: string): RackDraft[] {
  if (a === b) return racks;
  return racks.map((r) => ({ ...r, userIds: r.userIds.map((u) => (u === a ? b : u === b ? a : u)) })).map((r) => {
    // If only one of the two was on a rack, the other just moved in: keep each id once.
    const seen = new Set<string>();
    return { ...r, userIds: r.userIds.filter((u) => (seen.has(u) ? false : (seen.add(u), true))) };
  });
}

/** Where a drop lands: the chip under the point (swap), else the column under the point (move), else nothing. */
export type Rect = { x: number; y: number; w: number; h: number };
export function dropTarget(
  point: { x: number; y: number },
  columns: { index: number | null; rect: Rect }[],
  chips: { userId: string; rect: Rect }[],
  dragging: string,
): { kind: 'swap'; userId: string } | { kind: 'move'; index: number | null } | null {
  const inside = (r: Rect) => point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h;
  const chip = chips.find((c) => c.userId !== dragging && inside(c.rect));
  if (chip) return { kind: 'swap', userId: chip.userId };
  const col = columns.find((c) => inside(c.rect));
  return col ? { kind: 'move', index: col.index } : null;
}

export const sameRacks = (a: RackDraft[] | null, b: RackDraft[] | null) => JSON.stringify(a) === JSON.stringify(b);
