// @vitest-environment node
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { emptyForm, validateForm, volumeOf } from "@/features/pool/model";
import { poolToRow } from "@/features/pool/rows";
import { ENGINE_VERSION, makePlan } from "@/features/pool/plan";
import { rowToTest, testToRow } from "@/features/pool/test-rows";

/*
 * The real-project check behind docs/decisions/0004-database-and-sign-in.md: two anonymous
 * sessions against the real Supabase auth service, one trying to reach the other's pool.
 * The in-process test (src/test/db) stands in for Supabase's auth; this one does not.
 *
 * Run by hand with the project's keys in apps/web/.env.local:  npm run test:remote
 * It creates two anonymous users and one pool, and deletes the pool afterwards. It never runs in
 * CI or in `npm test`.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const result = validateForm({
  ...emptyForm,
  name: "RLS check pool",
  lengthFt: "30",
  widthFt: "15",
  constantFt: "5",
});
if (!result.ok) throw new Error("fixture pool should be valid");
const row = poolToRow(result.pool, volumeOf(result.pool));

function newClient(): SupabaseClient {
  if (!url || !key) throw new Error("Set the project's keys in apps/web/.env.local first.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

describe("row-level security against the real project", () => {
  let alice: SupabaseClient;
  let bob: SupabaseClient;
  let visitor: SupabaseClient;
  let poolId: string;

  beforeAll(async () => {
    alice = newClient();
    bob = newClient();
    visitor = newClient();
    const a = await alice.auth.signInAnonymously();
    const b = await bob.auth.signInAnonymously();
    expect(a.error, "is Allow anonymous sign-ins on?").toBeNull();
    expect(b.error).toBeNull();
    expect(a.data.user?.id).not.toBe(b.data.user?.id);

    const created = await alice.from("pools").insert(row).select("id").single();
    expect(created.error).toBeNull();
    poolId = created.data!.id as string;
  });

  afterAll(async () => {
    if (poolId) await alice.from("pools").delete().eq("id", poolId);
  });

  it("lets the owner read their own pool", async () => {
    const { data, error } = await alice.from("pools").select("id, owner_id").eq("id", poolId);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  it("shows another person nothing, even by exact id", async () => {
    const { data, error } = await bob.from("pools").select("id").eq("id", poolId);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("does not let another person change or delete it", async () => {
    const updated = await bob
      .from("pools")
      .update({ name: "mine now" })
      .eq("id", poolId)
      .select("id");
    expect(updated.data ?? []).toEqual([]);
    const deleted = await bob.from("pools").delete().eq("id", poolId).select("id");
    expect(deleted.data ?? []).toEqual([]);
    const still = await alice.from("pools").select("name").eq("id", poolId).single();
    expect(still.data?.name).toBe("RLS check pool");
  });

  it("does not let another person add a test to it", async () => {
    const { error } = await bob.from("water_tests").insert({ pool_id: poolId, ph: 7.4 });
    expect(error).not.toBeNull();
  });

  it("saves a water test and reads it back for the owner only", async () => {
    const readings = { pH: 7.4, freeChlorine: 3, totalAlkalinity: 90, temperatureF: 80 };
    const saved = await alice.from("water_tests").insert(testToRow(poolId, readings)).select("id");
    expect(saved.error).toBeNull();

    const mine = await alice
      .from("water_tests")
      .select("*")
      .eq("pool_id", poolId)
      .order("tested_at", { ascending: false })
      .limit(1);
    expect(mine.error).toBeNull();
    expect(rowToTest(mine.data![0]!)?.readings).toEqual(readings);

    const theirs = await bob.from("water_tests").select("id").eq("pool_id", poolId);
    expect(theirs.data).toEqual([]);
  });

  it("saves a plan with its engine version and reads it back unchanged", async () => {
    const readings = {
      pH: 7.8,
      freeChlorine: 1.5,
      totalAlkalinity: 90,
      calciumHardness: 300,
      cyanuricAcid: 40,
      temperatureF: 82,
    };
    const plan = makePlan(result.pool, readings, "clear");
    const saved = await alice
      .from("water_tests")
      .insert(testToRow(poolId, readings, plan))
      .select("*")
      .single();
    expect(saved.error).toBeNull();
    const back = rowToTest(saved.data!);
    expect(back?.plan).toEqual(plan);
    expect(back?.engineVersion).toBe(ENGINE_VERSION);
  });

  it("refuses a plan that comes without its engine version", async () => {
    const row = {
      ...testToRow(poolId, { pH: 7.4 }, makePlan(result.pool, { pH: 7.4 }, "clear")),
      engine_version: null,
    };
    const { error } = await alice.from("water_tests").insert(row);
    expect(error).not.toBeNull();
  });

  it("gives a visitor with no session nothing", async () => {
    const { data, error } = await visitor.from("pools").select("id");
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });
});
