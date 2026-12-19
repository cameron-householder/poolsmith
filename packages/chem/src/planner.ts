import { ACID_PRODUCTS, acidToLowerAlkalinity, acidToLowerPh, type AcidProduct } from "./acid.js";
import { phAfterBakingSoda, sodaAshToRaisePh } from "./base.js";
import { afterDrain, partialDrain } from "./dilution.js";
import {
  CHLORINE_PRODUCTS,
  bakingSodaForAlkalinity,
  calciumChlorideForHardness,
  chlorineDose,
  saltForSalinity,
  stabilizerForCya,
  type ChlorineProduct,
} from "./dosing.js";
import { cyanurateAlkalinity, saturationIndex } from "./lsi.js";
import { measureMass, measureVolume, type Measured } from "./measure.js";
import { freeChlorineRange, targetsFor, type PoolProfile, type Reading, type Targets, type WaterReadings } from "./ranges.js";
import { GALLONS_PER_CUBIC_FOOT } from "./units.js";
import { assertInRange } from "./validate.js";

/*
 * The treatment planner: from one water test, an ordered list of what to add, how much, and
 * how long to wait. The design and its reasons are in docs/decisions/0001-treatment-planner.md;
 * the decision numbers below refer to it.
 *
 * The planner keeps a running copy of the water (Decision 1), applies each step to it, and
 * plans the next step from the result, so every dose accounts for what came before it.
 */

// ── Types ───────────────────────────────────────────────────────────────────

export type Condition = "clear" | "cloudy" | "green";

export type Chemical = "acid" | "sodaAsh" | "bakingSoda" | "calcium" | "stabilizer" | "salt" | "chlorine";

export interface PlanRequest {
  pool: PoolProfile & { gallons: number; surfaceAreaSqFt?: number };
  test: WaterReadings;
  /** What the owner has on the shelf. Defaults: 12.5% liquid chlorine, 31.45% muriatic acid. */
  products?: { chlorine?: ChlorineProduct; acid?: AcidProduct };
  /** The fill water's own readings, ppm. Unknown values are treated as 0. */
  fillWater?: { calciumHardness?: number; totalAlkalinity?: number };
  /** What the owner sees. Defaults to "clear". */
  condition?: Condition;
}

export interface Step {
  action: "add" | "drain" | "aerate" | "brush" | "wait" | "retest";
  fixes?: Reading;
  /** For "add". */
  chemical?: Chemical;
  product?: string;
  amount?: Measured;
  /** The reading this step moves, before and after. */
  change?: { from: number; to: number };
  /** For "drain". */
  drain?: { gallons: number; inches?: number };
  /** Why, in one plain line. */
  reason: string;
  /** How to add it, in one plain line. */
  how?: string;
  /** Minutes to wait before the next step (or before the retest it describes), pump running. */
  waitMinutes: number;
  warning?: string;
  part?: { n: number; of: number };
}

export interface TreatmentPlan {
  steps: Step[];
  /** The readings the plan expects once every step is done. */
  projected: WaterReadings;
  stop?: { kind: "retest" | "dontSwim" | "callAPro"; reason: string };
  /** Readings left alone on purpose, and things to know. */
  notes: string[];
  /** Set when the owner can do this, but a local pro would save them days. */
  offerPro?: string;
}

// ── Limits (Decisions 5 and 6) ──────────────────────────────────────────────

export const PLAN_LIMITS = {
  /** Most pH an acid dose may lower at once. */
  acidPhDrop: 0.4,
  /** Most pH a soda ash dose may raise at once. */
  sodaAshPhRise: 0.2,
  /** Most alkalinity, ppm, one baking soda addition may add. */
  bakingSodaPpm: 30,
  /** Most calcium, ppm, one calcium chloride addition may add. */
  calciumPpm: 50,
  /** Most of the pool to drain in one go before it's a pro's job. */
  drainFraction: 1 / 3,
  /** Most a vinyl pool's level may drop, inches. */
  vinylDrainInches: 12,
  /** Least wait between acid and chlorine, minutes, poured at opposite ends. */
  acidChlorineMinutes: 5,
  /** Below this water temperature a low balance is noted, not treated. */
  coldWaterF: 70,
} as const;

