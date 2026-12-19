import { describe, expect, it } from "vitest";
import {
  CHLORINE_PRODUCTS,
  PLAN_LIMITS,
  householdBleach,
  planTreatment,
  type PlanRequest,
  type Step,
  type TreatmentPlan,
} from "../src/index.js";

const adds = (plan: TreatmentPlan) => plan.steps.filter((s) => s.action === "add");
const chemicals = (plan: TreatmentPlan) => adds(plan).map((s) => s.chemical);
const amount = (step: Step | undefined) => (step?.amount ? `${step.amount.value} ${step.amount.unit}` : undefined);
const find = (plan: TreatmentPlan, chemical: Step["chemical"]) => adds(plan).filter((s) => s.chemical === chemical);

// ── The worked examples from docs/decisions/0001-treatment-planner.md ───────

describe("worked examples", () => {
  it("1. routine weekly check: acid, then chlorine at the other end", () => {
    const plan = planTreatment({
      pool: { surface: "plaster", sanitizer: "chlorine", gallons: 15_000 },
      test: { freeChlorine: 1.5, pH: 7.8, totalAlkalinity: 90, calciumHardness: 300, cyanuricAcid: 40, temperatureF: 82 },
    });
    expect(chemicals(plan)).toEqual(["acid", "chlorine"]);
    const [acid, chlorine] = adds(plan);
    expect(amount(acid)).toBe("14 fl oz");
    expect(acid!.change).toEqual({ from: 7.8, to: 7.5 });
    expect(amount(chlorine)).toBe("1.5 qt");
    expect(chlorine!.change).toEqual({ from: 1.5, to: 4.5 });
    expect(chlorine!.how).toMatch(/other end of the pool from where the acid went/);
    expect(plan.projected).toMatchObject({ freeChlorine: 4.5, pH: 7.5, totalAlkalinity: 86 });
    expect(plan.stop).toBeUndefined();
  });

  it("2. spring opening: baking soda in two parts fixes pH too, stabilizer aimed low, chlorine for the new stabilizer", () => {
    const plan = planTreatment({
      pool: { surface: "vinyl", sanitizer: "chlorine", gallons: 20_000 },
      test: { freeChlorine: 0, pH: 7.2, totalAlkalinity: 50, calciumHardness: 150, cyanuricAcid: 10, temperatureF: 62 },
    });
    expect(chemicals(plan)).toEqual(["bakingSoda", "bakingSoda", "stabilizer", "chlorine"]);
    const [soda1, soda2, stabilizer, chlorine] = adds(plan);
    expect([amount(soda1), amount(soda2)]).toEqual(["7 lb", "7 lb"]);
    expect([soda1!.part, soda2!.part]).toEqual([{ n: 1, of: 2 }, { n: 2, of: 2 }]);
    expect(amount(stabilizer)).toBe("4.2 lb");
    expect(stabilizer!.change).toEqual({ from: 10, to: 35 });
    // Chlorine target for stabilizer 35 (the plan's end state), not today's 10.
    expect(chlorine!.change!.to).toBeCloseTo(3.95, 2);
    expect(plan.projected.pH).toBeCloseTo(7.47, 2);
    expect(plan.notes.join(" ")).toMatch(/water is cold/);
    expect(find(plan, "sodaAsh")).toHaveLength(0);
    expect(find(plan, "calcium")).toHaveLength(0);
    const retests = plan.steps.filter((s) => s.action === "retest").map((s) => s.waitMinutes);
    expect(retests).toEqual([360, 4_320]);
  });

  it("3. salt pool: acid in two parts, salt, chlorine; alkalinity and stabilizer noted, not changed", () => {
    const plan = planTreatment({
      pool: { surface: "plaster", sanitizer: "salt", gallons: 18_000 },
      test: {
        freeChlorine: 2,
        pH: 8.0,
        totalAlkalinity: 110,
        calciumHardness: 350,
        cyanuricAcid: 50,
        salt: 2_600,
        temperatureF: 85,
      },
    });
    expect(chemicals(plan)).toEqual(["acid", "acid", "salt", "chlorine"]);
    const [acid1, acid2, salt] = adds(plan);
    expect([amount(acid1), amount(acid2)]).toEqual(["21 fl oz", "8 fl oz"]);
    expect(plan.steps[1]).toMatchObject({ action: "retest", fixes: "pH", waitMinutes: 30 });
    expect(amount(salt)).toBe("90 lb");
    expect(plan.notes.some((n) => n.startsWith("Alkalinity is OK at 104"))).toBe(true);
    expect(plan.notes.some((n) => n.startsWith("Stabilizer is OK at 50"))).toBe(true);
  });

  it("4a. stabilizer 120: a one-third drain gets it back in range, no pro needed", () => {
    const plan = planTreatment({
      pool: { surface: "plaster", sanitizer: "chlorine", gallons: 16_000, surfaceAreaSqFt: 512 },
      test: { freeChlorine: 4, pH: 7.4, totalAlkalinity: 100, calciumHardness: 400, cyanuricAcid: 120, temperatureF: 88 },
    });
    expect(plan.stop).toBeUndefined();
    expect(plan.steps[0]).toMatchObject({ action: "drain", change: { from: 120, to: 80 } });
    expect(plan.notes.join(" ")).toMatch(/Repeat it in a few weeks/);
    expect(adds(plan)[0]!.change!.to).toBe(9);
  });

  it("4b. stabilizer 150: one-third can't get it back in range, so drain a third and call a pro", () => {
    const plan = planTreatment({
      pool: { surface: "plaster", sanitizer: "chlorine", gallons: 16_000, surfaceAreaSqFt: 512 },
      test: { freeChlorine: 4, pH: 7.4, totalAlkalinity: 100, calciumHardness: 400, cyanuricAcid: 150, temperatureF: 88 },
    });
    expect(plan.stop?.kind).toBe("callAPro");
    expect(plan.stop?.reason).toMatch(/replacing 40% of the water/);
    expect(plan.steps[0]).toMatchObject({
      action: "drain",
      fixes: "cyanuricAcid",
      drain: { gallons: 5_333, inches: 17 },
      change: { from: 150, to: 100 },
    });
    expect(chemicals(plan)).toEqual(["chlorine"]);
    expect(adds(plan)[0]!.change!.to).toBeCloseTo(11.25, 2);
    // Unknown hose water: no alkalinity or calcium steps from a guess.
    expect(plan.projected.totalAlkalinity).toBeUndefined();
    expect(plan.projected.calciumHardness).toBeUndefined();
    expect(plan.notes.join(" ")).toMatch(/retest alkalinity and calcium/);
    expect(plan.notes.join(" ")).toMatch(/switch to liquid chlorine/);
  });

  it("5. pH high with alkalinity low: baking soda first, then acid", () => {
    const plan = planTreatment({
      pool: { surface: "fiberglass", sanitizer: "chlorine", gallons: 12_000 },
      test: { freeChlorine: 3, pH: 8.0, totalAlkalinity: 50, calciumHardness: 200, cyanuricAcid: 30, temperatureF: 80 },
    });
    expect(chemicals(plan)).toEqual(["bakingSoda", "bakingSoda", "acid", "acid"]);
    expect(plan.projected.totalAlkalinity).toBeGreaterThanOrEqual(80);
    expect(plan.projected.pH).toBe(7.5);
  });

  it("green pool: shock to the level for its stabilizer, brush, keep it there, and offer a pro", () => {
    const plan = planTreatment({
      pool: { surface: "plaster", sanitizer: "chlorine", gallons: 15_000 },
      test: { freeChlorine: 0, pH: 7.6, totalAlkalinity: 90, calciumHardness: 300, cyanuricAcid: 40, temperatureF: 82 },
      condition: "green",
    });
    expect(plan.stop).toBeUndefined();
    expect(plan.offerPro).toMatch(/pool pro/);
    expect(find(plan, "chlorine")[0]!.change).toEqual({ from: 0, to: 16 });
    expect(plan.steps.map((s) => s.action)).toEqual(["add", "brush", "retest"]);
  });
});

