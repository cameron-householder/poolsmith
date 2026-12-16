import { describe, expect, it } from "vitest";
import {
  ACID_PRODUCTS,
  acidToLowerPh,
  phAfterBakingSoda,
  phAfterChange,
  sodaAshToRaisePh,
  type PhChangeRequest,
} from "../src/index.js";

const BASE: PhChangeRequest = { poolGallons: 10_000, pH: 7.2, targetPh: 7.5, totalAlkalinity: 80 };
const ounces = (request: PhChangeRequest) => sodaAshToRaisePh(request).mass.ounces;

describe("sodaAshToRaisePh", () => {
  it("matches a hand calculation: 10,000 gal, pH 7.2 to 7.5, TA 80, no stabilizer, TDS 1,000", () => {
    // Same constants as the acid case: pK1' 6.2842, pK2' 10.1326
    // Carbonate alkalinity per mole of carbon: 0.89290 at pH 7.2, 0.94497 at pH 7.5
    // Carbon at the start: 1.7902 mmol/L
    // x = (1.7902 × 0.94497 + water's share − 1.5986) ÷ (2 − 0.94497) = 0.08856 mmol/L
    // 0.08856 mmol/L × 37,854 L × 105.99 g/mol = 355.3 g = 12.53 oz; alkalinity up 2x = 8.86 ppm
    const dose = sodaAshToRaisePh(BASE);
    expect(dose.mass.grams).toBeCloseTo(355.3, 1);
    expect(dose.mass.ounces).toBeCloseTo(12.53, 2);
    expect(dose.totalAlkalinityRise).toBeCloseTo(8.863, 2);
    expect(dose.totalAlkalinityAfter).toBeCloseTo(88.863, 2);
  });

  it("the alkalinity it reports adding is exactly what that much soda ash carries", () => {
    // Published figure: about 0.88 lb (14 oz) of soda ash raises 10,000 gal by 10 ppm alkalinity.
    // Each mole of Na2CO3 is two equivalents: 10 ppm → 7.564 eq → 3.782 mol × 105.99 g = 0.884 lb
    const dose = sodaAshToRaisePh({ ...BASE, totalAlkalinity: 120, cyanuricAcid: 50, targetPh: 7.8 });
    const poundsPer10Ppm = 0.8838;
    expect(dose.mass.pounds).toBeCloseTo((dose.totalAlkalinityRise / 10) * poundsPer10Ppm, 3);
  });

  it("needs nothing when the pH is already at the target", () => {
    expect(ounces({ ...BASE, targetPh: 7.2 })).toBe(0);
  });

  it("needs more when alkalinity is higher, or stabilizer is present", () => {
    expect(ounces({ ...BASE, totalAlkalinity: 120 })).toBeGreaterThan(ounces(BASE));
    expect(ounces({ ...BASE, cyanuricAcid: 50 })).toBeGreaterThan(ounces(BASE));
  });

  it("needs more for a bigger rise, and is linear in pool size", () => {
    expect(ounces({ ...BASE, targetPh: 7.8 })).toBeGreaterThan(ounces(BASE));
    expect(ounces({ ...BASE, poolGallons: 25_000 })).toBeCloseTo(2.5 * ounces(BASE), 8);
  });

  it("scales for a product that is not pure", () => {
    expect(sodaAshToRaisePh(BASE, 98).mass.grams).toBeCloseTo(sodaAshToRaisePh(BASE).mass.grams / 0.98, 8);
  });

  it("raises alkalinity more than acid lowers it over the same pH span, because it adds carbon", () => {
    const up = sodaAshToRaisePh(BASE).totalAlkalinityRise;
    const down = acidToLowerPh(
      { ...BASE, pH: 7.5, targetPh: 7.2, totalAlkalinity: 80 },
      ACID_PRODUCTS.muriatic31_45,
    ).totalAlkalinityDrop;
    expect(up).toBeGreaterThan(down);
  });

  it("rejects a target below the current pH and impossible readings", () => {
    expect(() => sodaAshToRaisePh({ ...BASE, targetPh: 7.0 })).toThrow(/only raises pH/);
    expect(() => sodaAshToRaisePh({ ...BASE, pH: 14 })).toThrow(RangeError);
    expect(() => sodaAshToRaisePh({ ...BASE, totalAlkalinity: 10, cyanuricAcid: 100 })).toThrow(/likely wrong/);
    expect(() => sodaAshToRaisePh(BASE, 0)).toThrow(RangeError);
  });
});

describe("phAfterBakingSoda", () => {
  it("matches a hand calculation: +50 ppm from pH 7.2, TA 50, CYA 10 ends near pH 7.47", () => {
    // Baking soda adds one carbon per equivalent; solving the same carbonate balance by hand
    // (bisection on pH) gives 7.466.
    expect(phAfterBakingSoda({ pH: 7.2, totalAlkalinity: 50, cyanuricAcid: 10 }, 50)).toBeCloseTo(7.466, 2);
  });

  it("barely moves pH when the water is already high: pH 8.0, TA 50, CYA 30, +30 ppm → 8.06", () => {
    expect(phAfterBakingSoda({ pH: 8.0, totalAlkalinity: 50, cyanuricAcid: 30 }, 30)).toBeCloseTo(8.06, 2);
  });

  it("changes nothing when nothing is added", () => {
    expect(phAfterBakingSoda({ pH: 7.4, totalAlkalinity: 90 }, 0)).toBeCloseTo(7.4, 8);
  });
});

describe("phAfterChange agrees with the dose functions", () => {
  const water = { pH: 7.3, totalAlkalinity: 90, cyanuricAcid: 40 };

  it("the soda ash dose for pH 7.6 lands on 7.6", () => {
    const dose = sodaAshToRaisePh({ ...water, poolGallons: 10_000, targetPh: 7.6 });
    expect(phAfterChange(water, dose.totalAlkalinityRise, 0.5)).toBeCloseTo(7.6, 6);
  });

  it("the acid dose for pH 7.0 lands on 7.0", () => {
    const dose = acidToLowerPh({ ...water, poolGallons: 10_000, targetPh: 7.0 }, ACID_PRODUCTS.muriatic31_45);
    expect(phAfterChange(water, -dose.totalAlkalinityDrop, 0)).toBeCloseTo(7.0, 6);
  });

  it("rejects taking alkalinity to zero", () => {
    expect(() => phAfterChange(water, -95, 0)).toThrow(RangeError);
  });
});
