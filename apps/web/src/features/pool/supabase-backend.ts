import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { PoolBackend } from "./backend";
import { volumeOf } from "./model";
import { poolToRow, rowToPool } from "./rows";

/**
 * Keeps the pool in the database. The visitor is signed in anonymously the first time they save,
 * never earlier, so people who only look around create no user. Row-level security (see
 * supabase/migrations) is what keeps one person's pool from another's; nothing here relies on it
 * being re-checked.
 */
let client: SupabaseClient | undefined;

function db(): SupabaseClient {
  client ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  );
  return client;
}

const SAVE_FAILED = "We couldn't save your pool. Check your connection and try again.";

export const supabaseBackend: PoolBackend = {
  async load() {
    try {
      const { data: auth } = await db().auth.getSession();
      // No session means no pool has ever been saved from this browser.
      if (!auth.session) return { status: "empty" };

      const { data, error } = await db()
        .from("pools")
        .select("*")
        .order("created_at", { ascending: true })
        .limit(1);
      if (error) return { status: "error", recovery: "retry" };

      const row = data[0] as Record<string, unknown> | undefined;
      if (!row) return { status: "empty" };
      const pool = rowToPool(row);
      return pool
        ? { status: "ready", pool, id: String(row.id) }
        : { status: "error", recovery: "retry" };
    } catch {
      return { status: "error", recovery: "retry" };
    }
  },

  async save(pool, id) {
    try {
      const { data: auth } = await db().auth.getSession();
      if (!auth.session) {
        const { error } = await db().auth.signInAnonymously();
        if (error) return { ok: false, message: SAVE_FAILED };
      }
      const row = poolToRow(pool, volumeOf(pool));
      const query = id
        ? db().from("pools").update(row).eq("id", id)
        : db().from("pools").insert(row);
      const { data, error } = await query.select("id");
      // An update that matches no row (deleted elsewhere) saves nothing, so it is a failure too.
      return error || !data?.length ? { ok: false, message: SAVE_FAILED } : { ok: true };
    } catch {
      return { ok: false, message: SAVE_FAILED };
    }
  },

  async reset() {
    // Nothing to clear: an error here is a failed request, and "Try again" is the way out.
  },
};
