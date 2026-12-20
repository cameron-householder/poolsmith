import { describe, expect, it } from "vitest";
import {
  emptyForm,
  formatGallons,
  formFromPool,
  validateForm,
  volumeOf,
  type PoolForm,
} from "./model";
import { parseStored } from "./local-backend";

const rectangle: PoolForm = {
  ...emptyForm,
  name: "Backyard pool",
  lengthFt: "30",
  widthFt: "15",
  constantFt: "5",
};

describe("validateForm", () => {
  it("turns a filled-in form into a pool", () => {
    const result = validateForm(rectangle);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.pool.outline).toEqual({ shape: "rectangle", lengthFt: 30, widthFt: 15 });
      expect(result.pool.depth).toEqual({ constantFt: 5 });
    }
  });

  it("names every missing field", () => {
    const result = validateForm(emptyForm);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual([
        "constantFt",
        "lengthFt",
        "name",
        "widthFt",
      ]);
    }
  });

  it("rejects sizes the engine would refuse, with the range in the message", () => {
    const result = validateForm({ ...rectangle, lengthFt: "3000", constantFt: "40" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.lengthFt).toBe("Length should be between 1 and 200 ft.");
      expect(result.errors.constantFt).toBe("Average depth should be between 0.5 and 20 ft.");
    }
  });

  it.each(["abc", "-5", "1e2", "12,5", "0x10"])("rejects %s as a number of feet", (text) => {
    const result = validateForm({ ...rectangle, widthFt: text });
    expect(result.ok).toBe(false);
  });

  it("accepts decimals, with or without a leading zero", () => {
    expect(validateForm({ ...rectangle, widthFt: "7.5" }).ok).toBe(true);
    expect(validateForm({ ...rectangle, widthFt: ".5" }).ok).toBe(false); // 0.5 ft is under the 1 ft minimum
    expect(validateForm({ ...rectangle, constantFt: ".5" }).ok).toBe(true);
  });

  it("only checks the fields for the chosen shape", () => {
    const round: PoolForm = {
      ...emptyForm,
      name: "Round",
      shape: "round",
      diameterFt: "20",
      constantFt: "4",
    };
    expect(validateForm({ ...round, lengthFt: "nonsense" }).ok).toBe(true);
  });

  it("checks a kidney's narrowest width against its widest", () => {
    const result = validateForm({
      ...emptyForm,
      name: "Kidney",
      shape: "kidney",
      lengthFt: "30",
      widestFt: "12",
      narrowestFt: "15",
      constantFt: "5",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.narrowestFt).toContain("can't be more than the widest");
  });

  it("checks a sloped floor's deep end against its shallow end", () => {
    const result = validateForm({ ...rectangle, depthKind: "sloped", shallowFt: "8", deepFt: "3" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.deepFt).toContain("can't be shallower");
  });

  it("rejects a blank or over-long name", () => {
    expect(validateForm({ ...rectangle, name: "   " }).ok).toBe(false);
    expect(validateForm({ ...rectangle, name: "x".repeat(41) }).ok).toBe(false);
  });
});

describe("volume", () => {
  // 30 × 15 × 5 = 2,250 ft³; × 7.48052 gal/ft³ = 16,831.2 gal.
  it("is worked out by the engine and shown to the nearest 100 gallons", () => {
    const result = validateForm(rectangle);
    if (!result.ok) throw new Error("form should be valid");
    expect(volumeOf(result.pool)).toBeCloseTo(16_831.17, 1);
    expect(formatGallons(volumeOf(result.pool))).toBe("16,800 gallons");
  });

  it("rounds up at the halfway point and groups thousands", () => {
    expect(formatGallons(16_850)).toBe("16,900 gallons");
    expect(formatGallons(949)).toBe("900 gallons");
  });
});

describe("editing and storage", () => {
  it("a saved pool comes back into the form unchanged", () => {
    const result = validateForm({
      ...rectangle,
      depthKind: "sloped",
      shallowFt: "3.5",
      deepFt: "8",
    });
    if (!result.ok) throw new Error("form should be valid");
    const again = validateForm(formFromPool(result.pool));
    expect(again).toEqual(result);
  });

  it("reads a saved pool, and says so when there is none", () => {
    const result = validateForm(rectangle);
    if (!result.ok) throw new Error("form should be valid");
    expect(parseStored(JSON.stringify(result.pool))).toEqual({
      status: "ready",
      pool: result.pool,
      id: null,
      latestTest: null,
      tests: [],
    });
    expect(parseStored(null)).toEqual({ status: "empty" });
  });

  it.each([
    ["not json", "{nope"],
    ["wrong shape", JSON.stringify({ name: "x" })],
    [
      "a negative size",
      JSON.stringify({
        name: "x",
        outline: { shape: "round", diameterFt: -4 },
        depth: { constantFt: 4 },
        surface: "plaster",
        sanitizer: "salt",
      }),
    ],
    [
      "an unknown surface",
      JSON.stringify({
        name: "x",
        outline: { shape: "round", diameterFt: 4 },
        depth: { constantFt: 4 },
        surface: "tile",
        sanitizer: "salt",
      }),
    ],
  ])("treats %s as damaged data, never as a pool", (_label, raw) => {
    expect(parseStored(raw)).toEqual({ status: "error", recovery: "reset" });
  });
});

describe("ZIP code", () => {
  it("is optional", () => {
    const result = validateForm(rectangle);
    expect(result.ok && result.pool.zipCode).toBeFalsy();
  });

  it("is kept when it is five digits, trimmed", () => {
    const result = validateForm({ ...rectangle, zipCode: " 73034 " });
    expect(result.ok && result.pool.zipCode).toBe("73034");
  });

  it.each(["7303", "730345", "7303A", "73034-1234"])("rejects %s", (zip) => {
    const result = validateForm({ ...rectangle, zipCode: zip });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.zipCode).toContain("5-digit ZIP code");
  });

  it("survives editing and storage", () => {
    const result = validateForm({ ...rectangle, zipCode: "73034" });
    if (!result.ok) throw new Error("form should be valid");
    expect(validateForm(formFromPool(result.pool))).toEqual(result);
    expect(parseStored(JSON.stringify(result.pool))).toMatchObject({ status: "ready" });
  });
});

describe("very large pools", () => {
  // 200 × 100 ft × 10 ft = 200,000 ft³ × 7.48052 = 1,496,104 gal. The treatment planner and the
  // database both stop at 1,000,000 gallons, so the form must too.
  it("refuses a pool over a million gallons, on its first size field", () => {
    const result = validateForm({
      ...rectangle,
      lengthFt: "200",
      widthFt: "100",
      constantFt: "10",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.lengthFt).toBe(
        "That works out to more than 1,000,000 gallons. Check the size and depth.",
      );
    }
  });

  it("accepts one just under it", () => {
    // 200 × 60 × 10 = 120,000 ft³ × 7.48052 = 897,662 gal.
    expect(
      validateForm({ ...rectangle, lengthFt: "200", widthFt: "60", constantFt: "10" }).ok,
    ).toBe(true);
  });
});