// ── Decisions 2–4 ───────────────────────────────────────────────────────────

const POOL: PlanRequest["pool"] = { surface: "plaster", sanitizer: "chlorine", gallons: 15_000 };
const GOOD = { freeChlorine: 4, pH: 7.5, totalAlkalinity: 100, calciumHardness: 350, cyanuricAcid: 40, temperatureF: 80 };

describe("what gets fixed", () => {
  it("balanced water gets no steps", () => {
    const plan = planTreatment({ pool: POOL, test: GOOD });
    expect(plan.steps).toEqual([]);
    expect(plan.notes).toEqual([]);
  });

  it("pH just outside ideal is fixed; alkalinity just outside ideal is only noted", () => {
    const plan = planTreatment({ pool: POOL, test: { ...GOOD, pH: 7.7, totalAlkalinity: 140 } });
    expect(chemicals(plan)).toEqual(["acid"]);
    expect(plan.notes.join(" ")).toMatch(/Alkalinity is OK/);
  });

  it("pH low with alkalinity high aerates instead of adding soda ash", () => {
    const plan = planTreatment({ pool: POOL, test: { ...GOOD, pH: 7.2, totalAlkalinity: 130 } });
    expect(chemicals(plan)).toEqual([]);
    expect(plan.steps[0]).toMatchObject({ action: "aerate", fixes: "pH" });
  });

  it("pH low with alkalinity in range uses soda ash, at most 0.2 at a time", () => {
    const plan = planTreatment({ pool: POOL, test: { ...GOOD, pH: 7.1, totalAlkalinity: 90 } });
    const soda = find(plan, "sodaAsh");
    expect(soda.length).toBe(2);
    expect(soda.map((s) => s.change)).toEqual([
      { from: 7.1, to: 7.3 },
      { from: 7.3, to: 7.5 },
    ]);
  });

  it("very high alkalinity: acid to 7.2, then aerate", () => {
    const plan = planTreatment({ pool: POOL, test: { ...GOOD, pH: 7.6, totalAlkalinity: 200 } });
    expect(chemicals(plan)).toEqual(["acid"]);
    expect(find(plan, "acid")[0]!.change).toEqual({ from: 7.6, to: 7.2 });
    expect(plan.steps.at(-1)).toMatchObject({ action: "aerate" });
    expect(plan.notes.join(" ")).toMatch(/few rounds of acid and aeration/);
  });

  it("picks the ideal pH that brings badly balanced water closest to 0", () => {
    // Hard, warm water: at 7.5 it scales, so the plan aims for 7.4.
    const plan = planTreatment({ pool: POOL, test: { ...GOOD, pH: 7.9, calciumHardness: 800, temperatureF: 92 } });
    expect(find(plan, "acid").at(-1)!.change!.to).toBe(7.4);
  });

  it("plans calcium only from a calcium reading", () => {
    const { calciumHardness: _ignored, ...noCalcium } = GOOD;
    expect(find(planTreatment({ pool: POOL, test: noCalcium }), "calcium")).toHaveLength(0);
    expect(find(planTreatment({ pool: POOL, test: { ...GOOD, calciumHardness: 100 } }), "calcium").length).toBe(5);
  });

  it("asks for missing readings instead of guessing", () => {
    const plan = planTreatment({ pool: POOL, test: { pH: 7.9 } });
    expect(chemicals(plan)).toEqual([]);
    const notes = plan.notes.join(" ");
    expect(notes).toMatch(/needs an alkalinity reading/);
    expect(notes).toMatch(/Test stabilizer/);
    expect(notes).toMatch(/Test free chlorine/);
  });

  it("doses whatever chlorine the owner has, with bleach's warning", () => {
    const plan = planTreatment({ pool: POOL, test: { ...GOOD, freeChlorine: 1 }, products: { chlorine: householdBleach(6) } });
    const step = find(plan, "chlorine")[0]!;
    expect(step.product).toBe("Household bleach 6%");
    expect(step.warning).toMatch(/unscented/);
    const pool = planTreatment({ pool: POOL, test: { ...GOOD, freeChlorine: 1 }, products: { chlorine: CHLORINE_PRODUCTS.liquid12_5 } });
    expect(step.amount!.value).toBeGreaterThan(find(pool, "chlorine")[0]!.amount!.value);
  });
});

