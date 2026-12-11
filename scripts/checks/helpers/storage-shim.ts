// In-memory localStorage so the demo backend (AsyncStorage on web) runs under Node for checks.
const store: Record<string, string> = {};
const g = globalThis as unknown as Record<string, unknown>;
g.localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v), removeItem: (k: string) => delete store[k] };
g.window = globalThis;
export {};
