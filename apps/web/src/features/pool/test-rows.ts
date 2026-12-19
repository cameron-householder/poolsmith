import { ENGINE_VERSION, parsePlan, type StoredPlan } from "./plan";
import { cleanReadings, savedTestSchema, type Readings, type SavedTest } from "./readings";

/** A row of `public.water_tests` as the app sends it (supabase/migrations). */
export interface TestRow {
  pool_id: string;
  free_chlorine: number | null;
  ph: number | null;
  total_alkalinity: number | null;
  calcium_hardness: number | null;
  cyanuric_acid: number | null;
  salt: number | null;
  temperature_f: number | null;
  plan: StoredPlan | null;
  engine_version: string | null;
}

export function testToRow(poolId: string, readings: Readings, plan?: StoredPlan): TestRow {
  return {
    pool_id: poolId,
    free_chlorine: readings.freeChlorine ?? null,
    ph: readings.pH ?? null,
    total_alkalinity: readings.totalAlkalinity ?? null,
    calcium_hardness: readings.calciumHardness ?? null,
    cyanuric_acid: readings.cyanuricAcid ?? null,
    salt: readings.salt ?? null,
    temperature_f: readings.temperatureF ?? null,
    // The table requires a plan to come with the engine version that made it.
    plan: plan ?? null,
    engine_version: plan ? ENGINE_VERSION : null,
  };
}

const num = (v: unknown): number | undefined =>
  v === null || v === undefined ? undefined : Number(v);

/** Reads a row back into a saved test, checking it like any other input. Null if it doesn't fit. */
export function rowToTest(input: object): SavedTest | null {
  const row = input as Record<string, unknown>;
  const testedAt = typeof row.tested_at === "string" ? new Date(row.tested_at) : null;
  const parsed = savedTestSchema.safeParse({
    testedAt: testedAt && !Number.isNaN(testedAt.getTime()) ? testedAt.toISOString() : "",
    readings: {
      pH: num(row.ph),
      freeChlorine: num(row.free_chlorine),
      totalAlkalinity: num(row.total_alkalinity),
      calciumHardness: num(row.calcium_hardness),
      cyanuricAcid: num(row.cyanuric_acid),
      salt: num(row.salt),
      temperatureF: num(row.temperature_f),
    },
  });
  if (!parsed.success) return null;
  const readings = cleanReadings(parsed.data.readings);
  if (Object.keys(readings).length === 0) return null;
  return {
    id: String(row.id ?? ""),
    testedAt: parsed.data.testedAt,
    readings,
    plan: parsePlan(row.plan),
    engineVersion: typeof row.engine_version === "string" ? row.engine_version : null,
  };
}