const MINUTES = { hour: 60, sixHours: 360, day: 1_440, threeDays: 4_320 } as const;
const PH_IDEAL_CHOICES = [7.4, 7.5, 7.6] as const;

// ── The water as the plan goes ──────────────────────────────────────────────

interface Water {
  fc?: number;
  pH?: number;
  ta?: number;
  ch?: number;
  cya?: number;
  salt?: number;
  tempF?: number;
  tds: number;
}

function fromReadings(test: WaterReadings, pool: PoolProfile): Water {
  const water: Water = {
    tds: test.totalDissolvedSolids ?? (pool.sanitizer === "salt" ? (test.salt ?? 3_200) + 500 : 1_000),
  };
  if (test.freeChlorine !== undefined) water.fc = test.freeChlorine;
  if (test.pH !== undefined) water.pH = test.pH;
  if (test.totalAlkalinity !== undefined) water.ta = test.totalAlkalinity;
  if (test.calciumHardness !== undefined) water.ch = test.calciumHardness;
  if (test.cyanuricAcid !== undefined) water.cya = test.cyanuricAcid;
  if (test.salt !== undefined) water.salt = test.salt;
  if (test.temperatureF !== undefined) water.tempF = test.temperatureF;
  return water;
}

function toReadings(water: Water): WaterReadings {
  const readings: WaterReadings = { totalDissolvedSolids: round(water.tds, 0) };
  if (water.fc !== undefined) readings.freeChlorine = round(water.fc, 1);
  if (water.pH !== undefined) readings.pH = round(water.pH, 2);
  if (water.ta !== undefined) readings.totalAlkalinity = round(water.ta, 0);
  if (water.ch !== undefined) readings.calciumHardness = round(water.ch, 0);
  if (water.cya !== undefined) readings.cyanuricAcid = round(water.cya, 0);
  if (water.salt !== undefined) readings.salt = round(water.salt, 0);
  if (water.tempF !== undefined) readings.temperatureF = water.tempF;
  return readings;
}

function balance(water: Water, pH = water.pH): number | undefined {
  if (pH === undefined || water.ta === undefined || water.ch === undefined || water.tempF === undefined) return undefined;
  if (water.ch <= 0) return undefined;
  const carbonate = water.ta - cyanurateAlkalinity(water.cya ?? 0, pH);
  // With almost no carbonate alkalinity the index has no meaning; leave balance out.
  if (carbonate <= 1) return undefined;
  return saturationIndex({
    pH,
    totalAlkalinity: water.ta,
    calciumHardness: water.ch,
    temperatureF: water.tempF,
    cyanuricAcid: water.cya ?? 0,
    totalDissolvedSolids: water.tds,
  }).lsi;
}

// ── The planner ─────────────────────────────────────────────────────────────

/** Builds a treatment plan for one water test. See docs/decisions/0001-treatment-planner.md. */
export function planTreatment(request: PlanRequest): TreatmentPlan {
  const { pool, test, fillWater = {}, condition = "clear" } = request;
  assertInRange("gallons", pool.gallons, { min: 0, max: 1_000_000, exclusiveMin: true });
  if (pool.surfaceAreaSqFt !== undefined) {
    assertInRange("surfaceAreaSqFt", pool.surfaceAreaSqFt, { min: 0, max: 100_000, exclusiveMin: true });
  }
  const chlorine = request.products?.chlorine ?? CHLORINE_PRODUCTS.liquid12_5;
  const acid = request.products?.acid ?? ACID_PRODUCTS.muriatic31_45;

  const notes: string[] = [];
  const retestProblem = checkReadings(test);
  if (retestProblem) {
    return { steps: [], projected: toReadings(fromReadings(test, pool)), stop: { kind: "retest", reason: retestProblem }, notes };
  }

  const plan = new PlanBuilder(pool, fromReadings(test, pool), targetsFor(pool, test.cyanuricAcid), notes);
  plan.drain(fillWater);
  plan.alkalinity(acid);
  plan.pH(acid);
  plan.calcium();
  plan.stabilizer();
  plan.salt();
  plan.chlorine(chlorine, condition);
  plan.followUps();
  plan.leftAlone();
  return plan.result();
}

