// Per-browser persisted values. Every access tolerates storage being unavailable
// (private mode, sandboxed iframes, headless). Rust equivalent: `SettingsStore`.

export interface SettingsStore<T extends object> {
  /** The live object: mutate fields, then call save(). */
  readonly value: T;
  save(): void;
  /** Restore defaults (in place) and save. */
  reset(): void;
}

/** Load `key` merged over `defaults` (new fields pick up their default). */
export function createSettings<T extends object>(key: string, defaults: T): SettingsStore<T> {
  const value = { ...defaults } as T;
  try {
    const raw = localStorage.getItem(key);
    if (raw) Object.assign(value, JSON.parse(raw));
  } catch { /* storage unavailable or corrupt: keep defaults */ }
  const save = () => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } };
  return {
    value,
    save,
    reset() { Object.assign(value, defaults); save(); },
  };
}

export function loadNumber(key: string, fallback = 0): number {
  try { return Number(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}
export function saveNumber(key: string, v: number): void {
  try { localStorage.setItem(key, String(v)); } catch { /* ignore */ }
}
export function loadString(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function saveString(key: string, v: string): void {
  try { localStorage.setItem(key, v); } catch { /* ignore */ }
}
