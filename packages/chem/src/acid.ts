import {
  MG_CACO3_PER_MEQ,
  carbonateAlkalinityPerMoleDic,
  eqToPpmCaCO3,
  nonCarbonateAlkalinityEq,
  startingWater,
  type PhChangeRequest,
} from "./carbonate.js";
import { LITERS_PER_GALLON, massFromGrams, volumeFromMilliliters, type Mass, type Volume } from "./units.js";
import { assertInRange } from "./validate.js";

/*
 * Acid to lower pH or alkalinity. The pH model is in carbonate.ts: the starting readings fix
 * the dissolved carbon, and the acid needed is the alkalinity that same water loses on the
 * way down to the target pH. Each mole of HCl or NaHSO4 neutralizes one equivalent.
 */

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

/** An amount of an acid product: `volume` for a liquid, `mass` for a dry one. */
export interface AcidAmount {
  product: AcidProduct;
  /** Set for liquid products. */
  volume?: Volume;
  /** Set for dry products. */
  mass?: Mass;
}

export interface AcidDose extends AcidAmount {
  /** Total alkalinity right after the acid mixes in, ppm as CaCO3. */
  totalAlkalinityAfter: number;
  /** How much the dose lowers total alkalinity, ppm as CaCO3. */
  totalAlkalinityDrop: number;
}


/** Acid to bring pH down to `targetPh`. */
export function acidToLowerPh(request: PhChangeRequest, product: AcidProduct): AcidDose {
  const { constants, cyanuricAcid, totalEq, dic } = startingWater(request, "lower");
  const { targetPh, totalAlkalinity, poolGallons } = request;

  const totalAfter =
    dic * carbonateAlkalinityPerMoleDic(targetPh, constants) +
    nonCarbonateAlkalinityEq(targetPh, cyanuricAcid, constants);
  const acidEq = Math.max(0, totalEq - totalAfter) * poolGallons * LITERS_PER_GALLON;

  const totalAlkalinityAfter = eqToPpmCaCO3(totalAfter);
  return {
    product,
    ...productAmount(acidEq, product),
    totalAlkalinityAfter,
    totalAlkalinityDrop: totalAlkalinity - totalAlkalinityAfter,
  };
}

/**
 * Acid to lower total alkalinity by `ppmDrop`, the first half of the "lower alkalinity" method
 * (add acid, then aerate to bring pH back up without raising alkalinity).
 */
export function acidToLowerAlkalinity(poolGallons: number, ppmDrop: number, product: AcidProduct): AcidAmount {
  assertInRange("poolGallons", poolGallons, { min: 0, max: 1_000_000, exclusiveMin: true });
  assertInRange("ppmDrop", ppmDrop, { min: 0, max: 400 });
  const acidEq = (ppmDrop / MG_CACO3_PER_MEQ / 1000) * poolGallons * LITERS_PER_GALLON;
  return { product, ...productAmount(acidEq, product) };
}

function productAmount(acidEq: number, product: AcidProduct): { volume?: Volume; mass?: Mass } {
  if (product.kind === "liquid") {
    return { volume: volumeFromMilliliters((acidEq / acidNormality(product)) * 1000) };
  }
  assertInRange("purityPercent", product.purityPercent, { min: 0, max: 100, exclusiveMin: true });
  return { mass: massFromGrams((acidEq * MOLAR_MASS_NAHSO4) / (product.purityPercent / 100)) };
}