/** Readings that can't all be right. Returns the reason, or undefined when they're usable. */
/** The unit a checked reading is quoted in, with its leading space. */
function unitOf(name: keyof WaterReadings): string {
  return name === "temperatureF" ? " °F" : " ppm";
}

function checkReadings(test: WaterReadings): string | undefined {
  const checks: [keyof WaterReadings, number, number][] = [
    ["freeChlorine", 0, 50],
    ["totalAlkalinity", 0, 500],
    ["calciumHardness", 0, 2_000],
    ["cyanuricAcid", 0, 300],
    ["salt", 0, 10_000],
    ["temperatureF", 32, 110],
    ["totalDissolvedSolids", 1, 50_000],
  ];
  for (const [name, min, max] of checks) {
    const value = test[name];
    if (value === undefined) continue;
    if (!Number.isFinite(value) || value < min || value > max) {
      return `The ${label(name)} reading of ${value}${unitOf(name)} isn't possible in a pool. Retest it.`;
    }
  }
  if (test.pH !== undefined && (!Number.isFinite(test.pH) || test.pH < 6.8 || test.pH > 8.6)) {
    return `A pH of ${test.pH} is outside what a pool test reads reliably (6.8–8.6). Retest it.`;
  }
  if (test.totalAlkalinity === 0) return "Alkalinity of 0 isn't possible in a filled pool. Retest it.";
  if (test.pH !== undefined && test.totalAlkalinity !== undefined && test.cyanuricAcid !== undefined) {
    if (test.totalAlkalinity <= cyanurateAlkalinity(test.cyanuricAcid, test.pH)) {
      return "The stabilizer reading is too high for this alkalinity: one of the two is likely wrong. Retest both.";
    }
  }
  return undefined;
}

function label(name: keyof WaterReadings): string {
  const labels: Record<keyof WaterReadings, string> = {
    freeChlorine: "free chlorine",
    pH: "pH",
    totalAlkalinity: "alkalinity",
    calciumHardness: "calcium",
    cyanuricAcid: "stabilizer",
    salt: "salt",
    temperatureF: "water temperature",
    totalDissolvedSolids: "dissolved solids",
  };
  return labels[name];
}

class PlanBuilder {
  private readonly stepList: Step[] = [];
  /** Steps, with any dose too small to measure left out. */
  private readonly steps = {
    push: (...steps: Step[]) => {
      for (const step of steps) if (step.action !== "add" || (step.amount?.value ?? 0) > 0) this.stepList.push(step);
    },
    at: (index: number) => this.stepList.at(index),
    some: (test: (step: Step) => boolean) => this.stepList.some(test),
  };
  private readonly followUpSteps: Step[] = [];
  private stop: TreatmentPlan["stop"];
  private offerPro: string | undefined;
  private pHHandled = false;
  /** Set after a drain with unknown fill water: alkalinity and calcium are guesses until retested. */
  private fillUnknown = false;
  private readonly gallons: number;

  constructor(
    private readonly pool: PlanRequest["pool"],
    private readonly water: Water,
    private readonly targets: Targets,
    private readonly notes: string[],
  ) {
    this.gallons = pool.gallons;
  }

