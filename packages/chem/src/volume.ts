import { GALLONS_PER_CUBIC_FOOT } from "./units.js";
import { assertInRange } from "./validate.js";

/** Pool outline, in feet. */
export type PoolShape =
  | { shape: "rectangle"; lengthFt: number; widthFt: number }
  | { shape: "round"; diameterFt: number }
  | { shape: "oval"; lengthFt: number; widthFt: number }
  | { shape: "kidney"; lengthFt: number; widestFt: number; narrowestFt: number };

/** Depth in feet: one constant depth, or a shallow end and a deep end. */
export type PoolDepth = { constantFt: number } | { shallowFt: number; deepFt: number };

/**
 * The kidney-shape factor used across the pool trade: area ≈ 0.45 × (A + B) × length,
 * where A and B are the widest and narrowest widths. It is an approximation, not geometry.
 */
export const KIDNEY_AREA_FACTOR = 0.45;

const MAX_DIMENSION_FT = 200;
const MAX_DEPTH_FT = 20;

/** Surface area in square feet. */
export function surfaceAreaSqFt(pool: PoolShape): number {
  switch (pool.shape) {
    case "rectangle":
      assertInRange("lengthFt", pool.lengthFt, { min: 0, max: MAX_DIMENSION_FT, exclusiveMin: true });
      assertInRange("widthFt", pool.widthFt, { min: 0, max: MAX_DIMENSION_FT, exclusiveMin: true });
      return pool.lengthFt * pool.widthFt;
    case "round":
      assertInRange("diameterFt", pool.diameterFt, { min: 0, max: MAX_DIMENSION_FT, exclusiveMin: true });
      return (Math.PI / 4) * pool.diameterFt ** 2;
    case "oval":
      // An ellipse with the given length and width as its axes.
      assertInRange("lengthFt", pool.lengthFt, { min: 0, max: MAX_DIMENSION_FT, exclusiveMin: true });
      assertInRange("widthFt", pool.widthFt, { min: 0, max: MAX_DIMENSION_FT, exclusiveMin: true });
      return (Math.PI / 4) * pool.lengthFt * pool.widthFt;
    case "kidney":
      assertInRange("lengthFt", pool.lengthFt, { min: 0, max: MAX_DIMENSION_FT, exclusiveMin: true });
      assertInRange("widestFt", pool.widestFt, { min: 0, max: MAX_DIMENSION_FT, exclusiveMin: true });
      assertInRange("narrowestFt", pool.narrowestFt, { min: 0, max: pool.widestFt, exclusiveMin: true });
      return KIDNEY_AREA_FACTOR * (pool.widestFt + pool.narrowestFt) * pool.lengthFt;
    default: {
      const unreachable: never = pool;
      throw new RangeError(`Unknown pool shape: ${JSON.stringify(unreachable)}`);
    }
  }
}

/** Average depth in feet. A sloped floor is treated as the mean of shallow and deep ends. */
export function averageDepthFt(depth: PoolDepth): number {
  if ("constantFt" in depth) {
    assertInRange("constantFt", depth.constantFt, { min: 0, max: MAX_DEPTH_FT, exclusiveMin: true });
    return depth.constantFt;
  }
  assertInRange("shallowFt", depth.shallowFt, { min: 0, max: MAX_DEPTH_FT, exclusiveMin: true });
  assertInRange("deepFt", depth.deepFt, { min: depth.shallowFt, max: MAX_DEPTH_FT });
  return (depth.shallowFt + depth.deepFt) / 2;
}

/** Water volume in US gallons. */
export function poolVolumeGallons(pool: PoolShape, depth: PoolDepth): number {
  return surfaceAreaSqFt(pool) * averageDepthFt(depth) * GALLONS_PER_CUBIC_FOOT;
}
