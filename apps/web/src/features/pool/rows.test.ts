import { describe, expect, it } from "vitest";
import { emptyForm, validateForm, volumeOf, type PoolForm, type PoolRecord } from "./model";
import { poolToRow, rowToPool } from "./rows";

function poolFrom(form: Partial<PoolForm>): PoolRecord {
  const result = validateForm({ ...emptyForm, name: "Test pool", constantFt: "5", ...form });
  if (!result.ok) throw new Error(`form should be valid: ${JSON.stringify(result.errors)}`);
  return result.pool;
}

const SHAPES: [string, Partial<PoolForm>][] = [
  ["rectangle", { shape: "rectangle", lengthFt: "30", widthFt: "15" }],
  ["oval", { shape: "oval", lengthFt: "28", widthFt: "14" }],
  ["round", { shape: "round", diameterFt: "20" }],
  ["kidney", { shape: "kidney", lengthFt: "30", widestFt: "15", narrowestFt: "10" }],
];

describe("pool rows", () => {
  it.each(SHAPES)("round-trips a %s pool", (_name, form) => {
    const pool = poolFrom({ ...form, zipCode: "73034" });
    expect(rowToPool(poolToRow(pool, volumeOf(pool)))).toEqual(pool);
  });

  it("round-trips a sloped floor and a pool with no ZIP code", () => {
    const pool = poolFrom({
      shape: "round",
      diameterFt: "20",
      depthKind: "sloped",
      shallowFt: "3.5",
      deepFt: "8",
    });
    const row = poolToRow(pool, volumeOf(pool));
    expect(row).toMatchObject({ depth_kind: "sloped", constant_ft: null, zip_code: null });
    expect(rowToPool(row)).toEqual(pool);
  });

  it("writes null for every measurement the shape doesn't use, so an edit clears the old ones", () => {
    const row = poolToRow(poolFrom({ shape: "round", diameterFt: "20" }), 7000);
    expect(row).toMatchObject({
      diameter_ft: 20,
      length_ft: null,
      width_ft: null,
      widest_ft: null,
      narrowest_ft: null,
    });
  });

  it("stores the engine's gallons, not a rounded figure", () => {
    // 30 × 15 × 5 = 2,250 ft³ × 7.48052 gal/ft³
    const pool = poolFrom({ shape: "rectangle", lengthFt: "30", widthFt: "15" });
    expect(poolToRow(pool, volumeOf(pool)).gallons).toBeCloseTo(16_831.17, 1);
  });

  it("reads numbers that arrive as text", () => {
    const pool = poolFrom({ shape: "rectangle", lengthFt: "30", widthFt: "15" });
    const row = { ...poolToRow(pool, 1), length_ft: "30", width_ft: "15", constant_ft: "5" };
    expect(rowToPool(row)).toEqual(pool);
  });

  it.each([
    ["an unknown shape", { shape: "star" }],
    ["a missing measurement", { width_ft: null }],
    ["a negative size", { length_ft: -3 }],
    ["an unknown surface", { surface: "tile" }],
  ])("treats a row with %s as damaged", (_label, change) => {
    const pool = poolFrom(SHAPES[0]![1]);
    expect(rowToPool({ ...poolToRow(pool, 1), ...change })).toBeNull();
  });
});
