import {
  carbonateAlkalinityPerMoleDic,
  phAfterChange,
  type CarbonateWater,
  eqToPpmCaCO3,
  nonCarbonateAlkalinityEq,
  startingWater,
  type PhChangeRequest,
} from "./carbonate.js";
import { LITERS_PER_GALLON, MOLAR_MASS, massFromGrams, type Mass } from "./units.js";
import { assertInRange } from "./validate.js";

/*
 * Soda ash (sodium carbonate) to raise pH. Unlike acid, it also adds carbon: each mole puts
 * one mole of carbonate into the water and two equivalents of alkalinity. So for x mol/L,
 *
 *   (DIC + x) · f(target) + other(target) = total alkalinity before + 2x
 *
 * where f is carbonate alkalinity per mole of carbon and "other" is cyanurate and water's
 * own share (see carbonate.ts). Solving for x:
 *
 *   x = (DIC · f(target) + other(target) − total before) / (2 − f(target))
 *
 * f stays below 2 at any pool pH, so x is always finite.
 *
 * This is the pH right after it mixes in. Over the next day the pool loses some CO2 to the
 * air, which pushes pH a little higher still, so the planner aims a step low rather than
 * chasing the exact target.
 */

export interface SodaAshDose {
  mass: Mass;
  /** Total alkalinity right after the soda ash mixes in, ppm as CaCO3. */
  totalAlkalinityAfter: number;
  /** How much the dose raises total alkalinity, ppm as CaCO3. */
  totalAlkalinityRise: number;
}

/** Soda ash (sodium carbonate) to bring pH up to `targetPh`. `purityPercent` from the label. */
export function sodaAshToRaisePh(request: PhChangeRequest, purityPercent = 100): SodaAshDose {
  assertInRange("purityPercent", purityPercent, { min: 0, max: 100, exclusiveMin: true });
  const { constants, cyanuricAcid, totalEq, dic } = startingWater(request, "raise");
  const { targetPh, totalAlkalinity, poolGallons } = request;

  const perMole = carbonateAlkalinityPerMoleDic(targetPh, constants);
  const other = nonCarbonateAlkalinityEq(targetPh, cyanuricAcid, constants);
  const molesPerLiter = Math.max(0, (dic * perMole + other - totalEq) / (2 - perMole));

  const grams = molesPerLiter * poolGallons * LITERS_PER_GALLON * MOLAR_MASS.Na2CO3;
  const totalAlkalinityAfter = eqToPpmCaCO3(totalEq + 2 * molesPerLiter);
  return {
    mass: massFromGrams(grams / (purityPercent / 100)),
    totalAlkalinityAfter,
    totalAlkalinityRise: totalAlkalinityAfter - totalAlkalinity,
  };
}

/**
 * The pH after baking soda raises alkalinity by `ppmIncrease`. Baking soda adds one carbon per
 * equivalent of alkalinity, which is why it raises alkalinity a lot and pH only a little.
 */
export function phAfterBakingSoda(water: CarbonateWater, ppmIncrease: number): number {
  assertInRange("ppmIncrease", ppmIncrease, { min: 0, max: 400 });
  return phAfterChange(water, ppmIncrease, 1);
}
