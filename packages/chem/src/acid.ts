import { cyanurateAlkalinity } from "./lsi.js";
import { LITERS_PER_GALLON, MOLAR_MASS, massFromGrams, volumeFromMilliliters, type Mass, type Volume } from "./units.js";
import { assertInRange } from "./validate.js";

/*
 * How much acid lowers pH depends on how strongly the water resists the change, and in a pool
 * that resistance is mostly carbonate alkalinity, plus cyanurate from stabilizer.
 *
 * The model: dissolved inorganic carbon (DIC) stays put while acid is added (CO2 leaves the
 * water over hours, not minutes), so
 *   1. from the starting pH and carbonate alkalinity, work out the DIC;
 *   2. at the target pH, work out the total alkalinity that same DIC and the same stabilizer
 *      would show;
 *   3. the acid needed is the difference, in equivalents (each mole of HCl or NaHSO4
 *      neutralizes one equivalent of alkalinity).
 *
 * Constants are the carbonic acid dissociation constants at 25 °C, corrected for ionic
 * strength with the Davies equation (ionic strength estimated from TDS). pH is treated as
 * hydrogen-ion activity, as a meter or test kit reports it.
 *
 * Not modeled: borates, which add buffering and make this under-estimate the acid needed.
 */

/** Carbonic acid, 25 °C, thermodynamic. */
export const CARBONIC_PK1 = 6.35;
export const CARBONIC_PK2 = 10.33;
export const WATER_PKW = 14.0;

/** mg of CaCO3 per milliequivalent: converts alkalinity in ppm as CaCO3 to equivalents. */
const MG_CACO3_PER_MEQ = MOLAR_MASS.CaCO3Equivalent;
const MOLAR_MASS_HCL = 36.461;
const MOLAR_MASS_NAHSO4 = 120.06;

export type AcidProduct =
  | {
      kind: "liquid";
      name: string;
      /** Hydrochloric acid, percent by weight, as printed on the jug. */
      weightPercent: number;
      /** Density in g/mL at the stated strength. */
      densityGPerMl: number;
    }
  | {
      kind: "dry";
      name: string;
      /** Sodium bisulfate, percent by weight, as printed on the bag. */
      purityPercent: number;
    };

export const ACID_PRODUCTS = {
  /** "20° Baumé" pool muriatic acid. Density interpolated from published HCl density tables. */
  muriatic31_45: { kind: "liquid", name: "Muriatic acid 31.45%", weightPercent: 31.45, densityGPerMl: 1.156 },
  /** The lower-fume "safer" muriatic acid sold in pool stores. */
  muriatic14_5: { kind: "liquid", name: "Muriatic acid 14.5%", weightPercent: 14.5, densityGPerMl: 1.07 },
  dryAcid: { kind: "dry", name: "Dry acid (sodium bisulfate) 93.2%", purityPercent: 93.2 },
} as const satisfies Record<string, AcidProduct>;

/** Equivalents of acid per liter of a liquid product. */
export function acidNormality(product: Extract<AcidProduct, { kind: "liquid" }>): number {
  assertInRange("weightPercent", product.weightPercent, { min: 0, max: 40, exclusiveMin: true });
  assertInRange("densityGPerMl", product.densityGPerMl, { min: 1, max: 1.25 });
  return ((product.weightPercent / 100) * product.densityGPerMl * 1000) / MOLAR_MASS_HCL;
}

export interface AcidDose {
  product: AcidProduct;
  /** Set for liquid products. */
  volume?: Volume;
  /** Set for dry products. */
  mass?: Mass;
  /** Total alkalinity right after the acid mixes in, ppm as CaCO3. */
  totalAlkalinityAfter: number;
  /** How much the dose lowers total alkalinity, ppm as CaCO3. */
  totalAlkalinityDrop: number;
}

export interface AcidRequest {
  poolGallons: number;
  pH: number;
  targetPh: number;
  /** ppm as CaCO3, as a test kit reports it (stabilizer's share included). */
  totalAlkalinity: number;
  /** ppm. Defaults to 0. */
  cyanuricAcid?: number;
  /** ppm. Defaults to 1,000. */
  totalDissolvedSolids?: number;
}

interface Constants {
  /** Conditional constants for activity-based pH. */
  k1: number;
  k2: number;
  /** Activity coefficient of a singly charged ion. */
  gamma1: number;
}

function constantsFor(totalDissolvedSolids: number): Constants {
  const ionicStrength = 2.5e-5 * totalDissolvedSolids;
  const root = Math.sqrt(ionicStrength);
  const logGamma1 = -0.51 * (root / (1 + root) - 0.3 * ionicStrength);
  const logGamma2 = 4 * logGamma1;
  return {
    k1: 10 ** -(CARBONIC_PK1 + logGamma1),
    k2: 10 ** -(CARBONIC_PK2 - logGamma1 + logGamma2),
    gamma1: 10 ** logGamma1,
  };
}

