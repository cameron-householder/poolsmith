import { describe, expect, it } from "vitest";
import {
  assessTest,
  freeChlorineRange,
  shockLevel,
  targetsFor,
  type PoolProfile,
  type Sanitizer,
  type Surface,
} from "../src/index.js";

const SURFACES: Surface[] = ["plaster", "vinyl", "fiberglass"];
const SANITIZERS: Sanitizer[] = ["chlorine", "salt"];
const PLASTER_CHLORINE: PoolProfile = { surface: "plaster", sanitizer: "chlorine" };
const VINYL_SALT: PoolProfile = { surface: "vinyl", sanitizer: "salt" };

describe("freeChlorineRange scales with stabilizer", () => {
  it.each([
    // CYA, minimum (7.5%), ideal top (15%), shock (40%)
    [0, 1, 3, 10],
    [20, 1.5, 3, 10],
    [30, 2.3, 4.5, 12],
    [40, 3, 6, 16],
    [50, 3.8, 7.5, 20],
    [70, 5.3, 10.5, 28],
    [80, 6, 12, 32],
  ])("CYA %i → minimum %f, ideal up to %f, shock %f", (cya, min, idealMax, shock) => {
    const fc = freeChlorineRange(cya);
    expect(fc.min).toBe(min);
    expect(fc.idealMin).toBe(min);
    expect(fc.idealMax).toBe(idealMax);
    expect(fc.max).toBe(shock);
    expect(shockLevel(cya)).toBe(shock);
  });

  it("a reading that is fine at low stabilizer is low at high stabilizer", () => {
    expect(3).toBeGreaterThanOrEqual(freeChlorineRange(30).min);
    expect(3).toBeLessThan(freeChlorineRange(80).min);
  });

  it("rejects an impossible stabilizer reading", () => {
    expect(() => freeChlorineRange(-1)).toThrow(RangeError);
    expect(() => freeChlorineRange(400)).toThrow(RangeError);
  });
});

describe("targetsFor", () => {
  describe.each(SURFACES.flatMap((surface) => SANITIZERS.map((sanitizer) => ({ surface, sanitizer }))))(
    "$surface, $sanitizer",
    (pool) => {
      const targets = targetsFor(pool);

      it("every range is well formed: min ≤ ideal ≤ max, target inside the ideal band", () => {
        for (const range of Object.values(targets)) {
          expect(range.min).toBeLessThanOrEqual(range.idealMin);
          expect(range.idealMin).toBeLessThanOrEqual(range.idealMax);
          expect(range.idealMax).toBeLessThanOrEqual(range.max);
          expect(range.target).toBeGreaterThanOrEqual(range.idealMin);
          expect(range.target).toBeLessThanOrEqual(range.idealMax);
        }
      });

      it("pH, alkalinity limits, calcium ceiling and stabilizer ceiling follow ANSI-11", () => {
        expect([targets.pH.min, targets.pH.max]).toEqual([7.2, 7.8]);
        expect([targets.totalAlkalinity.min, targets.totalAlkalinity.max]).toEqual([60, 180]);
        expect(targets.calciumHardness.max).toBe(1_000);
        expect(targets.cyanuricAcid.max).toBe(100);
      });

      it(pool.sanitizer === "salt" ? "has a salt range" : "has no salt range", () => {
        expect(targets.salt !== undefined).toBe(pool.sanitizer === "salt");
      });
    },
  );

  it("salt pools aim for more stabilizer and less alkalinity", () => {
    const chlorine = targetsFor({ surface: "vinyl", sanitizer: "chlorine" });
    const salt = targetsFor(VINYL_SALT);
    expect([salt.cyanuricAcid.idealMin, salt.cyanuricAcid.idealMax]).toEqual([60, 80]);
    expect([chlorine.cyanuricAcid.idealMin, chlorine.cyanuricAcid.idealMax]).toEqual([30, 50]);
    expect(salt.totalAlkalinity.idealMax).toBeLessThan(chlorine.totalAlkalinity.idealMax);
  });

  it("plaster needs calcium and tight balance; vinyl does not", () => {
    const plaster = targetsFor(PLASTER_CHLORINE);
    const vinyl = targetsFor({ surface: "vinyl", sanitizer: "chlorine" });
    expect(plaster.calciumHardness.min).toBe(150);
    expect(vinyl.calciumHardness.min).toBe(0);
    expect(plaster.saturationIndex.min).toBe(-0.3);
    expect(vinyl.saturationIndex.min).toBe(-0.5);
  });

  it("free chlorine follows the stabilizer reading, or the stabilizer target without one", () => {
    expect(targetsFor(PLASTER_CHLORINE, 80).freeChlorine).toEqual(freeChlorineRange(80));
    expect(targetsFor(PLASTER_CHLORINE).freeChlorine).toEqual(freeChlorineRange(40));
    expect(targetsFor(VINYL_SALT).freeChlorine).toEqual(freeChlorineRange(70));
  });

  it("salt uses the cell's own range when given, and checks it", () => {
    const pool: PoolProfile = { ...VINYL_SALT, saltCell: { min: 3_000, max: 3_500, ideal: 3_200 } };
    expect(targetsFor(pool).salt).toMatchObject({ min: 3_000, max: 3_500, target: 3_200 });
    expect(targetsFor(VINYL_SALT).salt).toMatchObject({ min: 2_700, max: 3_400, target: 3_200 });
    expect(() => targetsFor({ ...VINYL_SALT, saltCell: { min: 3_500, max: 3_000, ideal: 3_200 } })).toThrow(
      RangeError,
    );
    expect(() => targetsFor({ ...VINYL_SALT, saltCell: { min: 3_000, max: 3_500, ideal: 4_000 } })).toThrow(
      RangeError,
    );
  });
});

