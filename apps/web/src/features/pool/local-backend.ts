import type { Loaded, PoolBackend } from "./backend";
import { poolRecordSchema } from "./model";
import { cleanReadings, savedTestSchema, type Readings, type SavedTest } from "./readings";

/**
 * Keeps the pool in this browser's local storage, with no account. Used when the database's keys
 * are not set, so the app runs and is tested with no setup.
 */
const KEY = "poolsmith.pool.v1";
const TESTS_KEY = "poolsmith.tests.v1";

export function parseStored(raw: string | null): Loaded {
  if (raw === null) return { status: "empty" };
  try {
    const parsed = poolRecordSchema.safeParse(JSON.parse(raw));
    return parsed.success
      ? { status: "ready", pool: parsed.data, id: null, latestTest: null }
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

/** Every saved test, oldest first. Entries that no longer fit are skipped, not fatal. */
export function parseTests(raw: string | null): SavedTest[] {
  if (raw === null) return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.flatMap((entry) => {
      const parsed = savedTestSchema.safeParse(entry);
      if (!parsed.success) return [];
      const readings = cleanReadings(parsed.data.readings);
      return Object.keys(readings).length > 0
        ? [{ id: null, testedAt: parsed.data.testedAt, readings }]
        : [];
    });
  } catch {
    return [];
  }
}

function readTests(): SavedTest[] {
  try {
    return parseTests(window.localStorage.getItem(TESTS_KEY));
  } catch {
    return [];
  }
}

export const localBackend: PoolBackend = {
  async load() {
    const loaded = parseStored(readRaw());
    if (loaded.status !== "ready") return loaded;
    const latestTest = readTests().sort((a, b) => b.testedAt.localeCompare(a.testedAt))[0] ?? null;
    return { ...loaded, latestTest };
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
  async saveTest(_poolId, readings: Readings) {
    try {
      const tests = readTests().map(({ testedAt, readings }) => ({ testedAt, readings }));
      tests.push({ testedAt: new Date().toISOString(), readings });
      window.localStorage.setItem(TESTS_KEY, JSON.stringify(tests));
      return { ok: true };
    } catch {
      return {
        ok: false,
        message:
          "We couldn't save your test in this browser. Private browsing can cause this. Try a normal window.",
      };
    }
  },
  async reset() {
    try {
      window.localStorage.removeItem(KEY);
      window.localStorage.removeItem(TESTS_KEY);
    } catch {
      // Nothing to clear if storage can't be reached.
    }
  },
  watch(onChange) {
    window.addEventListener("storage", onChange);
    return () => window.removeEventListener("storage", onChange);
  },
};
