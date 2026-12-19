import {
  ACID_PRODUCTS,
  CHLORINE_PRODUCTS,
  formatMeasured,
  planTreatment,
  surfaceAreaSqFt,
  type WaterReadings,
} from "@poolsmith/chem";
import { z } from "zod";
import pkg from "../../../package.json";
import { volumeOf, type PoolRecord } from "./model";
import { SPEC_BY_KEY, type ReadingKey, type Readings } from "./readings";

/**
 * Treatment plans: made in the browser from the engine, saved with the test exactly as they were
 * shown (docs/decisions/0004-database-and-sign-in.md, decision 5), and read back unchanged.
 */

/** The engine version this build uses: the exact version the app depends on. */
export const ENGINE_VERSION: string = pkg.dependencies["@poolsmith/chem"];

export type Condition = "clear" | "cloudy" | "green";

export const CONDITIONS: { value: Condition; label: string; description: string }[] = [
  { value: "clear", label: "Clear", description: "You can see the bottom clearly" },
  { value: "cloudy", label: "Cloudy", description: "Hazy or milky" },
  { value: "green", label: "Green", description: "Any green tint, or algae" },
];

// ── What is stored ──────────────────────────────────────────────────────────

const number = z.number().finite();
const reading = z.enum([
  "freeChlorine",
  "pH",
  "totalAlkalinity",
  "calciumHardness",
  "cyanuricAcid",
  "salt",
  "saturationIndex",
]);

const stepSchema = z.object({
  action: z.enum(["add", "drain", "aerate", "brush", "wait", "retest"]),
  fixes: reading.optional(),
  chemical: z
    .enum(["acid", "sodaAsh", "bakingSoda", "calcium", "stabilizer", "salt", "chlorine"])
    .optional(),
  product: z.string().optional(),
  amount: z.object({ value: number, unit: z.enum(["fl oz", "qt", "gal", "oz", "lb"]) }).optional(),
  change: z.object({ from: number, to: number }).optional(),
  drain: z.object({ gallons: number, inches: number.optional() }).optional(),
  reason: z.string(),
  how: z.string().optional(),
  waitMinutes: number,
  warning: z.string().optional(),
  part: z.object({ n: number, of: number }).optional(),
});

export const storedPlanSchema = z.object({
  /** What the plan was worked out from, so it can say so. */
  assumptions: z.object({
    condition: z.enum(["clear", "cloudy", "green"]),
    chlorineProduct: z.string(),
    acidProduct: z.string(),
    gallons: number,
  }),
  plan: z.object({
    steps: z.array(stepSchema),
    projected: z.object({
      freeChlorine: number.optional(),
      pH: number.optional(),
      totalAlkalinity: number.optional(),
      calciumHardness: number.optional(),
      cyanuricAcid: number.optional(),
      salt: number.optional(),
      temperatureF: number.optional(),
      totalDissolvedSolids: number.optional(),
    }),
    stop: z
      .object({ kind: z.enum(["retest", "dontSwim", "callAPro"]), reason: z.string() })
      .optional(),
    notes: z.array(z.string()),
    offerPro: z.string().optional(),
  }),
});

export type StoredPlan = z.infer<typeof storedPlanSchema>;
export type PlanStep = StoredPlan["plan"]["steps"][number];

/** A stored plan, or null if what was stored doesn't fit (stored data is untrusted input). */
export function parsePlan(input: unknown): StoredPlan | null {
  if (input === null || input === undefined) return null;
  const parsed = storedPlanSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

// ── Making one ──────────────────────────────────────────────────────────────

/**
 * The plan for one test. The products are the engine's defaults for now (the most common ones),
 * and the plan records which, so it can tell the person what it assumed.
 */
export function makePlan(pool: PoolRecord, readings: Readings, condition: Condition): StoredPlan {
  const gallons = volumeOf(pool);
  const plan = planTreatment({
    pool: {
      surface: pool.surface,
      sanitizer: pool.sanitizer,
      gallons,
      surfaceAreaSqFt: surfaceAreaSqFt(pool.outline),
    },
    test: readings as WaterReadings,
    condition,
  });
  return {
    assumptions: {
      condition,
      chlorineProduct: CHLORINE_PRODUCTS.liquid12_5.name,
      acidProduct: ACID_PRODUCTS.muriatic31_45.name,
      gallons,
    },
    plan,
  };
}

// ── Saying it in words ──────────────────────────────────────────────────────

/** A wait as a person says it: "5 minutes", "1 hour", "3 days". */
export function formatWait(minutes: number): string {
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (minutes < 60) return plural(Math.round(minutes), "minute");
  if (minutes % 1_440 === 0) return plural(minutes / 1_440, "day");
  if (minutes < 1_440 && minutes % 60 !== 0) {
    return `${plural(Math.floor(minutes / 60), "hour")} ${plural(minutes % 60, "minute")}`;
  }
  return plural(Math.round(minutes / 60), "hour");
}

const READING_NAMES: Record<string, { label: string; unit: string }> = {
  ...Object.fromEntries(
    (Object.keys(SPEC_BY_KEY) as ReadingKey[]).map((key) => [
      key,
      { label: SPEC_BY_KEY[key].label, unit: SPEC_BY_KEY[key].unit },
    ]),
  ),
  saturationIndex: { label: "Water balance", unit: "" },
};

export function readingLabel(key: string): string {
  return READING_NAMES[key]?.label ?? key;
}

/** "Free chlorine" → "free chlorine", but pH stays pH. */
function lowerFirst(text: string): string {
  return text === "pH" ? text : text.charAt(0).toLowerCase() + text.slice(1);
}

/** What a step is, in a few words. */
export function stepTitle(step: PlanStep): string {
  switch (step.action) {
    case "add":
      return `Add ${step.product ?? step.chemical ?? "product"}`;
    case "drain":
      return step.drain
        ? `Drain about ${Math.round(step.drain.gallons)} gallons`
        : "Drain some water";
    case "aerate":
      return "Aerate the water";
    case "brush":
      return "Brush the pool";
    case "wait":
      return "Wait";
    case "retest":
      return step.fixes ? `Retest ${lowerFirst(readingLabel(step.fixes))}` : "Retest";
  }
}

/** The measured amount: "16 fl oz", "1.5 qt". */
export function stepAmount(step: PlanStep): string | null {
  return step.amount ? formatMeasured(step.amount) : null;
}

/** What the step moves, with its unit: "pH 7.8 → 7.5", "Free chlorine 1.5 → 4.5 ppm". */
export function stepChange(step: PlanStep): string | null {
  if (!step.change || !step.fixes) return null;
  const { label, unit } = READING_NAMES[step.fixes] ?? { label: step.fixes, unit: "" };
  const trailing = unit && unit !== "pH" ? ` ${unit}` : "";
  return `${label} ${step.change.from} → ${step.change.to}${trailing}`;
}

/** The readings the plan expects, in the shape the results list takes. */
export function projectedReadings(plan: StoredPlan): Readings {
  const readings: Readings = {};
  for (const key of Object.keys(SPEC_BY_KEY) as ReadingKey[]) {
    const value = plan.plan.projected[key];
    if (value !== undefined) readings[key] = value;
  }
  return readings;
}

export function hasChemical(plan: StoredPlan, chemical: "acid" | "chlorine"): boolean {
  return plan.plan.steps.some((s) => s.action === "add" && s.chemical === chemical);
}
