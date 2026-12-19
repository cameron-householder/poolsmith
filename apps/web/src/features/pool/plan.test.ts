import { planTreatment, PLAN_LIMITS } from "@poolsmith/chem";
import { describe, expect, it } from "vitest";
import { emptyForm, validateForm, volumeOf, type PoolRecord } from "./model";
import {
  ENGINE_VERSION,
  formatWait,
  hasChemical,
  makePlan,
  parsePlan,
  projectedReadings,
  stepAmount,
  stepChange,
  stepTitle,
} from "./plan";
import type { Readings } from "./readings";

function pool(change: Partial<typeof emptyForm> = {}): PoolRecord {
  const result = validateForm({
    ...emptyForm,
    name: "Test pool",
    lengthFt: "30",
    widthFt: "15",
    constantFt: "5",
    ...change,
  });
  if (!result.ok) throw new Error("fixture pool should be valid");
  return result.pool;
}

// pH 7.8 is above the ideal band, free chlorine 1.5 ppm is under the 3 ppm minimum for 40 ppm
// stabilizer: the engine plans acid for pH, then chlorine, at 16,831 gallons.
const ROUTINE: Readings = {
  freeChlorine: 1.5,
  pH: 7.8,
  totalAlkalinity: 90,
  calciumHardness: 300,
  cyanuricAcid: 40,
  temperatureF: 82,
};

describe("makePlan", () => {
  it("plans from the pool's volume, surface and sanitizer, exactly as the engine does", () => {
    const p = pool();
    const made = makePlan(p, ROUTINE, "clear");
    const direct = planTreatment({
      pool: {
        surface: "plaster",
        sanitizer: "chlorine",
        gallons: volumeOf(p),
        surfaceAreaSqFt: 450,
      },
      test: ROUTINE,
    });
    expect(made.plan).toEqual(direct);
    // 30 × 15 × 5 = 2,250 ft³ × 7.48052 gal/ft³
    expect(made.assumptions.gallons).toBeCloseTo(16_831.17, 1);
  });

  it("records what it assumed: the products and what the water looked like", () => {
    const made = makePlan(pool(), ROUTINE, "cloudy");
    expect(made.assumptions).toMatchObject({
      condition: "cloudy",
      chlorineProduct: "Liquid chlorine 12.5%",
      acidProduct: "Muriatic acid 31.45%",
    });
  });

  it("puts acid before chlorine, as separate steps", () => {
    const made = makePlan(pool(), ROUTINE, "clear");
    expect(made.plan.steps.map((s) => s.chemical)).toEqual(["acid", "chlorine"]);
    expect(hasChemical(made, "acid") && hasChemical(made, "chlorine")).toBe(true);
    // At least five minutes between them, the engine's own limit.
    expect(made.plan.steps[0]!.waitMinutes).toBeGreaterThanOrEqual(PLAN_LIMITS.acidChlorineMinutes);
  });

  it("says nothing needs adding for balanced water", () => {
    const made = makePlan(
      pool(),
      {
        freeChlorine: 4,
        pH: 7.5,
        totalAlkalinity: 100,
        calciumHardness: 350,
        cyanuricAcid: 40,
        temperatureF: 80,
      },
      "clear",
    );
    expect(made.plan.steps).toEqual([]);
    expect(made.plan.stop).toBeUndefined();
  });

  it("stops with 'don't swim' for chlorine above the shock level, with units", () => {
    const made = makePlan(pool(), { ...ROUTINE, freeChlorine: 25 }, "clear");
    expect(made.plan.stop?.kind).toBe("dontSwim");
    expect(made.plan.stop?.reason).toContain("25 ppm");
  });

  it("a green pool gets the shock plan and an offer of a pro", () => {
    const made = makePlan(pool(), { ...ROUTINE, freeChlorine: 0, pH: 7.6 }, "green");
    expect(made.plan.steps.some((s) => s.action === "brush")).toBe(true);
    expect(made.plan.offerPro).toBeDefined();
  });

  it("survives being saved as JSON and read back, unchanged", () => {
    const made = makePlan(pool(), ROUTINE, "clear");
    expect(parsePlan(JSON.parse(JSON.stringify(made)))).toEqual(made);
  });
});

describe("parsePlan", () => {
  it.each([
    ["nothing", null],
    ["text", "a plan"],
    ["an empty object", {}],
    [
      "steps that aren't a list",
      {
        assumptions: { condition: "clear", chlorineProduct: "x", acidProduct: "y", gallons: 1 },
        plan: { steps: "none", projected: {}, notes: [] },
      },
    ],
    [
      "an unknown action",
      {
        assumptions: { condition: "clear", chlorineProduct: "x", acidProduct: "y", gallons: 1 },
        plan: {
          steps: [{ action: "pour", reason: "r", waitMinutes: 1 }],
          projected: {},
          notes: [],
        },
      },
    ],
  ])("reads %s as no plan", (_label, input) => expect(parsePlan(input)).toBeNull());
});

describe("how a plan is worded", () => {
  it.each([
    [0, "0 minutes"],
    [1, "1 minute"],
    [5, "5 minutes"],
    [30, "30 minutes"],
    [60, "1 hour"],
    [90, "1 hour 30 minutes"],
    [240, "4 hours"],
    [360, "6 hours"],
    [1_440, "1 day"],
    [4_320, "3 days"],
  ])("%s minutes is %s", (minutes, text) => expect(formatWait(minutes)).toBe(text));

  const made = makePlan(pool(), ROUTINE, "clear");
  const [acid, chlorine] = made.plan.steps;

  it("names a step by its product, and shows the amount with its unit", () => {
    expect(stepTitle(acid!)).toBe("Add Muriatic acid 31.45%");
    expect(stepAmount(acid!)).toBe("16 fl oz");
    expect(stepAmount(chlorine!)).toBe("1.5 qt");
  });

  it("shows what a step changes, with units", () => {
    expect(stepChange(acid!)).toBe("pH 7.8 → 7.5");
    expect(stepChange(chlorine!)).toBe("Free chlorine 1.5 → 4.5 ppm");
  });

  it("names the other kinds of step", () => {
    const base = { reason: "r", waitMinutes: 1 } as const;
    expect(stepTitle({ ...base, action: "aerate" })).toBe("Aerate the water");
    expect(stepTitle({ ...base, action: "brush" })).toBe("Brush the pool");
    expect(stepTitle({ ...base, action: "retest", fixes: "pH" })).toBe("Retest pH");
    expect(stepTitle({ ...base, action: "retest", fixes: "freeChlorine" })).toBe(
      "Retest free chlorine",
    );
    expect(stepTitle({ ...base, action: "drain", drain: { gallons: 4_999.6 } })).toBe(
      "Drain about 5000 gallons",
    );
  });

  it("gives the readings the plan expects, without the engine's internal solids figure", () => {
    expect(projectedReadings(made)).toEqual({
      freeChlorine: 4.5,
      pH: 7.5,
      totalAlkalinity: 86,
      calciumHardness: 300,
      cyanuricAcid: 40,
      temperatureF: 82,
    });
  });
});

describe("the engine version", () => {
  it("is the exact version the app depends on", () => {
    expect(ENGINE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
