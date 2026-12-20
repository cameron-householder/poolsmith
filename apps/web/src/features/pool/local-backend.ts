import { MAX_HISTORY, type Loaded, type PoolBackend } from "./backend";
import { poolRecordSchema } from "./model";
import { ENGINE_VERSION, parsePlan, type StoredPlan } from "./plan";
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
      ? { status: "ready", pool: parsed.data, id: null, latestTest: null, tests: [] }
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
        ? [
            {
              id: null,
              testedAt: parsed.data.testedAt,
              readings,
              // A plan that no longer fits is dropped, not the test it belongs to.
              plan: parsePlan((entry as { plan?: unknown }).plan),
              engineVersion:
                typeof (entry as { engineVersion?: unknown }).engineVersion === "string"
                  ? (entry as { engineVersion: string }).engineVersion
                  : null,
            },
          ]
        : [];
    });
  } catch {
    return [];
  }
}

interface StoredEntry {
  testedAt: string;
  readings: Readings;
  plan?: StoredPlan;
  engineVersion?: string;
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
    const tests = readTests()
      .sort((a, b) => b.testedAt.localeCompare(a.testedAt))
      .slice(0, MAX_HISTORY);
    return { ...loaded, latestTest: tests[0] ?? null, tests };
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
  async saveTest(_poolId, readings: Readings, plan: StoredPlan) {
    try {
      const tests: StoredEntry[] = readTests().map(
        ({ testedAt, readings, plan, engineVersion }) => ({
          testedAt,
          readings,
          ...(plan && { plan }),
          ...(engineVersion && { engineVersion }),
        }),
      );
      tests.push({
        testedAt: new Date().toISOString(),
        readings,
        plan,
        engineVersion: ENGINE_VERSION,
      });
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
