import { describe, expect, it } from "vitest";
import {
  CHLORINE_PRODUCTS,
  bakingSodaForAlkalinity,
  calciumChlorideForHardness,
  chlorineDose,
  stabilizerForCya,
} from "../src/index.js";

const TEN_K = 10_000;

/** Relative difference, so a reference figure can be matched to a stated tolerance. */
const within = (actual: number, expected: number, tolerance: number) =>
  expect(Math.abs(actual - expected) / expected).toBeLessThan(tolerance);

describe("chlorineDose", () => {
  it("12.5% liquid: about 10.2 fl oz raises 10,000 gal by 1 ppm", () => {
    // 37,854 L × 1 mg/L = 37.85 g of chlorine; at 125 g/L that is 302.8 mL = 10.24 fl oz
    const dose = chlorineDose(TEN_K, 1, CHLORINE_PRODUCTS.liquid12_5);
    expect(dose.volume?.milliliters).toBeCloseTo(302.83, 1);
    expect(dose.volume?.fluidOunces).toBeCloseTo(10.24, 2);
    expect(dose.mass).toBeUndefined();
    expect(dose.adds).toEqual({ cyaPpm: 0, calciumHardnessPpm: 0 });
  });

  it("10% liquid needs 25% more than 12.5%", () => {
    const strong = chlorineDose(TEN_K, 5, CHLORINE_PRODUCTS.liquid12_5).volume!.milliliters;
    const weak = chlorineDose(TEN_K, 5, CHLORINE_PRODUCTS.liquid10).volume!.milliliters;
    expect(weak / strong).toBeCloseTo(1.25, 10);
  });

  it("65% cal-hypo: about 2 oz per ppm in 10,000 gal, and adds ~0.7 ppm calcium per ppm", () => {
    // 37.85 g / 0.65 = 58.24 g = 2.05 oz
    const dose = chlorineDose(TEN_K, 1, CHLORINE_PRODUCTS.calHypo65);
    expect(dose.mass?.ounces).toBeCloseTo(2.05, 2);
    // Ca(OCl)2: one calcium per two Cl2 → 100.09 / (2 × 70.906) = 0.706
    expect(dose.adds.calciumHardnessPpm).toBeCloseTo(0.706, 3);
    expect(dose.adds.cyaPpm).toBe(0);
  });

  it("dichlor adds ~0.9 ppm CYA per ppm of chlorine", () => {
    // NaDCC: one cyanuric acid per two Cl2 → 129.08 / (2 × 70.906) = 0.910
    expect(chlorineDose(TEN_K, 10, CHLORINE_PRODUCTS.dichlor56).adds.cyaPpm).toBeCloseTo(9.1, 1);
  });

  it("trichlor adds ~0.6 ppm CYA per ppm of chlorine", () => {
    // TCCA: one cyanuric acid per three Cl2 → 129.08 / (3 × 70.906) = 0.607
    expect(chlorineDose(TEN_K, 10, CHLORINE_PRODUCTS.trichlor90).adds.cyaPpm).toBeCloseTo(6.07, 2);
  });

  it("is linear in pool size and in the increase", () => {
    const base = chlorineDose(TEN_K, 2, CHLORINE_PRODUCTS.liquid12_5).volume!.milliliters;
    expect(chlorineDose(2 * TEN_K, 2, CHLORINE_PRODUCTS.liquid12_5).volume!.milliliters).toBeCloseTo(2 * base, 8);
    expect(chlorineDose(TEN_K, 4, CHLORINE_PRODUCTS.liquid12_5).volume!.milliliters).toBeCloseTo(2 * base, 8);
  });

  it("a zero increase needs nothing", () => {
    expect(chlorineDose(TEN_K, 0, CHLORINE_PRODUCTS.liquid12_5).volume!.milliliters).toBe(0);
  });
});

describe("bakingSodaForAlkalinity", () => {
  it("about 1.4 lb raises 10,000 gal by 10 ppm", () => {
    // 378.5 g as CaCO3 ÷ 50.04 × 84.01 = 635.5 g = 1.401 lb
    within(bakingSodaForAlkalinity(TEN_K, 10).pounds, 1.401, 0.001);
  });
});

describe("calciumChlorideForHardness", () => {
  it("anhydrous: about 0.93 lb raises 10,000 gal by 10 ppm", () => {
    // 378.5 g as CaCO3 ÷ 100.09 × 110.98 = 419.7 g = 0.925 lb
    within(calciumChlorideForHardness(TEN_K, 10).pounds, 0.925, 0.001);
  });

  it("dihydrate flake: about 1.23 lb raises 10,000 gal by 10 ppm", () => {
    within(calciumChlorideForHardness(TEN_K, 10, "dihydrate").pounds, 1.227, 0.001);
  });

  it("a 94% product needs proportionally more", () => {
    const pure = calciumChlorideForHardness(TEN_K, 10).grams;
    expect(calciumChlorideForHardness(TEN_K, 10, "anhydrous", 94).grams).toBeCloseTo(pure / 0.94, 8);
  });
});

describe("stabilizerForCya", () => {
  it("about 13.4 oz raises 10,000 gal by 10 ppm", () => {
    // 378.5 g = 13.35 oz
    within(stabilizerForCya(TEN_K, 10).ounces, 13.35, 0.001);
  });
});

describe("rejects inputs that would produce a confident wrong dose", () => {
  it.each([
    ["zero gallons", () => chlorineDose(0, 1, CHLORINE_PRODUCTS.liquid12_5)],
    ["negative increase", () => bakingSodaForAlkalinity(TEN_K, -10)],
    ["NaN increase", () => stabilizerForCya(TEN_K, Number.NaN)],
    ["Infinity gallons", () => calciumChlorideForHardness(Number.POSITIVE_INFINITY, 10)],
    ["0% purity", () => stabilizerForCya(TEN_K, 10, 0)],
    ["a 40% liquid chlorine", () => chlorineDose(TEN_K, 1, { kind: "liquid", name: "typo", tradePercent: 40 })],
  ])("%s", (_label, call) => {
    expect(call).toThrow(RangeError);
  });
});
