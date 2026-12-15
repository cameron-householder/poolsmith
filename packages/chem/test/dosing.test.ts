import { describe, expect, it } from "vitest";
import {
  BLEACH_WARNING,
  CHLORINE_PRODUCTS,
  bleachSpecificGravity,
  householdBleach,
  liquidChlorine,
  saltForSalinity,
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

describe("liquidChlorine at any strength", () => {
  it("uses the jug's trade percent as is: 11% needs 12.5/11 of the 12.5% volume", () => {
    const strong = chlorineDose(TEN_K, 3, CHLORINE_PRODUCTS.liquid12_5).volume!.milliliters;
    const custom = chlorineDose(TEN_K, 3, liquidChlorine(11)).volume!.milliliters;
    expect(custom / strong).toBeCloseTo(12.5 / 11, 10);
  });

  it("rejects a strength no liquid chlorine has", () => {
    expect(() => liquidChlorine(0)).toThrow(RangeError);
    expect(() => liquidChlorine(35)).toThrow(RangeError);
  });
});

describe("householdBleach", () => {
  it("reproduces the published reference point: 10.79% NaOCl at 1.168 is 12 trade percent", () => {
    // 10.79 × (70.906 ÷ 74.442) × 1.168 = 12.004
    expect(bleachSpecificGravity(10.79)).toBeCloseTo(1.168, 10);
    const bleach = householdBleach(10.79);
    expect(bleach.kind === "liquid" && bleach.tradePercent).toBeCloseTo(12.004, 3);
  });

  it("6% bleach is about half as strong as 12.5% pool chlorine", () => {
    // 6 × 0.95250 × 1.0934 = 6.249 trade percent → 12.5 ÷ 6.249 = 2.000
    const pool = chlorineDose(TEN_K, 1, CHLORINE_PRODUCTS.liquid12_5).volume!.milliliters;
    const bleach = chlorineDose(TEN_K, 1, householdBleach(6)).volume!.milliliters;
    expect(bleach / pool).toBeCloseTo(2.0, 2);
  });

  it("8.25% bleach takes about 1.4 times the volume of 12.5% pool chlorine", () => {
    // 8.25 × 0.95250 × 1.1285 = 8.868 trade percent → 12.5 ÷ 8.868 = 1.410
    const pool = chlorineDose(TEN_K, 1, CHLORINE_PRODUCTS.liquid12_5).volume!.milliliters;
    const bleach = chlorineDose(TEN_K, 1, householdBleach(8.25)).volume!.milliliters;
    expect(bleach / pool).toBeCloseTo(1.41, 2);
  });

  it("uses the specific gravity from the label when given", () => {
    const estimated = householdBleach(6);
    const fromLabel = householdBleach(6, 1.1);
    expect(fromLabel.kind === "liquid" && fromLabel.tradePercent).toBeCloseTo(6 * (70.906 / 74.442) * 1.1, 10);
    expect(estimated).not.toEqual(fromLabel);
  });

  it("carries the plain-bleach warning", () => {
    const bleach = householdBleach(6);
    expect(bleach.kind === "liquid" && bleach.warning).toBe(BLEACH_WARNING);
    expect(BLEACH_WARNING).toMatch(/unscented/);
  });

  it("rejects strengths household bleach doesn't come in", () => {
    expect(() => householdBleach(0)).toThrow(RangeError);
    expect(() => householdBleach(20)).toThrow(RangeError);
    expect(() => householdBleach(6, 0.9)).toThrow(RangeError);
  });
});

describe("saltForSalinity", () => {
  it("about 8.3 lb per 100 ppm in 10,000 gal, and 267 lb to reach 3,200 from fresh water", () => {
    // 100 mg/L × 37,854 L = 3,785 g = 8.345 lb
    expect(saltForSalinity(TEN_K, 100).mass.pounds).toBeCloseTo(8.345, 3);
    expect(saltForSalinity(TEN_K, 3_200).mass.pounds).toBeCloseTo(267.05, 2);
  });

  it("adds the same ppm to dissolved solids", () => {
    expect(saltForSalinity(TEN_K, 400).adds.totalDissolvedSolidsPpm).toBe(400);
  });

  it("scales for purity and rejects impossible input", () => {
    expect(saltForSalinity(TEN_K, 100, 99).mass.grams).toBeCloseTo(saltForSalinity(TEN_K, 100).mass.grams / 0.99, 8);
    expect(() => saltForSalinity(0, 100)).toThrow(RangeError);
    expect(() => saltForSalinity(TEN_K, -5)).toThrow(RangeError);
  });
});
