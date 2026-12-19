import { describe, expect, it } from "vitest";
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
    });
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
