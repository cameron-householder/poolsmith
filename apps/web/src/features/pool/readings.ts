import {
  assessTest,
  type PoolProfile,
  type ReadingAssessment,
  type WaterReadings,
} from "@poolsmith/chem";
import { z } from "zod";
import type { StoredPlan } from "./plan";

/** The readings a homeowner types from a test kit. Any may be left out. */
export type ReadingKey =
  | "pH"
  | "freeChlorine"
  | "totalAlkalinity"
  | "cyanuricAcid"
  | "calciumHardness"
  | "temperatureF"
  | "salt";
export type Readings = Partial<Record<ReadingKey, number>>;

/** A test as saved. `id` is the database id; null when it lives only in this browser. */
export interface SavedTest {
  id: string | null;
  /** ISO 8601, UTC. */
  testedAt: string;
  readings: Readings;
  /** The plan shown for this test, as it was shown. Null for tests saved before plans existed. */
  plan: StoredPlan | null;
  /** The engine version that made the plan. */
  engineVersion: string | null;
}

export interface ReadingSpec {
  key: ReadingKey;
  label: string;
  unit: string;
  /** The range the engine and the database accept; outside it the reading is refused. */
  min: number;
  max: number;
  /** Test kits report this one in whole numbers (docs/DESIGN.md §8). */
  whole: boolean;
  /** Shown behind "More readings". */
  more: boolean;
  /** Only asked for salt-system pools. */
  saltOnly?: true;
  hint?: string;
}

/**
 * In the order they are asked. Limits are the engine's (lsi.ts, ranges.ts) and sit inside the
 * database's checks, so a reading accepted here can always be assessed and saved.
 */
export const READING_SPECS: ReadingSpec[] = [
  { key: "pH", label: "pH", unit: "pH", min: 6, max: 9, whole: false, more: false },
  {
    key: "freeChlorine",
    label: "Free chlorine",
    unit: "ppm",
    min: 0,
    max: 100,
    whole: false,
    more: false,
    hint: "The “FC” or “free” line on your kit, not total chlorine.",
  },
  {
    key: "totalAlkalinity",
    label: "Alkalinity",
    unit: "ppm",
    min: 1,
    max: 500,
    whole: true,
    more: false,
  },
  {
    key: "cyanuricAcid",
    label: "Stabilizer",
    unit: "ppm",
    min: 0,
    max: 300,
    whole: true,
    more: true,
    hint: "Also called CYA or conditioner.",
  },
  {
    key: "calciumHardness",
    label: "Calcium",
    unit: "ppm",
    min: 1,
    max: 2000,
    whole: true,
    more: true,
    hint: "Also called calcium hardness.",
  },
  {
    key: "temperatureF",
    label: "Water temperature",
    unit: "°F",
    min: 32,
    max: 110,
    whole: true,
    more: true,
  },
  {
    key: "salt",
    label: "Salt",
    unit: "ppm",
    min: 0,
    max: 10_000,
    whole: true,
    more: true,
    saltOnly: true,
  },
];

export const SPEC_BY_KEY = Object.fromEntries(READING_SPECS.map((s) => [s.key, s])) as Record<
  ReadingKey,
  ReadingSpec
>;

/** What the person has typed. */
export type TestForm = Record<ReadingKey, string>;

export const emptyTestForm: TestForm = {
  pH: "",
  freeChlorine: "",
  totalAlkalinity: "",
  cyanuricAcid: "",
  calciumHardness: "",
  temperatureF: "",
  salt: "",
};

/** The specs that apply to this pool. */
export function specsFor(isSaltPool: boolean): ReadingSpec[] {
  return READING_SPECS.filter((s) => !s.saltOnly || isSaltPool);
}

const DECIMAL = /^(\d+\.?\d*|\.\d+)$/;
const WHOLE = /^\d+$/;

