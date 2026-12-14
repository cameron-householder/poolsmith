import { describe, expect, it } from "vitest";
import { cyanurateAlkalinity, saturationIndex } from "../src/index.js";

describe("saturationIndex", () => {
  it("matches a hand calculation: pH 7.5, 77 °F, CH 300, TA 100, no CYA, TDS 1,000", () => {
    // A = (log10 1000 − 1) / 10                 = 0.2
    // B = −13.12 × log10(298.15) + 34.55        = 2.08546
    // C = log10 300 − 0.4                       = 2.07712
    // D = log10 100                             = 2
    // pHs = 9.3 + 0.2 + 2.08546 − 4.07712       = 7.50834
    // LSI = 7.5 − 7.50834                       = −0.00834
    const result = saturationIndex({ pH: 7.5, temperatureF: 77, calciumHardness: 300, totalAlkalinity: 100 });
    expect(result.pHs).toBeCloseTo(7.50834, 4);
    expect(result.lsi).toBeCloseTo(-0.00834, 4);
    expect(result.carbonateAlkalinity).toBe(100);
    expect(result.status).toBe("balanced");
  });

  it("subtracts the alkalinity that stabilizer contributes", () => {
    const withoutCya = saturationIndex({ pH: 7.5, temperatureF: 80, calciumHardness: 250, totalAlkalinity: 90 });
    const withCya = saturationIndex({ pH: 7.5, temperatureF: 80, calciumHardness: 250, totalAlkalinity: 90, cyanuricAcid: 60 });
    expect(withCya.carbonateAlkalinity).toBeLessThan(withoutCya.carbonateAlkalinity);
    expect(withCya.lsi).toBeLessThan(withoutCya.lsi);
  });

  it("flags cold, soft, low-pH water as corrosive", () => {
    const result = saturationIndex({ pH: 7.0, temperatureF: 60, calciumHardness: 100, totalAlkalinity: 50, cyanuricAcid: 30 });
    expect(result.status).toBe("corrosive");
    expect(result.lsi).toBeLessThan(-0.3);
  });

  it("flags hot, hard, high-pH water as scaling", () => {
    const result = saturationIndex({ pH: 8.0, temperatureF: 92, calciumHardness: 600, totalAlkalinity: 150 });
    expect(result.status).toBe("scaling");
    expect(result.lsi).toBeGreaterThan(0.3);
  });

  it("warmer water scales more readily", () => {
    const base = { pH: 7.5, calciumHardness: 300, totalAlkalinity: 100 };
    expect(saturationIndex({ ...base, temperatureF: 90 }).lsi).toBeGreaterThan(saturationIndex({ ...base, temperatureF: 60 }).lsi);
  });

  it("more dissolved solids lower the index (salt pools)", () => {
    const base = { pH: 7.5, temperatureF: 80, calciumHardness: 300, totalAlkalinity: 100 };
    expect(saturationIndex({ ...base, totalDissolvedSolids: 3500 }).lsi).toBeLessThan(saturationIndex(base).lsi);
  });

  describe("rejects readings that can't be right", () => {
    it.each([
      ["pH 14", { pH: 14, temperatureF: 80, calciumHardness: 300, totalAlkalinity: 100 }],
      ["zero calcium", { pH: 7.5, temperatureF: 80, calciumHardness: 0, totalAlkalinity: 100 }],
      ["water below freezing", { pH: 7.5, temperatureF: 20, calciumHardness: 300, totalAlkalinity: 100 }],
      ["NaN alkalinity", { pH: 7.5, temperatureF: 80, calciumHardness: 300, totalAlkalinity: Number.NaN }],
    ])("%s", (_label, test) => {
      expect(() => saturationIndex(test)).toThrow(RangeError);
    });

    it("stabilizer that accounts for all the alkalinity", () => {
      expect(() =>
        saturationIndex({ pH: 7.8, temperatureF: 80, calciumHardness: 300, totalAlkalinity: 20, cyanuricAcid: 200 }),
      ).toThrow(/one of the two readings is likely wrong/);
    });
  });
});

describe("cyanurateAlkalinity", () => {
  it("is about a third of the CYA reading at pH 7.5, the rule of thumb test kits print", () => {
    // 30 × (50.04 / 129.08) × 1 / (1 + 10^(6.88 − 7.5)) = 9.38
    expect(cyanurateAlkalinity(30, 7.5)).toBeCloseTo(9.38, 2);
    expect(cyanurateAlkalinity(30, 7.5) / 30).toBeGreaterThan(0.28);
    expect(cyanurateAlkalinity(30, 7.5) / 30).toBeLessThan(0.36);
  });

  it("rises with pH as more cyanuric acid ionizes", () => {
    expect(cyanurateAlkalinity(50, 7.8)).toBeGreaterThan(cyanurateAlkalinity(50, 7.2));
  });
});
