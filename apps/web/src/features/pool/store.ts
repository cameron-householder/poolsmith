import type { PoolBackend, PoolState, SaveResult } from "./backend";
import type { PoolRecord } from "./model";
import { makePlan, type Condition } from "./plan";
import type { Readings } from "./readings";
import { localBackend } from "./local-backend";
import { supabaseBackend } from "./supabase-backend";

/**
 * The pool, shared by everything on the screen, in the shape React's useSyncExternalStore wants.
 * Loading starts the first time something subscribes, so nothing runs on the server.
 */

// The database is used only when the project's keys are set. The names are written out in full
// so Next.js can fill them in at build time.
const useDatabase = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
const backend: PoolBackend = useDatabase ? supabaseBackend : localBackend;

const LOADING: PoolState = { status: "loading" };
let state: PoolState = LOADING;
let started = false;
const listeners = new Set<() => void>();

function set(next: PoolState) {
  state = next;
  listeners.forEach((listener) => listener());
}

export async function refresh(): Promise<void> {
  set(await backend.load());
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!started) {
    started = true;
    void refresh();
    backend.watch?.(() => void refresh());
  }
  return () => listeners.delete(listener);
}

export const getSnapshot = (): PoolState => state;
export const getServerSnapshot = (): PoolState => LOADING;

/** Saves the pool (a new one, or the one already loaded), then shows what was saved. */
export async function savePool(pool: PoolRecord): Promise<SaveResult> {
  const result = await backend.save(pool, state.status === "ready" ? state.id : null);
  if (result.ok) await refresh();
  return result;
}

/** Saves a water test and its plan for the loaded pool, then shows it as the latest. */
export async function saveTest(readings: Readings, condition: Condition): Promise<SaveResult> {
  if (state.status !== "ready")
    return { ok: false, message: "Set up your pool before logging a test." };
  // The plan is made here, from the same readings and pool, and saved exactly as it will be shown.
  const plan = makePlan(state.pool, readings, condition);
  const result = await backend.saveTest(state.id, readings, plan);
  if (result.ok) await refresh();
  return result;
}

/** Clears damaged data, then loads again. */
export async function resetPool(): Promise<void> {
  await backend.reset();
  await refresh();
}
