import type { Loaded, PoolBackend } from "./backend";
import { poolRecordSchema } from "./model";

/**
 * Keeps the pool in this browser's local storage, with no account. Used when the database's keys
 * are not set, so the app runs and is tested with no setup.
 */
const KEY = "poolsmith.pool.v1";

export function parseStored(raw: string | null): Loaded {
  if (raw === null) return { status: "empty" };
  try {
    const parsed = poolRecordSchema.safeParse(JSON.parse(raw));
    return parsed.success
      ? { status: "ready", pool: parsed.data, id: null }
      : { status: "error", recovery: "reset" };
  } catch {
    return { status: "error", recovery: "reset" };
  }
}

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    // Storage that can't be read is treated as damaged: nothing here can be trusted.
    return "unreadable";
  }
}

export const localBackend: PoolBackend = {
  async load() {
    return parseStored(readRaw());
  },
  async save(pool) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(pool));
      return { ok: true };
    } catch {
      return {
        ok: false,
        message:
          "We couldn't save your pool in this browser. Private browsing can cause this. Try a normal window.",
      };
    }
  },
  async reset() {
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      // Nothing to clear if storage can't be reached.
    }
  },
  watch(onChange) {
    window.addEventListener("storage", onChange);
    return () => window.removeEventListener("storage", onChange);
  },
};