  // Step 2: drain when stabilizer, calcium or salt is too high.
  drain(fill: NonNullable<PlanRequest["fillWater"]>): void {
    const w = this.water;
    // "ideal" is where to aim; "inRange" is the least that gets it back under the limit, with
    // a 10% margin so the next test doesn't read high again.
    const wanted: { reading: Reading; current: number; ideal: number; inRange: number; fill: number }[] = [];
    const cya = this.targets.cyanuricAcid;
    if (w.cya !== undefined && w.cya > cya.max) {
      wanted.push({ reading: "cyanuricAcid", current: w.cya, ideal: cya.idealMax, inRange: cya.max * 0.9, fill: 0 });
    }
    const ch = this.targets.calciumHardness;
    if (w.ch !== undefined && w.ch > ch.max) {
      wanted.push({
        reading: "calciumHardness",
        current: w.ch,
        ideal: ch.idealMax,
        inRange: ch.max * 0.9,
        fill: fill.calciumHardness ?? 0,
      });
    }
    const salt = this.targets.salt;
    if (salt && w.salt !== undefined && w.salt > salt.max) {
      wanted.push({ reading: "salt", current: w.salt, ideal: salt.target, inRange: salt.max * 0.97, fill: 0 });
    }
    if (wanted.length === 0) return;

    let fraction = 0;
    let inRangeFraction = 0;
    let fixes: Reading = wanted[0]!.reading;
    for (const want of wanted) {
      if (want.inRange <= want.fill) {
        this.callAPro(
          `Your fill water is already too high in ${LABEL[want.reading].toLowerCase()} for draining to fix it. A pool pro can bring in water or treat it.`,
        );
        continue;
      }
      const toIdeal =
        want.ideal > want.fill
          ? partialDrain({ poolGallons: this.gallons, current: want.current, target: want.ideal, fillWater: want.fill }).fraction
          : 1;
      const toRange = partialDrain({ poolGallons: this.gallons, current: want.current, target: want.inRange, fillWater: want.fill }).fraction;
      if (toIdeal > fraction) {
        fraction = toIdeal;
        fixes = want.reading;
      }
      inRangeFraction = Math.max(inRangeFraction, toRange);
    }
    if (fraction === 0) return;

    let limit: number = PLAN_LIMITS.drainFraction;
    const area = this.pool.surfaceAreaSqFt;
    if (this.pool.surface === "vinyl" && area !== undefined) {
      const vinylLimit = ((PLAN_LIMITS.vinylDrainInches / 12) * area * GALLONS_PER_CUBIC_FOOT) / this.gallons;
      limit = Math.min(limit, vinylLimit);
    }
    if (inRangeFraction > limit) {
      this.callAPro(
        `Getting ${LABEL[fixes].toLowerCase()} back in range means replacing ${Math.round(inRangeFraction * 100)}% of the water. ` +
          "Draining that much is a job for a pool pro: plaster can crack and liners can shift when a pool is drained low.",
      );
    } else if (fraction > limit) {
      this.notes.push(
        `This drain brings ${LABEL[fixes].toLowerCase()} back in range. Repeat it in a few weeks to reach the ideal level.`,
      );
    }
    fraction = Math.min(fraction, limit);

    const gallons = fraction * this.gallons;
    const inches = area === undefined ? undefined : (gallons / GALLONS_PER_CUBIC_FOOT / area) * 12;
    const before = w[keyFor(fixes)]!;
    if (w.fc !== undefined) w.fc = afterDrain(w.fc, fraction);
    if (w.ta !== undefined) w.ta = afterDrain(w.ta, fraction, fill.totalAlkalinity ?? 0);
    if (w.ch !== undefined) w.ch = afterDrain(w.ch, fraction, fill.calciumHardness ?? 0);
    if (w.cya !== undefined) w.cya = afterDrain(w.cya, fraction);
    if (w.salt !== undefined) w.salt = afterDrain(w.salt, fraction);
    w.tds = afterDrain(w.tds, fraction, 300);

    this.steps.push({
      action: "drain",
      fixes,
      change: { from: before, to: round(w[keyFor(fixes)]!, 1) },
      drain: { gallons: Math.round(gallons), ...(inches !== undefined && { inches: Math.round(inches) }) },
      reason: `${LABEL[fixes]} is too high, and replacing water is the only way to lower it.`,
      how: "Drain, then refill with the hose. Never drain a pool completely.",
      waitMinutes: MINUTES.hour,
    });
    if (fill.totalAlkalinity === undefined || fill.calciumHardness === undefined) {
      this.fillUnknown = true;
      this.notes.push(
        "After refilling, retest alkalinity and calcium before adjusting them: hose water carries some of both, so this plan doesn't guess.",
      );
    }
    if (fixes === "cyanuricAcid") {
      this.notes.push(
        "If you use chlorine tablets or dichlor shock, switch to liquid chlorine: tablets and dichlor are what keep raising stabilizer.",
      );
    }
  }

