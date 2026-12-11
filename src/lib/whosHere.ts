import AsyncStorage from '@react-native-async-storage/async-storage';
import { suggestRack } from './racks';
import type { RackDraft } from './rackMoves';

/**
 * 2.4.3 founder override (Dec 1 2026; see reports/v2.4.3-acceptance.md "Founder overrides"): day-of Who's here.
 *  - Everyone starts not here. An athlete is here once today's check-in exists for this team (only whether it exists is
 *    read, never its answers), or when the coach marks them here. The coach can also mark someone not here.
 *  - The list lives on the coach's device only (AsyncStorage, keyed by team and day; earlier days are dropped). It is
 *    never sent to the server and never written to attendance.
 *  - Once the coach builds today's racks, anyone who becomes here later is placed on the smallest rack (R6 rule), and
 *    anyone the coach marks not here comes off their rack (nobody else is ever taken off).
 */
export type HereState = { day: string; here: string[]; away: string[]; builtDay: string | null };

const key = (teamId: string) => `approach/whos-here/v1/${teamId}`;
export const emptyHere = (day: string): HereState => ({ day, here: [], away: [], builtDay: null });

export async function loadHere(teamId: string, day: string): Promise<HereState> {
  try {
    const raw = await AsyncStorage.getItem(key(teamId));
    const s = raw ? (JSON.parse(raw) as HereState) : null;
    return s && s.day === day ? s : emptyHere(day); // cleared the next day
  } catch {
    return emptyHere(day);
  }
}

export function saveHere(teamId: string, s: HereState) {
  AsyncStorage.setItem(key(teamId), JSON.stringify(s)).catch(() => {});
}

/** Who's here: checked in today or marked here by the coach, minus anyone the coach marked not here. */
export function presentIds(rosterIds: string[], checkedIn: Set<string>, s: HereState): Set<string> {
  return new Set(rosterIds.filter((u) => !s.away.includes(u) && (s.here.includes(u) || checkedIn.has(u))));
}

/** Coach toggles one athlete. Marking here clears a "not here" and vice versa. */
export function toggleHere(s: HereState, userId: string, here: boolean): HereState {
  return {
    ...s,
    here: here ? [...new Set([...s.here, userId])] : s.here.filter((u) => u !== userId),
    away: here ? s.away.filter((u) => u !== userId) : [...new Set([...s.away, userId])],
  };
}

/**
 * Keep today's racks in step with Who's here: present athletes not on a rack go to the smallest rack; athletes not
 * here come off. Returns the new racks and who was added (for the coach's notice), or null when nothing changes.
 */
export function syncRacks(racks: RackDraft[], present: Set<string>, away: Set<string> = new Set(), sizes?: number[]): { racks: RackDraft[]; added: { userId: string; rack: number }[]; removed: string[] } | null {
  if (!racks.length) return null;
  // Only athletes the coach marked not here come off (never because a list hasn't loaded yet).
  const removed = racks.flatMap((r) => r.userIds.filter((u) => away.has(u)));
  const next = racks.map((r) => ({ ...r, userIds: r.userIds.filter((u) => !away.has(u)) }));
  const placed = new Set(next.flatMap((r) => r.userIds));
  const added: { userId: string; rack: number }[] = [];
  for (const u of [...present].sort()) {
    if (placed.has(u)) continue;
    // 2.5.0 (C2): with Rack sizes, only the smallest rack with room; when every rack is full the coach places them.
    const k = sizes ? next.map((r, i) => ({ i, n: r.userIds.length })).filter((x) => x.n < (sizes[x.i] ?? Infinity)).sort((a, b) => a.n - b.n)[0]?.i ?? -1 : suggestRack(next);
    if (k < 0) continue;
    next[k].userIds.push(u);
    placed.add(u);
    added.push({ userId: u, rack: k });
  }
  return added.length || removed.length ? { racks: next, added, removed } : null;
}
