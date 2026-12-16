import { describe, expect, it } from "vitest";
import { ACID_PRODUCTS, acidNormality, acidToLowerAlkalinity, acidToLowerPh, type PhChangeRequest } from "../src/index.js";

const MURIATIC = ACID_PRODUCTS.muriatic31_45;
const BASE: PhChangeRequest = { poolGallons: 10_000, pH: 7.8, targetPh: 7.5, totalAlkalinity: 80 };

const fluidOunces = (request: PhChangeRequest) => acidToLowerPh(request, MURIATIC).volume!.fluidOunces;

describe("acidNormality", () => {
  it("31.45% muriatic is about 10 equivalents per liter", () => {
    // 0.3145 × 1,156 g/L ÷ 36.461 g/mol = 9.971
    expect(acidNormality(MURIATIC)).toBeCloseTo(9.971, 3);
  });

  it("14.5% muriatic takes about 2.3 times the volume of 31.45%", () => {
    // (31.45 × 1.156) ÷ (14.5 × 1.07) = 2.343
    expect(acidNormality(MURIATIC) / acidNormality(ACID_PRODUCTS.muriatic14_5)).toBeCloseTo(2.343, 3);
  });
});

describe("acidToLowerPh", () => {
  it("matches a hand calculation: 10,000 gal, pH 7.8 to 7.5, TA 80, no stabilizer, TDS 1,000", () => {
    // Ionic strength 0.025 → log γ1 = −0.0658 (Davies)
    // pK1' = 6.35 − 0.0658 = 6.2842;  pK2' = 10.33 + 0.0658 − 0.2632 = 10.1326
    // Carbonate alkalinity per mole of DIC: 0.97503 at pH 7.8, 0.94497 at pH 7.5
    // DIC = 1.5985 meq/L ÷ 0.97503 = 1.6388 mmol/L (after water's own tiny share)
    // Alkalinity falls 2.485 ppm → 1.8799 eq in 37,854 L ÷ 9.9713 eq/L = 188.5 mL = 6.375 fl oz
    const dose = acidToLowerPh(BASE, MURIATIC);
    expect(dose.volume!.fluidOunces).toBeCloseTo(6.375, 2);
    expect(dose.totalAlkalinityDrop).toBeCloseTo(2.485, 2);
    expect(dose.totalAlkalinityAfter).toBeCloseTo(77.515, 2);
    expect(dose.mass).toBeUndefined();
  });

  it("the alkalinity it reports dropping is exactly what that much acid neutralizes", () => {
    const dose = acidToLowerPh({ ...BASE, totalAlkalinity: 110, cyanuricAcid: 50 }, MURIATIC);
    const sameAcid = acidToLowerAlkalinity(BASE.poolGallons, dose.totalAlkalinityDrop, MURIATIC);
    expect(sameAcid.volume!.milliliters).toBeCloseTo(dose.volume!.milliliters, 6);
  });

  it("needs nothing when the pH is already at the target", () => {
    expect(fluidOunces({ ...BASE, targetPh: 7.8 })).toBe(0);
  });

  it("needs more acid when alkalinity is higher", () => {
    expect(fluidOunces({ ...BASE, totalAlkalinity: 120 })).toBeGreaterThan(fluidOunces(BASE));
  });

  it("needs more acid when stabilizer is present, because cyanurate buffers too", () => {
    expect(fluidOunces({ ...BASE, cyanuricAcid: 50 })).toBeGreaterThan(fluidOunces(BASE));
  });

  it("needs more acid for a bigger drop", () => {
    expect(fluidOunces({ ...BASE, targetPh: 7.2 })).toBeGreaterThan(fluidOunces(BASE));
  });

  it("is linear in pool size", () => {
    expect(fluidOunces({ ...BASE, poolGallons: 25_000 })).toBeCloseTo(2.5 * fluidOunces(BASE), 8);
  });

  it("dry acid: about 8.5 oz for the same change", () => {
    // 1.8799 eq × 120.06 g/mol ÷ 0.932 = 242.2 g = 8.54 oz
    const dose = acidToLowerPh(BASE, ACID_PRODUCTS.dryAcid);
    expect(dose.mass!.ounces).toBeCloseTo(8.54, 2);
    expect(dose.volume).toBeUndefined();
  });

  describe("rejects requests that can't be right", () => {
    it.each([
      ["a target above the current pH", { ...BASE, targetPh: 8.0 }],
      ["a pH a pool can't have", { ...BASE, pH: 9.5 }],
      ["a target below 6.8", { ...BASE, targetPh: 6.5 }],
      ["zero alkalinity", { ...BASE, totalAlkalinity: 0 }],
      ["NaN gallons", { ...BASE, poolGallons: Number.NaN }],
    ])("%s", (_label, request) => {
      expect(() => acidToLowerPh(request, MURIATIC)).toThrow(RangeError);
    });

    it("stabilizer that accounts for all the alkalinity", () => {
      expect(() => acidToLowerPh({ ...BASE, totalAlkalinity: 20, cyanuricAcid: 200 }, MURIATIC)).toThrow(
        /one of the two readings is likely wrong/,
      );
    });
  });
});

describe("acidToLowerAlkalinity", () => {
  it("about one quart of 31.45% muriatic lowers 10,000 gal by 12.5 ppm", () => {
    // 12.5 ppm as CaCO3 = 0.2498 meq/L × 37,854 L = 9.455 eq ÷ 9.971 eq/L = 948 mL = 32.1 fl oz
    const amount = acidToLowerAlkalinity(10_000, 12.5, MURIATIC);
    expect(amount.volume!.fluidOunces).toBeCloseTo(32.06, 2);
    expect(amount.mass).toBeUndefined();
    expect(amount.product).toBe(MURIATIC);
  });

  it("gives dry acid by weight", () => {
    const amount = acidToLowerAlkalinity(10_000, 12.5, ACID_PRODUCTS.dryAcid);
    expect(amount.volume).toBeUndefined();
    // 9.455 eq × 120.06 g/mol ÷ 0.932 = 1,218 g = 2.69 lb
    expect(amount.mass!.pounds).toBeCloseTo(2.685, 2);
  });

  it("rejects a negative drop", () => {
    expect(() => acidToLowerAlkalinity(10_000, -5, MURIATIC)).toThrow(RangeError);
  });
});
