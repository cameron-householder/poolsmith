import { describe, expect, it } from "vitest";
import { averageDepthFt, poolVolumeGallons, surfaceAreaSqFt } from "../src/index.js";

describe("poolVolumeGallons", () => {
  it("rectangle with a sloped floor: 16 × 32 ft, 3.5 to 8 ft deep", () => {
    // 512 sq ft × 5.75 ft average depth × 7.4805 gal/cu ft = 22,022.6 gal
    expect(poolVolumeGallons({ shape: "rectangle", lengthFt: 32, widthFt: 16 }, { shallowFt: 3.5, deepFt: 8 })).toBeCloseTo(
      22_022.6,
      0,
    );
  });

  it("round above-ground: 24 ft across, 4 ft deep", () => {
    // π/4 × 24² × 4 × 7.4805 = 13,536.4 gal
    const gallons = poolVolumeGallons({ shape: "round", diameterFt: 24 }, { constantFt: 4 });
    expect(gallons).toBeCloseTo(13_536.4, 0);
    // Within 0.5% of the trade shortcut: diameter² × depth × 5.9
    expect(Math.abs(gallons - 24 ** 2 * 4 * 5.9) / gallons).toBeLessThan(0.005);
  });

  it("oval is an ellipse: 15 × 30 ft, 4 ft deep", () => {
    // π/4 × 15 × 30 × 4 × 7.4805 = 10,575.3 gal
    expect(poolVolumeGallons({ shape: "oval", lengthFt: 30, widthFt: 15 }, { constantFt: 4 })).toBeCloseTo(10_575.3, 0);
  });

  it("kidney uses the trade factor: 0.45 × (A + B) × length", () => {
    expect(surfaceAreaSqFt({ shape: "kidney", lengthFt: 30, widestFt: 16, narrowestFt: 10 })).toBeCloseTo(351, 6);
  });

  it("averages the shallow and deep ends", () => {
    expect(averageDepthFt({ shallowFt: 3, deepFt: 9 })).toBe(6);
  });

  it("scales linearly with depth", () => {
    const pool = { shape: "rectangle", lengthFt: 20, widthFt: 10 } as const;
    expect(poolVolumeGallons(pool, { constantFt: 6 })).toBeCloseTo(2 * poolVolumeGallons(pool, { constantFt: 3 }), 6);
  });

  describe("rejects measurements that can't be right", () => {
    it.each([
      ["zero length", { shape: "rectangle", lengthFt: 0, widthFt: 10 } as const],
      ["negative diameter", { shape: "round", diameterFt: -12 } as const],
      ["NaN width", { shape: "oval", lengthFt: 20, widthFt: Number.NaN } as const],
      ["narrow end wider than the wide end", { shape: "kidney", lengthFt: 30, widestFt: 10, narrowestFt: 16 } as const],
    ])("%s", (_label, pool) => {
      expect(() => poolVolumeGallons(pool, { constantFt: 4 })).toThrow(RangeError);
    });

    it("deep end shallower than the shallow end", () => {
      expect(() => averageDepthFt({ shallowFt: 8, deepFt: 3 })).toThrow(RangeError);
    });
  });
});