  // Step 3: alkalinity before pH.
  alkalinity(acid: AcidProduct): void {
    const w = this.water;
    const range = this.targets.totalAlkalinity;
    if (w.ta === undefined || this.fillUnknown) return;

    if (w.ta < range.min) {
      const total = range.target - w.ta;
      const parts = Math.ceil(total / PLAN_LIMITS.bakingSodaPpm - 1e-9);
      const each = total / parts;
      for (let n = 1; n <= parts; n++) {
        const from: number = w.ta;
        const amount = measureMass(bakingSodaForAlkalinity(this.gallons, each));
        if (w.pH !== undefined) w.pH = phAfterBakingSoda(this.carbonateWater(), each);
        w.ta = from + each;
        this.steps.push({
          action: "add",
          fixes: "totalAlkalinity",
          chemical: "bakingSoda",
          product: "Baking soda (sodium bicarbonate)",
          amount,
          change: { from, to: w.ta },
          reason: `Alkalinity is low. It steadies pH, so it's fixed first.`,
          how: "Sprinkle it over the surface in front of a return, pump running.",
          waitMinutes: MINUTES.hour,
          ...(parts > 1 && { part: { n, of: parts } }),
        });
      }
      this.followUpSteps.push({
        action: "retest",
        fixes: "totalAlkalinity",
        reason: "Retest alkalinity and pH once the baking soda has mixed in.",
        waitMinutes: MINUTES.sixHours,
      });
      return;
    }

    if (w.ta > range.max) {
      // Decision 4: lower alkalinity by taking pH to 7.2 with acid, then aerating back up.
      if (w.pH !== undefined) {
        if (w.pH > 7.2) this.addAcid(acid, 7.2, "Alkalinity is high. Acid now, then aeration, lowers it without leaving pH low.");
        w.pH = this.targets.pH.target;
      } else {
        const drop = Math.min(w.ta - range.target, 20);
        const amount = acidToLowerAlkalinity(this.gallons, drop, acid);
        this.steps.push({
          action: "add",
          fixes: "totalAlkalinity",
          chemical: "acid",
          product: acid.name,
          amount: amount.volume ? measureVolume(amount.volume) : measureMass(amount.mass!),
          change: { from: w.ta, to: w.ta - drop },
          reason: "Alkalinity is high.",
          how: ACID_HOW,
          waitMinutes: PLAN_LIMITS.acidChlorineMinutes,
        });
        w.ta -= drop;
      }
      this.steps.push({
        action: "aerate",
        fixes: "pH",
        reason: "Aerating raises pH without raising alkalinity back up.",
        how: "Point the returns up at the surface, run any waterfall or fountain, until pH reads 7.5 again. Usually a day or two.",
        waitMinutes: MINUTES.day,
      });
      this.notes.push("Lowering alkalinity takes a few rounds of acid and aeration. Repeat until it's under 120.");
      this.pHHandled = true;
    }
  }

  // Step 4: pH.
  pH(acid: AcidProduct): void {
    const w = this.water;
    const range = this.targets.pH;
    if (this.pHHandled || w.pH === undefined) return;
    if (w.pH >= range.idealMin && w.pH <= range.idealMax) return;
    if (w.ta === undefined) {
      this.notes.push("pH needs adjusting, but an amount needs an alkalinity reading too. Test alkalinity.");
      return;
    }

    const target = this.pHTarget();
    if (w.pH > range.idealMax) {
      this.addAcid(acid, target, w.pH > range.max ? "pH is high: chlorine works poorly and scale can form." : "pH is above ideal.");
      return;
    }

    // pH below ideal.
    if (w.ta >= this.targets.totalAlkalinity.idealMax) {
      // Decision 4: soda ash would take alkalinity higher still; aeration raises pH alone.
      this.steps.push({
        action: "aerate",
        fixes: "pH",
        change: { from: w.pH, to: target },
        reason: "pH is low but alkalinity is already high, so aerating raises pH without adding more alkalinity.",
        how: "Point the returns up at the surface, run any waterfall or fountain. Retest tomorrow.",
        waitMinutes: MINUTES.day,
      });
      w.pH = target;
      return;
    }
    const parts = Math.ceil((target - w.pH) / PLAN_LIMITS.sodaAshPhRise - 1e-9);
    for (let n = 1; n <= parts; n++) {
      const from: number = w.pH;
      const to = Math.min(target, from + PLAN_LIMITS.sodaAshPhRise);
      const dose = sodaAshToRaisePh({ ...this.carbonateWater(), poolGallons: this.gallons, targetPh: to });
      const amount = measureMass(dose.mass);
      w.pH = to;
      w.ta = dose.totalAlkalinityAfter;
      if (amount.value === 0) continue;
      this.steps.push({
        action: "add",
        fixes: "pH",
        chemical: "sodaAsh",
        product: "Soda ash (pH increaser)",
        amount,
        change: { from, to },
        reason: w.pH < range.min ? "pH is low: the water can sting eyes and etch surfaces." : "pH is below ideal.",
        how: "Pre-dissolve in a bucket of pool water and pour in front of a return, pump running.",
        waitMinutes: MINUTES.hour,
        ...(parts > 1 && { part: { n, of: parts } }),
      });
    }
  }

