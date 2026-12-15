import { describe, expect, it } from "vitest";
import { afterDrain, partialDrain } from "../src/index.js";

describe("partialDrain", () => {
  it("halving the stabilizer with clean fill water means replacing half the pool", () => {
    const result = partialDrain({ poolGallons: 20_000, current: 100, target: 50 });
    expect(result.fraction).toBeCloseTo(0.5, 10);
    expect(result.gallons).toBeCloseTo(10_000, 6);
    expect(result.inches).toBeUndefined();
  });

  it("accounts for what the fill water already carries", () => {
    // Calcium 600 → 400 with 150 ppm tap water: (600 − 400) ÷ (600 − 150) = 0.4444
    const result = partialDrain({ poolGallons: 20_000, current: 600, target: 400, fillWater: 150 });
    expect(result.fraction).toBeCloseTo(0.44444, 5);
    expect(afterDrain(600, result.fraction, 150)).toBeCloseTo(400, 8);
  });

  it("says how far to lower the water when the surface area is known", () => {
    // 10,000 gal ÷ 7.4805 gal/cu ft ÷ 600 sq ft = 2.228 ft = 26.74 in
    const result = partialDrain({ poolGallons: 20_000, current: 100, target: 50, surfaceAreaSqFt: 600 });
    expect(result.inches).toBeCloseTo(26.736, 2);
  });

  it("needs no drain when the reading is already at or below the target", () => {
    expect(partialDrain({ poolGallons: 20_000, current: 40, target: 50 }).fraction).toBe(0);
    expect(partialDrain({ poolGallons: 20_000, current: 50, target: 50 }).gallons).toBe(0);
  });

  it("refuses a target the fill water itself can't get under", () => {
    expect(() => partialDrain({ poolGallons: 20_000, current: 600, target: 150, fillWater: 200 })).toThrow(
      /fill water is already at 200/,
    );
  });

  it("rejects impossible input", () => {
    expect(() => partialDrain({ poolGallons: 0, current: 100, target: 50 })).toThrow(RangeError);
    expect(() => partialDrain({ poolGallons: 20_000, current: -1, target: 50 })).toThrow(RangeError);
    expect(() => partialDrain({ poolGallons: 20_000, current: 100, target: 50, surfaceAreaSqFt: 0 })).toThrow(
      RangeError,
    );
    expect(() => afterDrain(100, 1.5)).toThrow(RangeError);
  });
});
