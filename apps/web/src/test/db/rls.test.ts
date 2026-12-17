// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Postgres compiles to WASM on first use, which is slow on a cold or busy machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

/*
 * Proves the row-level security in supabase/migrations/ with a real Postgres running in-process
 * (PGlite), so it runs anywhere, in CI, with no Docker and no Supabase project.
 *
 * What is faked: only Supabase's own pieces, in the smallest way that behaves the same:
 *   - the `anon` and `authenticated` roles,
 *   - auth.users, and auth.uid(), which reads the signed-in user's id from the request's JWT
 *     claim exactly as Supabase's does.
 * Everything else is the migration files, run as written.
 */

const MIGRATIONS = new URL("../../../../../supabase/migrations/", import.meta.url);

let db: PGlite;

// Made-up people.
const ALICE = "00000000-0000-4000-8000-00000000a11c";
const BOB = "00000000-0000-4000-8000-0000000000b0";

type Params = unknown[];

/** Runs one statement as a signed-in user (or, with null, a visitor with no session). */
async function as(userId: string | null, sql: string, params: Params = []) {
  return db.transaction(async (tx) => {
    if (userId) {
      await tx.exec(`set local role authenticated`);
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    } else {
      await tx.exec(`set local role anon`);
    }
    return (await tx.query<Record<string, unknown>>(sql, params)).rows;
  });
}

const POOL_COLUMNS = `name, shape, length_ft, width_ft, depth_kind, constant_ft, gallons, surface, sanitizer`;
const POOL_VALUES = `'Backyard pool', 'rectangle', 30, 15, 'constant', 5, 16831, 'plaster', 'chlorine'`;

async function newPool(userId: string, name = "Backyard pool"): Promise<string> {
  const rows = await as(
    userId,
    `insert into public.pools (${POOL_COLUMNS}) values ($1, 'rectangle', 30, 15, 'constant', 5, 16831, 'plaster', 'chlorine') returning id`,
    [name],
  );
  return rows[0]!.id as string;
}