  // Step 5: calcium, only from a calcium reading.
  calcium(): void {
    const w = this.water;
    const range = this.targets.calciumHardness;
    if (w.ch === undefined || this.fillUnknown) return;
    const lsi = balance(w);
    const cold = w.tempF !== undefined && w.tempF < PLAN_LIMITS.coldWaterF;
    const lowBalance = lsi !== undefined && lsi < this.targets.saturationIndex.min;
    const plasterNeedsMore = this.pool.surface === "plaster" && lowBalance && !cold && w.ch < range.target;
    if (w.ch >= range.min && !plasterNeedsMore) {
      if (lowBalance && cold) {
        this.notes.push("Water balance reads low, but the water is cold. Recheck it once the water warms up.");
      }
      return;
    }
    if (lsi !== undefined && lsi > this.targets.saturationIndex.max) {
      this.notes.push("Calcium is low, but the water is already scaling. Fix pH first and retest before adding calcium.");
      return;
    }
    const total = range.target - w.ch;
    if (total <= 0) return;
    const parts = Math.ceil(total / PLAN_LIMITS.calciumPpm - 1e-9);
    const each = total / parts;
    for (let n = 1; n <= parts; n++) {
      const from: number = w.ch;
      w.ch = from + each;
      this.steps.push({
        action: "add",
        fixes: "calciumHardness",
        chemical: "calcium",
        product: "Calcium chloride (calcium increaser)",
        amount: measureMass(calciumChlorideForHardness(this.gallons, each)),
        change: { from, to: w.ch },
        reason: this.pool.surface === "plaster" ? "Calcium is low: soft water etches plaster." : "Calcium is low.",
        how: "Dissolve in a bucket of pool water first: it gets hot. Pour slowly in front of a return.",
        waitMinutes: MINUTES.hour,
        warning: "Add the calcium to the water, never water to the calcium.",
        ...(parts > 1 && { part: { n, of: parts } }),
      });
    }
  }

  // Step 6: stabilizer, aimed at the lower quarter of the ideal band (Decision 2).
  stabilizer(): void {
    const w = this.water;
    const range = this.targets.cyanuricAcid;
    if (w.cya === undefined) {
      this.notes.push("Test stabilizer (CYA): the right chlorine level depends on it.");
      return;
    }
    if (w.cya >= range.min) return;
    const target = range.idealMin + (range.idealMax - range.idealMin) / 4;
    const from = w.cya;
    w.cya = target;
    this.steps.push({
      action: "add",
      fixes: "cyanuricAcid",
      chemical: "stabilizer",
      product: "Stabilizer (cyanuric acid)",
      amount: measureMass(stabilizerForCya(this.gallons, target - from)),
      change: { from, to: target },
      reason: "Stabilizer is low, so the sun burns off chlorine within hours.",
      how: "Put it in a skimmer sock or a bucket hung in front of a return. It dissolves over a few days.",
      waitMinutes: 15,
      warning: "Only draining removes stabilizer, so this aims low on purpose.",
    });
    this.followUpSteps.push({
      action: "retest",
      fixes: "cyanuricAcid",
      reason: "Retest stabilizer once it has dissolved. It reads low until then, so don't add more before.",
      waitMinutes: MINUTES.threeDays,
    });
  }

