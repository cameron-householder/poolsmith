import { GALLONS_PER_CUBIC_FOOT } from "./units.js";
import { assertInRange } from "./validate.js";

/*
 * Replacing water is the only way to bring stabilizer, calcium, salt or TDS down: nothing a
 * homeowner can add removes them. Draining a fraction f and refilling with fill water that
 * already carries some of the same thing gives
 *
 *   after = current · (1 − f) + fill · f   →   f = (current − target) / (current − fill)
 *
 * which only works while the target is above the fill water's own level.
 */

export interface DrainRequest {
  poolGallons: number;
  /** Current reading, ppm (stabilizer, calcium, salt or TDS). */
  current: number;
  /** The reading to bring it down to, ppm. */
  target: number;
  /** The same reading in the fill water (hose or tap). Defaults to 0. */
  fillWater?: number;
  /** Surface area, square feet. When given, the result also says how far to lower the water. */
  surfaceAreaSqFt?: number;
}

export interface DrainResult {
  /** Fraction of the pool to drain and refill, 0–1. */
  fraction: number;
  gallons: number;
  /** How far the water level drops, in inches. Set when the surface area is known. */
  inches?: number;
}

/** How much water to drain and refill to bring one reading down to `target`. */
export function partialDrain(request: DrainRequest): DrainResult {
  const { poolGallons, current, target, fillWater = 0, surfaceAreaSqFt } = request;
  assertInRange("poolGallons", poolGallons, { min: 0, max: 1_000_000, exclusiveMin: true });
  assertInRange("current", current, { min: 0, max: 50_000 });
  assertInRange("target", target, { min: 0, max: 50_000 });
  assertInRange("fillWater", fillWater, { min: 0, max: 50_000 });
  if (surfaceAreaSqFt !== undefined) {
    assertInRange("surfaceAreaSqFt", surfaceAreaSqFt, { min: 0, max: 100_000, exclusiveMin: true });
  }

  const fraction = target >= current ? 0 : drainFraction(current, target, fillWater);
  const gallons = fraction * poolGallons;
  const result: DrainResult = { fraction, gallons };
  if (surfaceAreaSqFt !== undefined) {
    // The level drops through the top of the pool, where the walls are vertical.
    result.inches = (gallons / GALLONS_PER_CUBIC_FOOT / surfaceAreaSqFt) * 12;
  }
  return result;
}

function drainFraction(current: number, target: number, fillWater: number): number {
  if (target <= fillWater) {
    throw new RangeError(
      `The fill water is already at ${fillWater} ppm, so draining and refilling cannot bring the pool below that ` +
        `(target ${target}).`,
    );
  }
  return (current - target) / (current - fillWater);
}

/** A reading after draining `fraction` of the pool and refilling with fill water. */
export function afterDrain(current: number, fraction: number, fillWater = 0): number {
  assertInRange("current", current, { min: 0, max: 50_000 });
  assertInRange("fraction", fraction, { min: 0, max: 1 });
  assertInRange("fillWater", fillWater, { min: 0, max: 50_000 });
  return current * (1 - fraction) + fillWater * fraction;
}
