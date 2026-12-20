import { describe, expect, it } from "vitest";
import type { PoolProfile } from "@poolsmith/chem";
import { chartOptions, describeSeries, formatChartValue, seriesFor } from "./history";
import type { Readings, SavedTest } from "./readings";

const pool: PoolProfile = { surface: "plaster", sanitizer: "chlorine" };

function test(testedAt: string, readings: Readings): SavedTest {
  return { id: null, testedAt, readings, plan: null, engineVersion: null };
}

// Newest first, the way the store hands them over.
const tests = [
  test("2026-12-10T15:00:00.000Z", { pH: 7.5, freeChlorine: 3, cyanuricAcid: 40 }),
  test("2026-12-05T15:00:00.000Z", { pH: 7.9, freeChlorine: 1 }),
  test("2026-12-01T15:00:00.000Z", { pH: 7.2 }),
];

describe("chartOptions", () => {
  it("lists only readings that were ever logged, in the order they are asked", () => {
    expect(chartOptions(tests, pool).map((o) => [o.key, o.count])).toEqual([
      ["pH", 3],
      ["freeChlorine", 2],
      ["cyanuricAcid", 1],
    ]);
  });

  it("gives each option its unit", () => {
    const units = Object.fromEntries(chartOptions(tests, pool).map((o) => [o.key, o.unit]));
    expect(units).toEqual({ pH: "pH", freeChlorine: "ppm", cyanuricAcid: "ppm" });
  });

  it("offers water balance only when it can be worked out from a test", () => {
    const full = test("2026-12-12T15:00:00.000Z", {
      pH: 7.5,
      totalAlkalinity: 90,
      calciumHardness: 300,
      temperatureF: 82,
    });
    const keys = chartOptions([full, ...tests], pool).map((o) => o.key);
    expect(keys.at(-1)).toBe("saturationIndex");
    expect(chartOptions(tests, pool).map((o) => o.key)).not.toContain("saturationIndex");
  });

  it("is empty with no tests", () => {
    expect(chartOptions([], pool)).toEqual([]);
  });
});

describe("seriesFor", () => {
  it("draws oldest first, whatever order the tests come in", () => {
    const series = seriesFor("pH", tests, pool);
    expect(series.points.map((p) => p.value)).toEqual([7.2, 7.9, 7.5]);
    expect(series.points.map((p) => p.t)).toEqual([...series.points.map((p) => p.t)].sort());
  });

  it("skips tests that left the reading out", () => {
    expect(seriesFor("freeChlorine", tests, pool).points.map((p) => p.value)).toEqual([1, 3]);
  });

  it("takes the ideal band from the engine, for the newest test with the reading", () => {
    // Plaster pool: the engine's ideal pH band, not a number copied here.
    const band = seriesFor("pH", tests, pool).band;
    expect(band).not.toBeNull();
    expect(band!.min).toBeLessThan(band!.max);
    expect(band!.min).toBeGreaterThanOrEqual(7.2);
    expect(band!.max).toBeLessThanOrEqual(7.8);
  });

  it("moves the free chlorine band with the stabilizer reading", () => {
    const low = seriesFor(
      "freeChlorine",
      [test("2026-12-10T15:00:00.000Z", { freeChlorine: 3, cyanuricAcid: 30 })],
      pool,
    );
    const high = seriesFor(
      "freeChlorine",
      [test("2026-12-10T15:00:00.000Z", { freeChlorine: 3, cyanuricAcid: 80 })],
      pool,
    );
    expect(high.band!.min).toBeGreaterThan(low.band!.min);
  });

  it("has no band for a reading with no target", () => {
    expect(
      seriesFor("temperatureF", [test("2026-12-10T15:00:00.000Z", { temperatureF: 82 })], pool)
        .band,
    ).toBeNull();
  });

  it("is empty, with no band, when no test has the reading", () => {
    const series = seriesFor("salt", tests, pool);
    expect(series.points).toEqual([]);
    expect(series.band).toBeNull();
  });

  it("charts the water balance the engine works out", () => {
    const full = test("2026-12-12T15:00:00.000Z", {
      pH: 7.5,
      totalAlkalinity: 90,
      calciumHardness: 300,
      temperatureF: 82,
    });
    const series = seriesFor("saturationIndex", [full], pool);
    expect(series.points).toHaveLength(1);
    expect(Math.abs(series.points[0]!.value)).toBeLessThan(2);
    expect(series.band).not.toBeNull();
  });
});

describe("formatChartValue", () => {
  it("puts the unit on every reading", () => {
    expect(formatChartValue("pH", 7)).toBe("7.0 pH");
    expect(formatChartValue("freeChlorine", 3)).toBe("3 ppm");
    expect(formatChartValue("temperatureF", 82)).toBe("82 °F");
  });

  it("signs the water balance", () => {
    expect(formatChartValue("saturationIndex", -0.3)).toBe("−0.30");
    expect(formatChartValue("saturationIndex", 0.12)).toBe("+0.12");
  });
});

describe("describeSeries", () => {
  it("says the first and latest values and the ideal band", () => {
    const text = describeSeries(seriesFor("pH", tests, pool));
    expect(text).toContain("pH over 3 tests: from 7.2 pH to 7.5 pH.");
    expect(text).toContain("Ideal:");
  });

  it("says so when there is one reading, and when there are none", () => {
    expect(describeSeries(seriesFor("cyanuricAcid", tests, pool))).toContain(
      "one reading so far, 40 ppm",
    );
    expect(describeSeries(seriesFor("salt", tests, pool))).toBe("Salt: no readings yet.");
  });
});