  // Step 7: salt.
  salt(): void {
    const w = this.water;
    const range = this.targets.salt;
    if (!range) return;
    if (w.salt === undefined) {
      this.notes.push("Test salt: the cell needs it in range to make chlorine.");
      return;
    }
    if (w.salt >= range.min) return;
    const from = w.salt;
    const dose = saltForSalinity(this.gallons, range.target - from);
    w.salt = range.target;
    w.tds += dose.adds.totalDissolvedSolidsPpm;
    this.steps.push({
      action: "add",
      fixes: "salt",
      chemical: "salt",
      product: "Pool salt",
      amount: measureMass(dose.mass),
      change: { from, to: range.target },
      reason: "Salt is low: the cell can't make chlorine below its range.",
      how: "Turn the cell off. Pour the salt around the shallow end and brush it until it dissolves.",
      waitMinutes: 15,
    });
    this.followUpSteps.push({
      action: "retest",
      fixes: "salt",
      reason: "Turn the cell back on after 24 hours, once the salt has dissolved, and check its salt reading.",
      waitMinutes: MINUTES.day,
    });
  }

  // Step 8: chlorine last, to the target for the stabilizer the plan ends with.
  chlorine(product: ChlorineProduct, condition: Condition): void {
    const w = this.water;
    const cya = w.cya ?? this.targets.cyanuricAcid.target;
    const range = freeChlorineRange(cya);
    const algae = condition === "green" || (condition === "cloudy" && (w.fc ?? 0) === 0);

    if (w.fc === undefined && !algae) {
      this.notes.push("Test free chlorine: it's the reading that keeps the pool safe to swim in.");
      return;
    }
    const fc = w.fc ?? 0;
    if (fc > range.max) {
      this.stop = {
        kind: "dontSwim",
        reason: `Free chlorine is ${round(fc, 1)} ppm, above the ${range.max} ppm shock level for this stabilizer. Don't swim, and don't add chlorine, until it drops below ${range.idealMax} ppm.`,
      };
      return;
    }

    const target = algae ? range.max : range.target;
    if (!algae && fc >= range.min) return;
    if (fc >= target) return;

    const dose = chlorineDose(this.gallons, target - fc, product);
    const amount = dose.volume ? measureVolume(dose.volume) : measureMass(dose.mass!);
    const afterAcid = this.steps.some((s) => s.chemical === "acid");
    const previous = this.steps.at(-1);
    if (previous?.chemical === "acid" && previous.waitMinutes < PLAN_LIMITS.acidChlorineMinutes) {
      previous.waitMinutes = PLAN_LIMITS.acidChlorineMinutes;
    }
    this.steps.push({
      action: "add",
      fixes: "freeChlorine",
      chemical: "chlorine",
      product: product.name,
      amount,
      change: { from: fc, to: target },
      reason: algae
        ? "The pool needs shocking: chlorine has to stay at shock level until the water is clear."
        : `Free chlorine is low for stabilizer at ${Math.round(cya)}.`,
      how: afterAcid
        ? "Pour slowly in front of a return, at the other end of the pool from where the acid went, pump running."
        : "Pour slowly in front of a return, pump running.",
      waitMinutes: 30,
      ...(product.kind === "liquid" && product.warning !== undefined && { warning: product.warning }),
    });
    w.fc = target;
    if (w.cya !== undefined) w.cya += dose.adds.cyaPpm;
    if (w.ch !== undefined) w.ch += dose.adds.calciumHardnessPpm;

    if (algae) {
      this.steps.push({
        action: "brush",
        reason: "Brushing breaks up algae so the chlorine can reach it.",
        how: "Brush the walls, steps and floor, then run the filter.",
        waitMinutes: MINUTES.hour * 4,
      });
      this.followUpSteps.push({
        action: "retest",
        fixes: "freeChlorine",
        reason: `Retest free chlorine morning and evening, and add chlorine to bring it back to ${range.max} ppm each time, until the water is clear and loses less than 1 ppm overnight.`,
        waitMinutes: MINUTES.hour * 4,
      });
      this.offerPro =
        "Clearing a green pool takes several days of holding chlorine at shock level. A local pool pro can do it for you.";
    }
  }

  followUps(): void {
    this.steps.push(...this.followUpSteps);
  }