describe("assessTest", () => {
  const byReading = (pool: PoolProfile, test: Parameters<typeof assessTest>[1]) =>
    Object.fromEntries(assessTest(pool, test).map((a) => [a.reading, a]));

  it("labels each reading low, ok or high, with how far off", () => {
    const result = byReading(PLASTER_CHLORINE, {
      freeChlorine: 1,
      pH: 8.0,
      totalAlkalinity: 90,
      calciumHardness: 120,
      cyanuricAcid: 40,
    });
    expect(result.freeChlorine).toMatchObject({ status: "low", offBy: 2, ideal: false });
    expect(result.pH).toMatchObject({ status: "high", ideal: false });
    expect(result.pH!.offBy).toBeCloseTo(0.2, 10);
    expect(result.totalAlkalinity).toMatchObject({ status: "ok", offBy: 0, ideal: true });
    expect(result.calciumHardness).toMatchObject({ status: "low", offBy: 30 });
    expect(result.cyanuricAcid).toMatchObject({ status: "ok", ideal: true });
  });

  it("judges free chlorine against this test's stabilizer reading", () => {
    expect(byReading(PLASTER_CHLORINE, { freeChlorine: 3, cyanuricAcid: 30 }).freeChlorine!.status).toBe("ok");
    expect(byReading(PLASTER_CHLORINE, { freeChlorine: 3, cyanuricAcid: 80 }).freeChlorine!.status).toBe("low");
  });

  it("separates OK from ideal", () => {
    const ph = byReading(PLASTER_CHLORINE, { pH: 7.3 }).pH!;
    expect(ph).toMatchObject({ status: "ok", ideal: false });
    expect(ph.message).toBe("pH is OK at 7.3; 7.4–7.6 is ideal.");
  });

  it("writes a short message the app can show", () => {
    const result = byReading(PLASTER_CHLORINE, { totalAlkalinity: 40, cyanuricAcid: 40 });
    expect(result.totalAlkalinity!.message).toBe("Alkalinity is low at 40 ppm. Aim for 80–120 ppm.");
    expect(result.cyanuricAcid!.message).toBe("Stabilizer is good at 40 ppm.");
  });

  it("leaves out readings that weren't taken, and salt for a chlorine pool", () => {
    const readings = assessTest(PLASTER_CHLORINE, { pH: 7.5, salt: 3_200 }).map((a) => a.reading);
    expect(readings).toEqual(["pH"]);
  });

  it("checks salt against the cell's range in a salt pool", () => {
    expect(byReading(VINYL_SALT, { salt: 2_500 }).salt).toMatchObject({ status: "low", offBy: 200 });
  });

  it("adds water balance only when pH, alkalinity, calcium and temperature are all there", () => {
    const partial = { pH: 7.5, totalAlkalinity: 100, calciumHardness: 300 };
    expect(byReading(PLASTER_CHLORINE, partial).saturationIndex).toBeUndefined();
    const full = byReading(PLASTER_CHLORINE, { ...partial, temperatureF: 77 }).saturationIndex!;
    // Same water as the saturationIndex reference test: −0.008
    expect(full.value).toBeCloseTo(-0.008, 2);
    expect(full).toMatchObject({ status: "ok", ideal: true });
  });

  it("calls low balance corrosive, and is stricter for plaster than vinyl", () => {
    // pH 7.4, alkalinity 80, calcium 180, 78 °F → LSI −0.42: too low for plaster, fine for vinyl
    const water = { pH: 7.4, totalAlkalinity: 80, calciumHardness: 180, temperatureF: 78 };
    const plaster = byReading(PLASTER_CHLORINE, water).saturationIndex!;
    expect(plaster.value).toBeCloseTo(-0.416, 2);
    expect(plaster).toMatchObject({ status: "low", ideal: false });
    expect(plaster.offBy).toBeCloseTo(0.116, 2);
    expect(plaster.message).toBe("Water balance is corrosive (−0.42): it can etch surfaces and damage the heater.");
    const vinyl = byReading({ surface: "vinyl", sanitizer: "chlorine" }, water).saturationIndex!;
    expect(vinyl).toMatchObject({ status: "ok", ideal: false });
    expect(vinyl.message).toBe("Water balance is OK at −0.42; −0.30 to +0.30 is ideal.");
  });

  it("rejects impossible readings", () => {
    expect(() => assessTest(PLASTER_CHLORINE, { freeChlorine: -1 })).toThrow(RangeError);
    expect(() => assessTest(PLASTER_CHLORINE, { pH: Number.NaN })).toThrow(RangeError);
  });
});
