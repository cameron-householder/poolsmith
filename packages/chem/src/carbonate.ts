import { cyanurateAlkalinity } from "./lsi.js";
import { MOLAR_MASS } from "./units.js";
import { assertInRange } from "./validate.js";

/*
 * The carbonate system behind every pH change: acid lowers pH, soda ash raises it, and how far
 * a given dose moves the pH depends on how strongly the water resists the change. In a pool
 * that resistance is mostly carbonate alkalinity, plus cyanurate from stabilizer.
 *
 * The model: dissolved inorganic carbon (DIC) only changes by what the product itself adds
 * (CO2 leaves the water over hours, not minutes). The starting pH and carbonate alkalinity
 * fix the DIC; at any other pH the same water shows a predictable total alkalinity, and the
 * difference is what the dose has to supply or remove.
 *
 * Constants are the carbonic acid dissociation constants at 25 °C, corrected for ionic
 * strength with the Davies equation (ionic strength estimated from TDS). pH is treated as
 * hydrogen-ion activity, as a meter or test kit reports it.
 *
 * Not modeled: borates, which add buffering, so doses come out low in a pool that has them.
 */

/** Carbonic acid, 25 °C, thermodynamic. */
export const CARBONIC_PK1 = 6.35;
export const CARBONIC_PK2 = 10.33;
export const WATER_PKW = 14.0;

/** mg of CaCO3 per milliequivalent: converts alkalinity in ppm as CaCO3 to equivalents. */
export const MG_CACO3_PER_MEQ = MOLAR_MASS.CaCO3Equivalent;

/** The readings a pH change works from. */
export interface PhChangeRequest {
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

export interface Constants {
  /** Conditional constants for activity-based pH. */
  k1: number;
  k2: number;
  /** Activity coefficient of a singly charged ion. */
  gamma1: number;
}

export function constantsFor(totalDissolvedSolids: number): Constants {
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
export function carbonateAlkalinityPerMoleDic(pH: number, { k1, k2 }: Constants): number {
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

/** Alkalinity, equivalents per liter, that is not carbonate: cyanurate plus water's own. */
export function nonCarbonateAlkalinityEq(pH: number, cyanuricAcid: number, constants: Constants): number {
  return cyanurateAlkalinity(cyanuricAcid, pH) / MG_CACO3_PER_MEQ / 1000 + waterAlkalinity(pH, constants);
}

/** The water a pH change starts from, validated and converted to equivalents. */
export interface StartingWater {
  constants: Constants;
  cyanuricAcid: number;
  /** Total alkalinity before the dose, equivalents per liter. */
  totalEq: number;
  /** Dissolved inorganic carbon, moles per liter. */
  dic: number;
}

/** The readings that describe water for a pH calculation. */
export interface CarbonateWater {
  pH: number;
  /** ppm as CaCO3, as a test kit reports it (stabilizer's share included). */
  totalAlkalinity: number;
  /** ppm. Defaults to 0. */
  cyanuricAcid?: number;
  /** ppm. Defaults to 1,000. */
  totalDissolvedSolids?: number;
}

function describeWater(water: CarbonateWater): StartingWater {
  const { pH, totalAlkalinity, cyanuricAcid = 0, totalDissolvedSolids = 1000 } = water;
  assertInRange("pH", pH, { min: 6.8, max: 8.6 });
  assertInRange("totalAlkalinity", totalAlkalinity, { min: 0, max: 500, exclusiveMin: true });
  assertInRange("cyanuricAcid", cyanuricAcid, { min: 0, max: 300 });
  assertInRange("totalDissolvedSolids", totalDissolvedSolids, { min: 0, max: 50_000, exclusiveMin: true });

  const constants = constantsFor(totalDissolvedSolids);
  const totalEq = totalAlkalinity / MG_CACO3_PER_MEQ / 1000;
  const carbonateEq = totalEq - nonCarbonateAlkalinityEq(pH, cyanuricAcid, constants);
  if (carbonateEq <= 0) {
    throw new RangeError(
      "Carbonate alkalinity works out to zero or less: the stabilizer reading accounts for all of the total " +
        "alkalinity, so one of the two readings is likely wrong.",
    );
  }
  return { constants, cyanuricAcid, totalEq, dic: carbonateEq / carbonateAlkalinityPerMoleDic(pH, constants) };
}

/**
 * The pH after a product changes alkalinity by `alkalinityPpm` (negative for acid) and adds
 * `carbonPerEquivalent` moles of carbon for each equivalent of alkalinity it adds:
 * 1 for baking soda, 0.5 for soda ash, 0 for acid or a strong base.
 *
 * Alkalinity at a fixed carbon content only rises with pH, so the answer is found by
 * bisection between pH 4 and 11.
 */
export function phAfterChange(water: CarbonateWater, alkalinityPpm: number, carbonPerEquivalent: number): number {
  assertInRange("alkalinityPpm", alkalinityPpm, { min: -400, max: 400 });
  assertInRange("carbonPerEquivalent", carbonPerEquivalent, { min: 0, max: 1 });
  const { constants, cyanuricAcid, totalEq, dic } = describeWater(water);
  const addedEq = alkalinityPpm / MG_CACO3_PER_MEQ / 1000;
  const totalAfter = totalEq + addedEq;
  const dicAfter = dic + Math.max(0, addedEq) * carbonPerEquivalent;
  if (totalAfter <= 0) {
    throw new RangeError(`Lowering alkalinity by ${-alkalinityPpm} ppm would take it to zero or below`);
  }

  const excess = (pH: number) =>
    dicAfter * carbonateAlkalinityPerMoleDic(pH, constants) + nonCarbonateAlkalinityEq(pH, cyanuricAcid, constants) - totalAfter;
  let low = 4;
  let high = 11;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (excess(mid) > 0) high = mid;
    else low = mid;
  }
  return (low + high) / 2;
}

/**
 * Validates a pH change request and works out the starting water's DIC.
 * `direction` is the way the product moves pH, so a target on the wrong side is rejected.
 */
export function startingWater(request: PhChangeRequest, direction: "lower" | "raise"): StartingWater {
  const { poolGallons, pH, targetPh } = request;

  assertInRange("poolGallons", poolGallons, { min: 0, max: 1_000_000, exclusiveMin: true });
  assertInRange("pH", pH, { min: 6.8, max: 8.6 });
  assertInRange("targetPh", targetPh, { min: 6.8, max: 8.6 });
  if (direction === "lower" && targetPh > pH) {
    throw new RangeError(`targetPh ${targetPh} is above the current pH ${pH}: acid only lowers pH`);
  }
  if (direction === "raise" && targetPh < pH) {
    throw new RangeError(`targetPh ${targetPh} is below the current pH ${pH}: this product only raises pH`);
  }
  return describeWater(request);
}

/** Equivalents per liter → ppm as CaCO3. */
export function eqToPpmCaCO3(eqPerLiter: number): number {
  return eqPerLiter * MG_CACO3_PER_MEQ * 1000;
}