  // Decision 2: acceptable-but-not-ideal readings that are left alone, with a note.
  leftAlone(): void {
    const w = this.water;
    const checks: [Reading, number | undefined][] = [
      ["totalAlkalinity", w.ta],
      ["calciumHardness", w.ch],
      ["cyanuricAcid", w.cya],
      ["salt", w.salt],
    ];
    for (const [reading, value] of checks) {
      if (this.fillUnknown && (reading === "totalAlkalinity" || reading === "calciumHardness")) continue;
      const range = this.targets[reading];
      if (value === undefined || !range) continue;
      if (value >= range.min && value <= range.max && (value < range.idealMin || value > range.idealMax)) {
        const why =
          reading === "cyanuricAcid" && value > range.idealMax
            ? "It comes down as water is replaced over the season; liquid chlorine keeps it from rising."
            : "Left alone: nudging it causes more swings than it fixes.";
        this.notes.push(`${LABEL[reading]} is OK at ${Math.round(value)} ppm, though ${range.idealMin}–${range.idealMax} ppm is ideal. ${why}`);
      }
    }
  }

  result(): TreatmentPlan {
    const projected = toReadings(this.water);
    if (this.fillUnknown) {
      // Guesses until the owner retests after refilling.
      delete projected.totalAlkalinity;
      delete projected.calciumHardness;
    }
    const plan: TreatmentPlan = { steps: this.stepList, projected, notes: this.notes };
    if (this.stop) plan.stop = this.stop;
    if (this.offerPro) plan.offerPro = this.offerPro;
    return plan;
  }

  // ── helpers ──

  private callAPro(reason: string): void {
    if (!this.stop || this.stop.kind !== "callAPro") this.stop = { kind: "callAPro", reason };
  }

  private carbonateWater() {
    const w = this.water;
    return { pH: w.pH!, totalAlkalinity: w.ta!, cyanuricAcid: w.cya ?? 0, totalDissolvedSolids: w.tds };
  }

  /** 7.5, unless balance is off and another ideal pH brings it closer to 0 (Decision 4). */
  private pHTarget(): number {
    const lsi = balance(this.water, 7.5);
    const band = this.targets.saturationIndex;
    if (lsi === undefined || (lsi >= band.idealMin && lsi <= band.idealMax)) return 7.5;
    let best = 7.5;
    let bestDistance = Math.abs(lsi);
    for (const pH of PH_IDEAL_CHOICES) {
      const candidate = balance(this.water, pH);
      if (candidate !== undefined && Math.abs(candidate) < bestDistance) {
        best = pH;
        bestDistance = Math.abs(candidate);
      }
    }
    return best;
  }

  /** Acid down to `target`, at most 0.4 pH per dose, with a retest between doses. */
  private addAcid(acid: AcidProduct, target: number, reason: string): void {
    const w = this.water;
    const parts = Math.ceil((w.pH! - target) / PLAN_LIMITS.acidPhDrop - 1e-9);
    for (let n = 1; n <= parts; n++) {
      const from: number = w.pH!;
      const to = Math.max(target, from - PLAN_LIMITS.acidPhDrop);
      const dose = acidToLowerPh({ ...this.carbonateWater(), poolGallons: this.gallons, targetPh: to }, acid);
      w.pH = to;
      w.ta = dose.totalAlkalinityAfter;
      this.steps.push({
        action: "add",
        fixes: "pH",
        chemical: "acid",
        product: acid.name,
        amount: dose.volume ? measureVolume(dose.volume) : measureMass(dose.mass!),
        change: { from, to },
        reason,
        how: ACID_HOW,
        waitMinutes: PLAN_LIMITS.acidChlorineMinutes,
        warning: "Never mix acid and chlorine, or pour them in the same spot.",
        ...(parts > 1 && { part: { n, of: parts } }),
      });
      if (n < parts) {
        this.steps.push({
          action: "retest",
          fixes: "pH",
          reason: "Let it mix, then retest pH before the next part. Stop early if it's already in range.",
          waitMinutes: 30,
        });
      }
    }
  }
}

const ACID_HOW = "Pour slowly in front of a return jet, pump running, away from the walls and steps.";

const LABEL: Record<Reading, string> = {
  freeChlorine: "Free chlorine",
  pH: "pH",
  totalAlkalinity: "Alkalinity",
  calciumHardness: "Calcium",
  cyanuricAcid: "Stabilizer",
  salt: "Salt",
  saturationIndex: "Water balance",
};

function keyFor(reading: Reading): "cya" | "ch" | "salt" {
  if (reading === "cyanuricAcid") return "cya";
  if (reading === "calciumHardness") return "ch";
  return "salt";
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}