// ── Decision 6: safety rules and stops ──────────────────────────────────────

describe("stops", () => {
  it("chlorine above the shock level: don't swim, and no chlorine", () => {
    const plan = planTreatment({ pool: POOL, test: { ...GOOD, freeChlorine: 25 } });
    expect(plan.stop?.kind).toBe("dontSwim");
    expect(find(plan, "chlorine")).toHaveLength(0);
  });

  it.each([
    [{ ...GOOD, totalAlkalinity: 20, cyanuricAcid: 100 }, /stabilizer reading is too high/],
    [{ ...GOOD, pH: 9.4 }, /outside what a pool test reads/],
    [{ ...GOOD, freeChlorine: -2 }, /isn't possible/],
    [{ ...GOOD, totalAlkalinity: 0 }, /Alkalinity of 0/],
  ])("readings that can't be right: retest, no steps (%#)", (test, reason) => {
    const plan = planTreatment({ pool: POOL, test });
    expect(plan.stop).toMatchObject({ kind: "retest" });
    expect(plan.stop!.reason).toMatch(reason);
    expect(plan.steps).toEqual([]);
  });

  it("a vinyl pool's drain is capped at 12 inches", () => {
    const plan = planTreatment({
      pool: { surface: "vinyl", sanitizer: "chlorine", gallons: 20_000, surfaceAreaSqFt: 600 },
      test: { ...GOOD, cyanuricAcid: 90 + 30 },
    });
    expect(plan.stop?.kind).toBe("callAPro");
    expect(plan.steps[0]!.drain!.inches).toBeLessThanOrEqual(12);
  });

  it("a small drain within limits needs no pro", () => {
    const plan = planTreatment({ pool: POOL, test: { ...GOOD, cyanuricAcid: 110 } });
    expect(plan.stop).toBeUndefined();
    expect(plan.steps[0]).toMatchObject({ action: "drain", fixes: "cyanuricAcid" });
  });

  it("fill water too hard to drain toward: call a pro", () => {
    const plan = planTreatment({ pool: POOL, test: { ...GOOD, calciumHardness: 1_200 }, fillWater: { calciumHardness: 950 } });
    expect(plan.stop?.kind).toBe("callAPro");
    expect(plan.stop!.reason).toMatch(/fill water/);
  });

  it("never adds calcium to water that is already scaling", () => {
    const plan = planTreatment({
      pool: POOL,
      // Balance +0.34 at 110 °F even with calcium under 150
      test: { ...GOOD, pH: 7.6, calciumHardness: 145, totalAlkalinity: 180, temperatureF: 110 },
    });
    expect(find(plan, "calcium")).toHaveLength(0);
    expect(plan.notes.join(" ")).toMatch(/already scaling/);
  });
});

// ── Properties over many random tests ───────────────────────────────────────

/** Small seeded generator (mulberry32), so failures reproduce and no dependency is needed. */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function randomRequest(next: () => number): PlanRequest {
  const pick = <T,>(items: readonly T[]) => items[Math.floor(next() * items.length)]!;
  const between = (min: number, max: number, step: number) => Math.round((min + next() * (max - min)) / step) * step;
  const maybe = <T,>(value: T) => (next() < 0.85 ? value : undefined);
  const sanitizer = pick(["chlorine", "salt"] as const);
  const test = {
    freeChlorine: maybe(between(0, 20, 0.5)),
    pH: maybe(between(6.8, 8.4, 0.1)),
    totalAlkalinity: maybe(between(20, 260, 10)),
    calciumHardness: maybe(between(50, 1_200, 25)),
    cyanuricAcid: maybe(between(0, 150, 10)),
    salt: sanitizer === "salt" ? maybe(between(1_500, 4_500, 100)) : undefined,
    temperatureF: maybe(between(55, 95, 1)),
  };
  return {
    pool: {
      surface: pick(["plaster", "vinyl", "fiberglass"] as const),
      sanitizer,
      gallons: between(5_000, 40_000, 500),
      ...(next() < 0.5 && { surfaceAreaSqFt: between(200, 900, 10) }),
    },
    test: Object.fromEntries(Object.entries(test).filter(([, v]) => v !== undefined)),
    condition: pick(["clear", "clear", "clear", "cloudy", "green"] as const),
  };
}

describe("every plan, for 1,000 random tests", () => {
  const next = random(20261215);
  const cases = Array.from({ length: 1_000 }, () => randomRequest(next));
  const plans = cases.map((request) => ({ request, plan: planTreatment(request) }));

  it("produces plans (not just retest stops) for most tests", () => {
    expect(plans.filter(({ plan }) => plan.stop?.kind !== "retest").length).toBeGreaterThan(700);
  });

  it("every amount is a finite, positive, measurable number", () => {
    for (const { plan } of plans) {
      for (const step of adds(plan)) {
        expect(Number.isFinite(step.amount!.value)).toBe(true);
        expect(step.amount!.value).toBeGreaterThan(0);
      }
      for (const value of Object.values(plan.projected)) expect(Number.isFinite(value)).toBe(true);
    }
  });

  it("every add step has a wait after it", () => {
    for (const { plan } of plans) for (const step of adds(plan)) expect(step.waitMinutes).toBeGreaterThan(0);
  });

  it("acid and chlorine are at least 5 minutes apart, chlorine poured at the other end", () => {
    for (const { plan } of plans) {
      plan.steps.forEach((step, i) => {
        if (step.chemical !== "chlorine") return;
        const before = plan.steps.slice(0, i);
        const lastAcid = before.map((s) => s.chemical).lastIndexOf("acid");
        if (lastAcid === -1) return;
        const waited = before.slice(lastAcid).reduce((sum, s) => sum + s.waitMinutes, 0);
        expect(waited).toBeGreaterThanOrEqual(PLAN_LIMITS.acidChlorineMinutes);
        expect(step.how).toMatch(/other end of the pool/);
      });
    }
  });

  it("no dose exceeds its staging limit", () => {
    const eps = 1e-9;
    for (const { plan } of plans) {
      for (const step of adds(plan)) {
        const { from, to } = step.change!;
        if (step.chemical === "acid" && step.fixes === "pH") expect(from - to).toBeLessThanOrEqual(PLAN_LIMITS.acidPhDrop + eps);
        if (step.chemical === "sodaAsh") expect(to - from).toBeLessThanOrEqual(PLAN_LIMITS.sodaAshPhRise + eps);
        if (step.chemical === "bakingSoda") expect(to - from).toBeLessThanOrEqual(PLAN_LIMITS.bakingSodaPpm + eps);
        if (step.chemical === "calcium") expect(to - from).toBeLessThanOrEqual(PLAN_LIMITS.calciumPpm + eps);
      }
    }
  });

  it("every step moves its reading the right way", () => {
    for (const { plan } of plans) {
      for (const step of plan.steps) {
        if (!step.change) continue;
        const { from, to } = step.change;
        if (step.chemical === "acid" || step.action === "drain") expect(to).toBeLessThan(from);
        else expect(to).toBeGreaterThan(from);
      }
    }
  });

  it("drains never take more than a third, or more than 12 inches from vinyl", () => {
    for (const { request, plan } of plans) {
      for (const step of plan.steps.filter((s) => s.action === "drain")) {
        expect(step.drain!.gallons).toBeLessThanOrEqual(Math.ceil(request.pool.gallons / 3));
        if (request.pool.surface === "vinyl" && step.drain!.inches !== undefined) {
          expect(step.drain!.inches).toBeLessThanOrEqual(12);
        }
      }
    }
  });

  it("never adds stabilizer above its target, or chlorine above the shock level", () => {
    for (const { plan } of plans) {
      for (const step of find(plan, "stabilizer")) expect(step.change!.to).toBeLessThanOrEqual(80);
      if (plan.stop?.kind === "dontSwim") expect(find(plan, "chlorine")).toHaveLength(0);
    }
  });
});

// ── Units: every number a person reads comes with its unit (docs/DESIGN.md §11) ──

describe("every number in the plan's words carries its unit", () => {
  it("the don't-swim stop", () => {
    // Stabilizer 40 → shock level 40% = 16 ppm, ideal top 15% = 6 ppm.
    const plan = planTreatment({ pool: POOL, test: { ...GOOD, freeChlorine: 25 } });
    expect(plan.stop?.reason).toBe(
      "Free chlorine is 25 ppm, above the 16 ppm shock level for this stabilizer. Don't swim, and don't add chlorine, until it drops below 6 ppm.",
    );
  });

  it("the retest stop names the reading's unit", () => {
    const ppm = planTreatment({ pool: POOL, test: { ...GOOD, freeChlorine: -2 } });
    expect(ppm.stop?.reason).toBe("The free chlorine reading of -2 ppm isn't possible in a pool. Retest it.");
    const temperature = planTreatment({ pool: POOL, test: { ...GOOD, temperatureF: 20 } });
    expect(temperature.stop?.reason).toContain("of 20 °F isn't possible");
  });

  it("the shock-level retest for a green pool", () => {
    const plan = planTreatment({ pool: POOL, condition: "green", test: { ...GOOD, freeChlorine: 0 } });
    const retest = plan.steps.find((s) => s.action === "retest");
    expect(retest?.reason).toContain("bring it back to 16 ppm each time");
  });

  it("the notes on readings left alone", () => {
    const plan = planTreatment({
      pool: POOL,
      // Acceptable but not ideal: left alone, with a note. Alkalinity ideal 80–120, stabilizer 30–50.
      test: { ...GOOD, totalAlkalinity: 140, cyanuricAcid: 70 },
    });
    expect(plan.notes.length).toBe(2);
    for (const note of plan.notes) expect(note).toMatch(/ is OK at \d+ ppm, though \d+–\d+ ppm is ideal\./);
  });
});