/** Equivalents of carbonate alkalinity per mole of DIC at this pH. */
function carbonateAlkalinityPerMoleDic(pH: number, { k1, k2 }: Constants): number {
  const h = 10 ** -pH;
  const denominator = h * h + k1 * h + k1 * k2;
  return (k1 * h + 2 * k1 * k2) / denominator;
}

/** [OH-] − [H+], in equivalents per liter: water's own small share of alkalinity. */
function waterAlkalinity(pH: number, { gamma1 }: Constants): number {
  const hActivity = 10 ** -pH;
  const hydroxide = 10 ** -WATER_PKW / (hActivity * gamma1);
  const hydrogen = hActivity / gamma1;
  return hydroxide - hydrogen;
}

/** Total alkalinity, equivalents per liter, of water with this DIC and stabilizer at this pH. */
function totalAlkalinityEq(pH: number, dic: number, cyanuricAcid: number, constants: Constants): number {
  return (
    dic * carbonateAlkalinityPerMoleDic(pH, constants) +
    cyanurateAlkalinity(cyanuricAcid, pH) / MG_CACO3_PER_MEQ / 1000 +
    waterAlkalinity(pH, constants)
  );
}

/** Acid to bring pH down to `targetPh`. */
export function acidToLowerPh(request: AcidRequest, product: AcidProduct): AcidDose {
  const { poolGallons, pH, targetPh, totalAlkalinity, cyanuricAcid = 0, totalDissolvedSolids = 1000 } = request;

  assertInRange("poolGallons", poolGallons, { min: 0, max: 1_000_000, exclusiveMin: true });
  assertInRange("pH", pH, { min: 6.8, max: 8.6 });
  assertInRange("targetPh", targetPh, { min: 6.8, max: 8.6 });
  if (targetPh > pH) {
    throw new RangeError(`targetPh ${targetPh} is above the current pH ${pH}: acid only lowers pH`);
  }
  assertInRange("totalAlkalinity", totalAlkalinity, { min: 0, max: 500, exclusiveMin: true });
  assertInRange("cyanuricAcid", cyanuricAcid, { min: 0, max: 300 });
  assertInRange("totalDissolvedSolids", totalDissolvedSolids, { min: 0, max: 50_000, exclusiveMin: true });

  const constants = constantsFor(totalDissolvedSolids);
  const totalBefore = totalAlkalinity / MG_CACO3_PER_MEQ / 1000;
  const carbonateBefore =
    totalBefore - cyanurateAlkalinity(cyanuricAcid, pH) / MG_CACO3_PER_MEQ / 1000 - waterAlkalinity(pH, constants);
  if (carbonateBefore <= 0) {
    throw new RangeError(
      "Carbonate alkalinity works out to zero or less: the stabilizer reading accounts for all of the total " +
        "alkalinity, so one of the two readings is likely wrong.",
    );
  }

  const dic = carbonateBefore / carbonateAlkalinityPerMoleDic(pH, constants);
  const totalAfter = totalAlkalinityEq(targetPh, dic, cyanuricAcid, constants);
  const acidEqPerLiter = Math.max(0, totalBefore - totalAfter);
  const acidEq = acidEqPerLiter * poolGallons * LITERS_PER_GALLON;

  const totalAlkalinityAfter = totalAfter * MG_CACO3_PER_MEQ * 1000;
  const totalAlkalinityDrop = totalAlkalinity - totalAlkalinityAfter;

  return { product, ...productAmount(acidEq, product), totalAlkalinityAfter, totalAlkalinityDrop };
}

/**
 * Acid to lower total alkalinity by `ppmDrop`, the first half of the "lower alkalinity" method
 * (add acid, then aerate to bring pH back up without raising alkalinity).
 */
export function acidToLowerAlkalinity(poolGallons: number, ppmDrop: number, product: AcidProduct): Volume | Mass {
  assertInRange("poolGallons", poolGallons, { min: 0, max: 1_000_000, exclusiveMin: true });
  assertInRange("ppmDrop", ppmDrop, { min: 0, max: 400 });
  const acidEq = (ppmDrop / MG_CACO3_PER_MEQ / 1000) * poolGallons * LITERS_PER_GALLON;
  const amount = productAmount(acidEq, product);
  return (amount.volume ?? amount.mass)!;
}

function productAmount(acidEq: number, product: AcidProduct): { volume?: Volume; mass?: Mass } {
  if (product.kind === "liquid") {
    return { volume: volumeFromMilliliters((acidEq / acidNormality(product)) * 1000) };
  }
  assertInRange("purityPercent", product.purityPercent, { min: 0, max: 100, exclusiveMin: true });
  return { mass: massFromGrams((acidEq * MOLAR_MASS_NAHSO4) / (product.purityPercent / 100)) };
}
