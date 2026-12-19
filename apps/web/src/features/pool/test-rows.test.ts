import { describe, expect, it } from "vitest";
import { emptyForm, validateForm } from "./model";
import { ENGINE_VERSION, makePlan } from "./plan";
import type { Readings } from "./readings";
import { rowToTest, testToRow } from "./test-rows";

const POOL = "00000000-0000-4000-8000-000000000001";
const all: Readings = {
  pH: 7.4,
  freeChlorine: 3,
  totalAlkalinity: 90,
  calciumHardness: 300,
  cyanuricAcid: 40,
  salt: 3200,
  temperatureF: 82,
};

describe("test rows", () => {
  it("maps every reading to its column, and leaves out readings not taken as null", () => {
    expect(testToRow(POOL, all)).toEqual({
      pool_id: POOL,
      ph: 7.4,
      free_chlorine: 3,
      total_alkalinity: 90,
      calcium_hardness: 300,
      cyanuric_acid: 40,
      salt: 3200,
      temperature_f: 82,
      plan: null,
      engine_version: null,
    });
    expect(testToRow(POOL, { pH: 7.4 })).toMatchObject({
      ph: 7.4,
      free_chlorine: null,
      salt: null,
    });
  });

  it("round-trips, with the database's id and time", () => {
    const row = { ...testToRow(POOL, all), id: "t1", tested_at: "2026-12-19T18:00:00+00:00" };
    expect(rowToTest(row)).toEqual({
      id: "t1",
      testedAt: "2026-12-19T18:00:00.000Z",
      readings: all,
      plan: null,
      engineVersion: null,
    });
  });

  it("stores the plan with the engine version that made it, and reads both back", () => {
    const pool = validateForm({
      ...emptyForm,
      name: "P",
      lengthFt: "30",
      widthFt: "15",
      constantFt: "5",
    });
    if (!pool.ok) throw new Error("fixture");
    const plan = makePlan(pool.pool, all, "clear");
    const row = testToRow(POOL, all, plan);
    // The table refuses a plan without its engine version, so they always travel together.
    expect(row.engine_version).toBe(ENGINE_VERSION);
    const back = rowToTest({
      ...JSON.parse(JSON.stringify(row)),
      id: "t1",
      tested_at: "2026-12-19T18:00:00Z",
    });
    expect(back?.plan).toEqual(plan);
    expect(back?.engineVersion).toBe(ENGINE_VERSION);
  });

  it("reads numbers that arrive as text", () => {
    const row = {
      ...testToRow(POOL, { pH: 7.4 }),
      ph: "7.4",
      id: "t1",
      tested_at: "2026-12-19T18:00:00Z",
    };
    expect(rowToTest(row)?.readings).toEqual({ pH: 7.4 });
  });

  it.each([
    ["no readings", { ...testToRow(POOL, {}), id: "t", tested_at: "2026-12-19T18:00:00Z" }],
    ["a bad time", { ...testToRow(POOL, { pH: 7 }), id: "t", tested_at: "whenever" }],
    ["a missing time", { ...testToRow(POOL, { pH: 7 }), id: "t" }],
  ])("treats a row with %s as damaged", (_label, row) => expect(rowToTest(row)).toBeNull());
});