function fieldError(spec: ReadingSpec, text: string): string | undefined {
  const t = text.trim();
  if (!WHOLE.test(t) && (spec.whole || !DECIMAL.test(t))) {
    return spec.whole
      ? `${spec.label} should be a whole number of ${spec.unit}, like 90.`
      : `${spec.label} should be a number, like 7.4.`;
  }
  const value = Number(t);
  if (value < spec.min || value > spec.max) {
    return spec.key === "pH"
      ? `pH should be between ${spec.min} and ${spec.max}. Retest to check. A reading outside that needs a pool pro.`
      : `${spec.label} should be between ${spec.min} and ${spec.max} ${spec.unit}.`;
  }
  return undefined;
}

export type TestFormResult =
  | { ok: true; readings: Readings }
  | { ok: false; errors: Partial<Record<ReadingKey | "form", string>> };

/** Checks every reading that was typed, and that at least one was. */
export function validateTestForm(form: TestForm, isSaltPool: boolean): TestFormResult {
  const errors: Partial<Record<ReadingKey | "form", string>> = {};
  const readings: Readings = {};
  for (const spec of specsFor(isSaltPool)) {
    const text = form[spec.key].trim();
    if (text === "") continue;
    const error = fieldError(spec, text);
    if (error) errors[spec.key] = error;
    else readings[spec.key] = Number(text);
  }
  if (Object.keys(errors).length === 0 && Object.keys(readings).length === 0) {
    errors.form = "Enter at least one reading from your test kit.";
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, readings };
}

/** The valid readings typed so far, ignoring any that are blank or wrong. For the live view. */
export function readingsSoFar(form: TestForm, isSaltPool: boolean): Readings {
  const readings: Readings = {};
  for (const spec of specsFor(isSaltPool)) {
    const text = form[spec.key].trim();
    if (text !== "" && !fieldError(spec, text)) readings[spec.key] = Number(text);
  }
  return readings;
}

// ── Assessing ───────────────────────────────────────────────────────────────

export interface Assessment {
  /** The engine's result for each reading that has a target, plus water balance. */
  results: ReadingAssessment[];
  /** Set when the water balance couldn't be worked out, with the reason in plain words. */
  balanceNote?: string;
}

/**
 * Compares readings with this pool's targets. Readings are checked first, so the engine's range
 * errors cannot happen here; the one it can still raise is for readings that contradict each other
 * (the stabilizer reading accounts for all of the alkalinity). That case shows the other results
 * and a note instead of failing.
 */
export function assessReadings(profile: PoolProfile, readings: Readings): Assessment {
  try {
    return { results: assessTest(profile, readings as WaterReadings) };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    const withoutBalance = { ...readings };
    delete withoutBalance.temperatureF;
    return {
      results: assessTest(profile, withoutBalance as WaterReadings),
      balanceNote: error.message,
    };
  }
}

// ── Reading back from storage ───────────────────────────────────────────────

const number = z.number().finite();
const readingsSchema = z.object({
  pH: number.optional(),
  freeChlorine: number.optional(),
  totalAlkalinity: number.optional(),
  cyanuricAcid: number.optional(),
  calciumHardness: number.optional(),
  temperatureF: number.optional(),
  salt: number.optional(),
});

export const savedTestSchema = z.object({
  testedAt: z.string().refine((s) => !Number.isNaN(Date.parse(s))),
  readings: readingsSchema,
});

/** Keeps only the readings that are present, so absent ones are absent, not undefined. */
export function cleanReadings(input: Partial<Record<ReadingKey, number | undefined>>): Readings {
  const readings: Readings = {};
  for (const { key } of READING_SPECS) {
    const value = input[key];
    if (value !== undefined) readings[key] = value;
  }
  return readings;
}

/** One reading as a person would say it: "7.4 pH", "3 ppm", "82 °F". */
export function formatReading(key: ReadingKey, value: number): string {
  const unit = SPEC_BY_KEY[key].unit;
  // pH is always shown with a decimal: 7.0, not 7.
  const text = key === "pH" && Number.isInteger(value) ? value.toFixed(1) : String(value);
  return `${text} ${unit}`;
}

/** Water balance with its sign: "+0.12", "−0.30". */
export function formatBalance(lsi: number): string {
  const sign = lsi > 0 ? "+" : lsi < 0 ? "−" : "";
  return `${sign}${Math.abs(lsi).toFixed(2)}`;
}