async function newTest(userId: string, poolId: string): Promise<string> {
  const rows = await as(
    userId,
    `insert into public.water_tests (pool_id, ph, free_chlorine) values ($1, 7.4, 3) returning id`,
    [poolId],
  );
  return rows[0]!.id as string;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant select on auth.users to authenticated;
  `);
  for (const file of readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(readFileSync(new URL(file, MIGRATIONS), "utf8"));
  }
  await db.query(`insert into auth.users (id) values ($1), ($2)`, [ALICE, BOB]);
});

describe("every table in public", () => {
  it("has row-level security switched on", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it("has a policy for each of select, insert, update and delete", async () => {
    const { rows } = await db.query<{ tablename: string; cmd: string }>(
      `select tablename, cmd from pg_policies where schemaname = 'public'`,
    );
    const tables = new Set(rows.map((r) => r.tablename));
    for (const table of tables) {
      const cmds = rows
        .filter((r) => r.tablename === table)
        .map((r) => r.cmd)
        .sort();
      expect(cmds, table).toEqual(["DELETE", "INSERT", "SELECT", "UPDATE"]);
    }
    expect(tables.size).toBeGreaterThan(0);
  });
});

describe("pools: one person cannot reach another's", () => {
  it("shows each person only their own pools", async () => {
    const alicePool = await newPool(ALICE, "Alice's pool");
    const bobPool = await newPool(BOB, "Bob's pool");

    const aliceSees = await as(ALICE, `select id from public.pools`);
    const bobSees = await as(BOB, `select id from public.pools`);
    expect(aliceSees.map((r) => r.id)).toContain(alicePool);
    expect(aliceSees.map((r) => r.id)).not.toContain(bobPool);
    expect(bobSees.map((r) => r.id)).toContain(bobPool);
    expect(bobSees.map((r) => r.id)).not.toContain(alicePool);
  });

  it("returns nothing when asking for someone else's pool by its exact id", async () => {
    const alicePool = await newPool(ALICE);
    expect(await as(BOB, `select id from public.pools where id = $1`, [alicePool])).toEqual([]);
  });

  it("cannot change or delete someone else's pool", async () => {
    const alicePool = await newPool(ALICE, "Alice's pool");
    expect(
      await as(BOB, `update public.pools set name = 'mine now' where id = $1 returning id`, [
        alicePool,
      ]),
    ).toEqual([]);
    expect(
      await as(BOB, `delete from public.pools where id = $1 returning id`, [alicePool]),
    ).toEqual([]);
    const still = await as(ALICE, `select name from public.pools where id = $1`, [alicePool]);
    expect(still).toEqual([{ name: "Alice's pool" }]);
  });

  it("cannot create a pool in someone else's name", async () => {
    await expect(
      as(BOB, `insert into public.pools (owner_id, ${POOL_COLUMNS}) values ($1, ${POOL_VALUES})`, [
        ALICE,
      ]),
    ).rejects.toThrow(/row-level security/);
  });

  it("cannot give a pool away", async () => {
    const bobPool = await newPool(BOB);
    await expect(
      as(BOB, `update public.pools set owner_id = $1 where id = $2`, [ALICE, bobPool]),
    ).rejects.toThrow(/row-level security/);
  });

  it("owns the pools it creates without sending an owner", async () => {
    const id = await newPool(ALICE);
    const rows = await as(ALICE, `select owner_id from public.pools where id = $1`, [id]);
    expect(rows).toEqual([{ owner_id: ALICE }]);
  });

  it("gives a visitor with no session nothing at all", async () => {
    await newPool(ALICE);
    await expect(as(null, `select id from public.pools`)).rejects.toThrow(/permission denied/);
    await expect(
      as(null, `insert into public.pools (${POOL_COLUMNS}) values (${POOL_VALUES})`),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("water tests: they follow their pool", () => {
  it("are visible to the pool's owner and no one else", async () => {
    const pool = await newPool(ALICE);
    const test = await newTest(ALICE, pool);
    expect((await as(ALICE, `select id from public.water_tests`)).map((r) => r.id)).toContain(test);
    expect(await as(BOB, `select id from public.water_tests where id = $1`, [test])).toEqual([]);
  });

  it("cannot be added to someone else's pool", async () => {
    const alicePool = await newPool(ALICE);
    await expect(newTest(BOB, alicePool)).rejects.toThrow(/row-level security/);
  });

  it("cannot be changed, moved or deleted by someone else", async () => {
    const alicePool = await newPool(ALICE);
    const bobPool = await newPool(BOB);
    const test = await newTest(ALICE, alicePool);

    expect(
      await as(BOB, `update public.water_tests set ph = 9 where id = $1 returning id`, [test]),
    ).toEqual([]);
    expect(
      await as(BOB, `delete from public.water_tests where id = $1 returning id`, [test]),
    ).toEqual([]);
    // The owner cannot move it into a pool that isn't theirs, either.
    await expect(
      as(ALICE, `update public.water_tests set pool_id = $1 where id = $2`, [bobPool, test]),
    ).rejects.toThrow(/row-level security/);
    expect(await as(ALICE, `select ph from public.water_tests where id = $1`, [test])).toEqual([
      { ph: "7.4" },
    ]);
  });

  it("are deleted with their pool", async () => {
    const pool = await newPool(ALICE);
    const test = await newTest(ALICE, pool);
    await as(ALICE, `delete from public.pools where id = $1`, [pool]);
    expect(await db.query(`select id from public.water_tests where id = $1`, [test])).toMatchObject(
      { rows: [] },
    );
  });

  it("gives a visitor with no session nothing at all", async () => {
    await expect(as(null, `select id from public.water_tests`)).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("the database refuses impossible values", () => {
  const bad = (columns: string, values: string) =>
    as(ALICE, `insert into public.pools (${columns}) values (${values})`);

  it.each([
    [
      "a negative size",
      `name, shape, length_ft, width_ft, depth_kind, constant_ft, gallons, surface, sanitizer`,
      `'x','rectangle',-30,15,'constant',5,16831,'plaster','chlorine'`,
    ],
    [
      "a pool 3,000 ft long",
      `name, shape, length_ft, width_ft, depth_kind, constant_ft, gallons, surface, sanitizer`,
      `'x','rectangle',3000,15,'constant',5,16831,'plaster','chlorine'`,
    ],
    [
      "a rectangle with no width",
      `name, shape, length_ft, depth_kind, constant_ft, gallons, surface, sanitizer`,
      `'x','rectangle',30,'constant',5,16831,'plaster','chlorine'`,
    ],
    [
      "a round pool with a length",
      `name, shape, diameter_ft, length_ft, depth_kind, constant_ft, gallons, surface, sanitizer`,
      `'x','round',20,30,'constant',5,16831,'plaster','chlorine'`,
    ],
    [
      "a kidney narrower than it is wide",
      `name, shape, length_ft, widest_ft, narrowest_ft, depth_kind, constant_ft, gallons, surface, sanitizer`,
      `'x','kidney',30,10,12,'constant',5,16831,'plaster','chlorine'`,
    ],
    [
      "a deep end shallower than the shallow end",
      `name, shape, length_ft, width_ft, depth_kind, shallow_ft, deep_ft, gallons, surface, sanitizer`,
      `'x','rectangle',30,15,'sloped',8,3,16831,'plaster','chlorine'`,
    ],
    [
      "both a constant and a sloped depth",
      `name, shape, length_ft, width_ft, depth_kind, constant_ft, shallow_ft, deep_ft, gallons, surface, sanitizer`,
      `'x','rectangle',30,15,'constant',5,3,8,16831,'plaster','chlorine'`,
    ],
    [
      "zero gallons",
      `name, shape, length_ft, width_ft, depth_kind, constant_ft, gallons, surface, sanitizer`,
      `'x','rectangle',30,15,'constant',5,0,'plaster','chlorine'`,
    ],
    [
      "an unknown surface",
      `name, shape, length_ft, width_ft, depth_kind, constant_ft, gallons, surface, sanitizer`,
      `'x','rectangle',30,15,'constant',5,16831,'tile','chlorine'`,
    ],
    [
      "a blank name",
      `name, shape, length_ft, width_ft, depth_kind, constant_ft, gallons, surface, sanitizer`,
      `'   ','rectangle',30,15,'constant',5,16831,'plaster','chlorine'`,
    ],
    ["a ZIP code with letters", `zip_code, ${POOL_COLUMNS}`, `'7301A', ${POOL_VALUES}`],
  ])("rejects a pool with %s", async (_label, columns, values) => {
    await expect(bad(columns, values)).rejects.toThrow(/violates check constraint/);
  });

  it("accepts a valid pool, with and without a ZIP code", async () => {
    await expect(
      bad(`zip_code, ${POOL_COLUMNS}`, `'73034', ${POOL_VALUES}`),
    ).resolves.toBeDefined();
    await expect(bad(POOL_COLUMNS, POOL_VALUES)).resolves.toBeDefined();
  });

  it.each([
    ["a pH of 15", `ph`, `15`],
    ["a negative reading", `free_chlorine`, `-1`],
    ["a 300 °F pool", `temperature_f`, `300`],
    ["a test with no readings", `entered_by`, `'homeowner'`],
    ["a plan with no engine version", `plan`, `'{"steps":[]}'::jsonb`],
  ])("rejects a water test with %s", async (_label, column, value) => {
    const pool = await newPool(ALICE);
    await expect(
      as(ALICE, `insert into public.water_tests (pool_id, ${column}) values ($1, ${value})`, [
        pool,
      ]),
    ).rejects.toThrow(/violates check constraint/);
  });

  it("keeps a plan together with the engine version that made it", async () => {
    const pool = await newPool(ALICE);
    await expect(
      as(
        ALICE,
        `insert into public.water_tests (pool_id, ph, plan, engine_version) values ($1, 7.0, '{"steps":[]}'::jsonb, '0.2.0')`,
        [pool],
      ),
    ).resolves.toBeDefined();
  });
});

describe("updated_at", () => {
  it("moves forward when a pool changes", async () => {
    const id = await newPool(ALICE);
    const [before] = await as(ALICE, `select updated_at from public.pools where id = $1`, [id]);
    await new Promise((r) => setTimeout(r, 20));
    await as(ALICE, `update public.pools set name = 'Renamed' where id = $1`, [id]);
    const [after] = await as(ALICE, `select updated_at from public.pools where id = $1`, [id]);
    expect(new Date(after!.updated_at as string).getTime()).toBeGreaterThan(
      new Date(before!.updated_at as string).getTime(),
    );
  });
});
