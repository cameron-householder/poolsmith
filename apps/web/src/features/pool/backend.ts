import type { PoolRecord } from "./model";
import type { StoredPlan } from "./plan";
import type { Readings, SavedTest } from "./readings";

/** What the pool screen knows about the saved pool. */
export type PoolState =
  | { status: "loading" }
  | { status: "empty" }
  /** `id` is the database id; null when the pool lives only in this browser. */
  | {
      status: "ready";
      pool: PoolRecord;
      id: string | null;
      latestTest: SavedTest | null;
      /** Every saved test, newest first (capped at MAX_HISTORY). `latestTest` is the first. */
      tests: SavedTest[];
    }
  /** `recovery`: "retry" when loading again may work, "reset" when the saved data is damaged. */
  | { status: "error"; recovery: "retry" | "reset" };

/** The most tests kept on screen. A test every day for a season is well under this. */
export const MAX_HISTORY = 500;

export type Loaded = Exclude<PoolState, { status: "loading" }>;

export type SaveResult = { ok: true } | { ok: false; message: string };

/**
 * Where the pool is kept. Two implementations: the database (when the project's keys are set)
 * and this browser's local storage (no keys: demos, tests, a first run with no setup). The
 * screen never knows which.
 */
export interface PoolBackend {
  load(): Promise<Loaded>;
  save(pool: PoolRecord, id: string | null): Promise<SaveResult>;
  /** Saves a water test for the pool (`poolId` is null when the pool lives only in this browser). */
  saveTest(poolId: string | null, readings: Readings, plan: StoredPlan): Promise<SaveResult>;
  /** Clears damaged saved data. */
  reset(): Promise<void>;
  /** Calls back when the saved pool may have changed elsewhere (another tab). */
  watch?(onChange: () => void): () => void;
}
