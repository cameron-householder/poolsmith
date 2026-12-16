import { MOLAR_MASS, fahrenheitToCelsius } from "./units.js";
import { assertInRange } from "./validate.js";

export interface SaturationInput {
  pH: number;
  temperatureF: number;
  /** Calcium hardness, ppm as CaCO3. */
  calciumHardness: number;
  /** Total alkalinity, ppm as CaCO3, as a test kit reports it. */
  totalAlkalinity: number;
  /** Cyanuric acid (stabilizer), ppm. Defaults to 0. */
  cyanuricAcid?: number;
  /** Total dissolved solids, ppm. Defaults to 1,000; a salt pool is often 3,000 or more. */
  totalDissolvedSolids?: number;
}

export type BalanceStatus = "corrosive" | "balanced" | "scaling";

export interface SaturationResult {
  /** Langelier Saturation Index: below 0 the water dissolves plaster and metal, above 0 it deposits scale. */
  lsi: number;
  /** The pH at which this water would be exactly saturated with calcium carbonate. */
  pHs: number;
  /** Alkalinity that buffers against scale: total alkalinity minus the part cyanurate contributes. */
  carbonateAlkalinity: number;
  status: BalanceStatus;
}

/** First dissociation constant of cyanuric acid at 25 °C. */
export const CYANURIC_ACID_PKA = 6.88;

/** The band treated as balanced. Pool trade guidance commonly uses ±0.3. */
export const BALANCED_LSI_RANGE = 0.3;

/**
 * Alkalinity, ppm as CaCO3, contributed by cyanurate at this pH.
 * Each ionized cyanuric acid accepts one H+, so it counts as one equivalent of alkalinity.
 * At pH 7.5 this works out to about a third of the CYA reading, the rule of thumb test kits use.
 */
export function cyanurateAlkalinity(cyanuricAcid: number, pH: number): number {
  const ionizedFraction = 1 / (1 + 10 ** (CYANURIC_ACID_PKA - pH));
  return cyanuricAcid * (MOLAR_MASS.CaCO3Equivalent / MOLAR_MASS.CyanuricAcid) * ionizedFraction;
}

/**
 * Langelier Saturation Index, using the standard form
 *   pHs = (9.3 + A + B) − (C + D)
 *   A = (log10 TDS − 1) / 10
 *   B = −13.12 × log10(T in kelvin) + 34.55
 *   C = log10(calcium hardness as CaCO3) − 0.4
 *   D = log10(carbonate alkalinity as CaCO3)
 *   LSI = pH − pHs
 */
export function saturationIndex(test: SaturationInput): SaturationResult {
  const { pH, temperatureF, calciumHardness, totalAlkalinity, cyanuricAcid = 0, totalDissolvedSolids = 1000 } = test;

  assertInRange("pH", pH, { min: 6, max: 9 });
  assertInRange("temperatureF", temperatureF, { min: 32, max: 110 });
  assertInRange("calciumHardness", calciumHardness, { min: 0, max: 2000, exclusiveMin: true });
  assertInRange("totalAlkalinity", totalAlkalinity, { min: 0, max: 500, exclusiveMin: true });
  assertInRange("cyanuricAcid", cyanuricAcid, { min: 0, max: 300 });
  assertInRange("totalDissolvedSolids", totalDissolvedSolids, { min: 0, max: 50_000, exclusiveMin: true });

  const carbonateAlkalinity = totalAlkalinity - cyanurateAlkalinity(cyanuricAcid, pH);
  if (carbonateAlkalinity <= 0) {
    throw new RangeError(
      `Carbonate alkalinity is ${carbonateAlkalinity.toFixed(1)} ppm: the stabilizer reading accounts for all of the ` +
        `total alkalinity, so one of the two readings is likely wrong.`,
    );
  }

  const kelvin = fahrenheitToCelsius(temperatureF) + 273.15;
  const a = (Math.log10(totalDissolvedSolids) - 1) / 10;
  const b = -13.12 * Math.log10(kelvin) + 34.55;
  const c = Math.log10(calciumHardness) - 0.4;
  const d = Math.log10(carbonateAlkalinity);
  const pHs = 9.3 + a + b - (c + d);
  const lsi = pH - pHs;

  return { lsi, pHs, carbonateAlkalinity, status: classify(lsi) };
}

function classify(lsi: number): BalanceStatus {
  if (lsi < -BALANCED_LSI_RANGE) return "corrosive";
  if (lsi > BALANCED_LSI_RANGE) return "scaling";
  return "balanced";
}
