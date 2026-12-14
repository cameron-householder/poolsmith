import {
  LITERS_PER_GALLON,
  MOLAR_MASS,
  massFromGrams,
  volumeFromMilliliters,
  type Mass,
  type Volume,
} from "./units.js";
import { assertInRange } from "./validate.js";

/*
 * All doses are stoichiometric: ppm is mg/L, so the grams of active ingredient needed are
 * ppm × liters / 1000, scaled by molar masses where the reading is expressed "as CaCO3".
 * Each formula is checked in the tests against figures published by the pool trade.
 */

const MAX_POOL_GALLONS = 1_000_000;
const MAX_PPM_INCREASE = 1_000;

function activeGrams(poolGallons: number, ppmIncrease: number): number {
  assertInRange("poolGallons", poolGallons, { min: 0, max: MAX_POOL_GALLONS, exclusiveMin: true });
  assertInRange("ppmIncrease", ppmIncrease, { min: 0, max: MAX_PPM_INCREASE });
  return (ppmIncrease * poolGallons * LITERS_PER_GALLON) / 1000;
}

// ── Chlorine ────────────────────────────────────────────────────────────────

/**
 * What one ppm of free chlorine from this product also adds to the water.
 * Derived from each compound's formula; see the tests for the arithmetic.
 */
export interface ChlorineSideEffects {
  /** ppm of cyanuric acid (stabilizer) added per 1 ppm FC. */
  cyaPerPpmFc: number;
  /** ppm of calcium hardness (as CaCO3) added per 1 ppm FC. */
  calciumHardnessPerPpmFc: number;
}

export type ChlorineProduct =
  | {
      kind: "liquid";
      name: string;
      /** "Trade percent": grams of available chlorine per 100 mL, as printed on liquid chlorine jugs. */
      tradePercent: number;
    }
  | {
      kind: "dry";
      name: string;
      /** Available chlorine, percent by weight, as printed on the bucket. */
      availableChlorinePercent: number;
      sideEffects: ChlorineSideEffects;
    };

/*
 * Each chlorine atom a compound releases counts as one Cl2 of available chlorine.
 * Dichlor carries 2 per cyanuric acid, trichlor 3; cal-hypo, Ca(OCl)2, carries 2 per calcium.
 */
const CYA_PER_PPM_FC_DICHLOR = MOLAR_MASS.CyanuricAcid / (2 * MOLAR_MASS.Cl2);
const CYA_PER_PPM_FC_TRICHLOR = MOLAR_MASS.CyanuricAcid / (3 * MOLAR_MASS.Cl2);
const CH_PER_PPM_FC_CAL_HYPO = MOLAR_MASS.CaCO3 / (2 * MOLAR_MASS.Cl2);

export const CHLORINE_PRODUCTS = {
  liquid10: { kind: "liquid", name: "Liquid chlorine 10%", tradePercent: 10 },
  liquid12_5: { kind: "liquid", name: "Liquid chlorine 12.5%", tradePercent: 12.5 },
  calHypo65: {
    kind: "dry",
    name: "Cal-hypo shock 65%",
    availableChlorinePercent: 65,
    sideEffects: { cyaPerPpmFc: 0, calciumHardnessPerPpmFc: CH_PER_PPM_FC_CAL_HYPO },
  },
  calHypo73: {
    kind: "dry",
    name: "Cal-hypo shock 73%",
    availableChlorinePercent: 73,
    sideEffects: { cyaPerPpmFc: 0, calciumHardnessPerPpmFc: CH_PER_PPM_FC_CAL_HYPO },
  },
  dichlor56: {
    kind: "dry",
    name: "Dichlor 56%",
    availableChlorinePercent: 56,
    sideEffects: { cyaPerPpmFc: CYA_PER_PPM_FC_DICHLOR, calciumHardnessPerPpmFc: 0 },
  },
  trichlor90: {
    kind: "dry",
    name: "Trichlor 90%",
    availableChlorinePercent: 90,
    sideEffects: { cyaPerPpmFc: CYA_PER_PPM_FC_TRICHLOR, calciumHardnessPerPpmFc: 0 },
  },
} as const satisfies Record<string, ChlorineProduct>;

export interface ChlorineDose {
  product: ChlorineProduct;
  /** Set for liquid products. */
  volume?: Volume;
  /** Set for dry products. */
  mass?: Mass;
  /** What this dose also raises, in ppm. */
  adds: { cyaPpm: number; calciumHardnessPpm: number };
}

/** How much of a chlorine product raises free chlorine (FC) by `ppmIncrease`. */
export function chlorineDose(poolGallons: number, ppmIncrease: number, product: ChlorineProduct): ChlorineDose {
  const grams = activeGrams(poolGallons, ppmIncrease);

  if (product.kind === "liquid") {
    assertInRange("tradePercent", product.tradePercent, { min: 0, max: 20, exclusiveMin: true });
    const gramsPerLiter = product.tradePercent * 10;
    return {
      product,
      volume: volumeFromMilliliters((grams / gramsPerLiter) * 1000),
      adds: { cyaPpm: 0, calciumHardnessPpm: 0 },
    };
  }

  assertInRange("availableChlorinePercent", product.availableChlorinePercent, { min: 0, max: 100, exclusiveMin: true });
  const effects = product.sideEffects;
  return {
    product,
    mass: massFromGrams(grams / (product.availableChlorinePercent / 100)),
    adds: {
      cyaPpm: ppmIncrease * effects.cyaPerPpmFc,
      calciumHardnessPpm: ppmIncrease * effects.calciumHardnessPerPpmFc,
    },
  };
}

// ── Alkalinity, calcium, stabilizer ─────────────────────────────────────────

/** Baking soda (sodium bicarbonate) to raise total alkalinity, measured as CaCO3. */
export function bakingSodaForAlkalinity(poolGallons: number, ppmIncrease: number): Mass {
  const caCO3EquivalentGrams = activeGrams(poolGallons, ppmIncrease);
  // One mole of NaHCO3 supplies one equivalent of alkalinity.
  return massFromGrams((caCO3EquivalentGrams / MOLAR_MASS.CaCO3Equivalent) * MOLAR_MASS.NaHCO3);
}

export type CalciumChlorideForm = "anhydrous" | "dihydrate";

/**
 * Calcium chloride to raise calcium hardness, measured as CaCO3.
 * "anhydrous" is the usual "calcium increaser"; "dihydrate" is the flake sold as 77–80%.
 * `purityPercent` scales for a product that is not pure (check the label).
 */
export function calciumChlorideForHardness(
  poolGallons: number,
  ppmIncrease: number,
  form: CalciumChlorideForm = "anhydrous",
  purityPercent = 100,
): Mass {
  assertInRange("purityPercent", purityPercent, { min: 0, max: 100, exclusiveMin: true });
  const caCO3Grams = activeGrams(poolGallons, ppmIncrease);
  const molarMass = form === "anhydrous" ? MOLAR_MASS.CaCl2 : MOLAR_MASS.CaCl2Dihydrate;
  return massFromGrams(((caCO3Grams / MOLAR_MASS.CaCO3) * molarMass) / (purityPercent / 100));
}

/** Granular cyanuric acid (stabilizer / conditioner) to raise CYA. */
export function stabilizerForCya(poolGallons: number, ppmIncrease: number, purityPercent = 100): Mass {
  assertInRange("purityPercent", purityPercent, { min: 0, max: 100, exclusiveMin: true });
  return massFromGrams(activeGrams(poolGallons, ppmIncrease) / (purityPercent / 100));
}
