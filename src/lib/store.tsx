import AsyncStorage from '@react-native-async-storage/async-storage';
import { needsV3Rollover, rolloverV3 } from './rollover';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AppData, BodyLog, Profile, Program, ReadinessEntry, TouchLog, WorkoutLog } from './types';
import { uid } from './util';
import { registerCustomExercises } from './exercises';

const KEY = 'volley-strength/data/v1';
/** Not-eligible flag (2.1, S1). Kept apart from app data so erasing data doesn't clear it. Nothing else is saved. */
const BLOCK_KEY = 'approach/not-eligible/v1';

const EMPTY: AppData = {
  version: 1,
  profile: null,
  programs: [],
  activeProgramId: null,
  logs: [],
  bodyLogs: [],
  athletes: [],
};

type Store = {
  ready: boolean;
  data: AppData;
  activeProgram: Program | null;
  setProfile: (p: Profile) => void;
  saveProgram: (p: Program, makeActive?: boolean) => void;
  deleteProgram: (id: string) => void;
  setActiveProgram: (id: string | null) => void;
  addLog: (l: WorkoutLog) => void;
  deleteLog: (id: string) => void;
  addBodyLog: (b: BodyLog) => void;
  resetAll: () => void;
  setTheme: (t: 'dark' | 'light') => void;
  addTouchLog: (t: TouchLog) => void;
  deleteTouchLog: (date: string) => void;
  setNetHeight: (inches: number) => void;
  /** This device answered the age question as under 13. */
  blocked: boolean;
  /** Erase everything and remember only the not-eligible flag. */
  block: () => void;
  /** Low-level update used by team sync. */
  mutate: (fn: (d: AppData) => AppData) => void;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(EMPTY);
  const [ready, setReady] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const loaded = useRef(false);
  // A failed read must never be followed by a save: that would write empty data over the user's history.
  const readFailed = useRef(false);

  useEffect(() => {
    const flag = AsyncStorage.getItem(BLOCK_KEY)
      .then((v) => {
        if (v === '1') setBlocked(true);
      })
      .catch(() => {});
    const app = AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw) as AppData;
          // 2.1: free-text pain notes are no longer kept, even on the device.
          const readinessLog = parsed.readinessLog?.map(({ painNote: _n, ...r }: ReadinessEntry & { painNote?: string }) => r);
          // 2.4.1 R-5: a personal 2.3.0-generated program whose block has ended continues with a v3 block (never mid-block).
          const programs = (parsed.programs ?? []).map((pr) => (!pr.teamId && needsV3Rollover(pr) ? rolloverV3(pr) : pr));
          setData({ ...EMPTY, ...parsed, programs, ...(readinessLog ? { readinessLog } : {}) });
        }
      })
      .catch(() => {
        readFailed.current = true;
      });
    Promise.all([flag, app]).finally(() => {
      loaded.current = true;
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (!loaded.current || readFailed.current) return;
    AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => {});
  }, [data]);

  const update = useCallback((fn: (d: AppData) => AppData) => setData((d) => fn(d)), []);

  // 2.3.1: custom exercises from every program and template on this device (and ones seen before) resolve by id.
  const customs = useMemo(
    () => [...Object.values(data.customSeen ?? {}), ...[...data.programs, ...(data.templates ?? [])].flatMap((p) => p.customExercises ?? [])],
    [data.programs, data.templates, data.customSeen],
  );
  registerCustomExercises(customs);
  useEffect(() => {
    const seen = data.customSeen ?? {};
    const fresh = customs.filter((c) => JSON.stringify(seen[c.id]) !== JSON.stringify(c));
    // Keeping the device's copy in step with programs (an external source: team sync).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (fresh.length) setData((d) => ({ ...d, customSeen: { ...(d.customSeen ?? {}), ...Object.fromEntries(fresh.map((c) => [c.id, c])) } }));
  }, [customs, data.customSeen]);

  const store = useMemo<Store>(
    () => ({
      ready,
      data,
      activeProgram: data.programs.find((p) => p.id === data.activeProgramId) ?? null,
      setProfile: (profile) => update((d) => ({ ...d, profile })),
      saveProgram: (p, makeActive) =>
        update((d) => {
          const exists = d.programs.some((x) => x.id === p.id);
          const programs = exists ? d.programs.map((x) => (x.id === p.id ? p : x)) : [p, ...d.programs];
          return { ...d, programs, activeProgramId: makeActive ? p.id : d.activeProgramId };
        }),
      deleteProgram: (id) =>
        update((d) => ({
          ...d,
          programs: d.programs.filter((p) => p.id !== id),
          activeProgramId: d.activeProgramId === id ? null : d.activeProgramId,
          athletes: d.athletes.map((a) => (a.programId === id ? { ...a, programId: null } : a)),
        })),
      setActiveProgram: (id) => update((d) => ({ ...d, activeProgramId: id })),
      addLog: (l) => update((d) => ({ ...d, logs: [l, ...d.logs] })),
      deleteLog: (id) => update((d) => ({ ...d, logs: d.logs.filter((l) => l.id !== id) })),
      addBodyLog: (b) =>
        update((d) => ({
          ...d,
          bodyLogs: [...d.bodyLogs.filter((x) => x.date.slice(0, 10) !== b.date.slice(0, 10)), b].sort((a, z) =>
            a.date.localeCompare(z.date),
          ),
          profile: d.profile ? { ...d.profile, bodyWeightLb: b.weightLb } : d.profile,
        })),
      resetAll: () => {
        readFailed.current = false; // the user chose to erase
        setData((d) => ({ ...EMPTY, theme: d.theme }));
      },
      blocked,
      block: () => {
        setBlocked(true);
        AsyncStorage.setItem(BLOCK_KEY, '1').catch(() => {});
        readFailed.current = false; // erasing is the point here
        setData((d) => ({ ...EMPTY, theme: d.theme }));
      },
      setTheme: (theme) => update((d) => ({ ...d, theme })),
      addTouchLog: (t) => update((d) => ({ ...d, touchLogs: [...(d.touchLogs ?? []), t] })),
      deleteTouchLog: (date) => update((d) => ({ ...d, touchLogs: (d.touchLogs ?? []).filter((x) => x.date !== date) })),
      setNetHeight: (netHeightIn) => update((d) => ({ ...d, netHeightIn })),
      mutate: update,
    }),
    [data, ready, blocked, update],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

/* ---------- Sharing programs between coach and athletes ---------- */

const SHARE_PREFIX = 'VSPROGRAM1:';

export function encodeProgram(p: Program): string {
  return SHARE_PREFIX + JSON.stringify(p);
}

/** Accepts the full shared message; finds the program code inside it. */
export function decodeProgram(text: string): Program | null {
  const at = text.indexOf(SHARE_PREFIX);
  if (at < 0) return null;
  const json = text.slice(at + SHARE_PREFIX.length).trim();
  try {
    const p = JSON.parse(json) as Program;
    if (!p || !Array.isArray(p.sessions) || !Array.isArray(p.liftSchedule) || p.liftSchedule.length !== 7) return null;
    // Give imported programs a fresh id so re-importing makes a copy.
    return { ...p, id: uid(), createdAt: new Date().toISOString() };
  } catch {
    return null;
  }
}
