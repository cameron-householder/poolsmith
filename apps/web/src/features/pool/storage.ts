import { poolRecordSchema, type PoolRecord } from "./model";

/**
 * Where the pool is kept. For now: this browser's local storage, so a visitor gets value with
 * no sign-up (docs/decisions/0002-stack.md). The database replaces this file; nothing else
 * in the screen knows where the pool lives.
 */
const KEY = "poolsmith.pool.v1";
const CHANGED = "poolsmith:pool-changed";

export type StoredPool =
  { status: "empty" } | { status: "ready"; pool: PoolRecord } | { status: "error" };

/** The raw saved text, or null. Strings compare by value, which is what React needs. */
export function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return "unreadable";
  }
}

export function parseStored(raw: string | null): StoredPool {
  if (raw === null) return { status: "empty" };
  try {
    const parsed = poolRecordSchema.safeParse(JSON.parse(raw));
    return parsed.success ? { status: "ready", pool: parsed.data } : { status: "error" };
  } catch {
    return { status: "error" };
  }
}

/** Returns false when the browser won't let us save (private mode, storage full). */
export function savePool(pool: PoolRecord): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(pool));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(CHANGED));
  return true;
}

export function clearPool(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear if storage can't be reached.
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}
