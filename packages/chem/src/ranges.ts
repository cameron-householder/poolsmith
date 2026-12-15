import { saturationIndex } from "./lsi.js";
import { assertInRange } from "./validate.js";

/*
 * Target ranges for each reading, by the pool's surface and sanitizer.
 *
 * Every reading has two bands:
 *   - acceptable: outside it, something needs fixing;
 *   - ideal: where to aim when you do fix it.
 *
 * Sources, cited again beside each number:
 *   [ANSI-11]  ANSI/APSP/ICC-11, the US water-quality standard for pools. Written for public
 *              pools; used here for the outer limits, which hold for a backyard pool too.
 *   [Trade]    Pool-trade guidance for homeowners (test-kit makers, salt-cell makers, and the
 *              Trouble Free Pool method), for the ideal bands.
 *   [O'Brien]  The chlorine–cyanurate equilibrium (O'Brien, Morris and Matthews, 1974): how
 *              much of the free chlorine is active depends on the ratio of chlorine to
 *              stabilizer, not on the chlorine reading alone.
 */

export type Surface = "plaster" | "vinyl" | "fiberglass";
export type Sanitizer = "chlorine" | "salt";

export interface PoolProfile {
  surface: Surface;
  sanitizer: Sanitizer;
  /** Salt range from the cell's manual, ppm. Defaults to 2,700–3,400 with 3,200 ideal. */
  saltCell?: { min: number; max: number; ideal: number };
}

export interface Range {
  min: number;
  max: number;
  idealMin: number;
  idealMax: number;
  /** Where to aim when correcting: the middle of the ideal band, or the cell maker's figure. */
  target: number;
  unit: "ppm" | "pH" | "LSI";
}

export type Reading =
  | "freeChlorine"
  | "pH"
  | "totalAlkalinity"
  | "calciumHardness"
  | "cyanuricAcid"
  | "salt"
  | "saturationIndex";

export type Targets = Partial<Record<Reading, Range>> &
  Record<Exclude<Reading, "salt">, Range>;

function range(min: number, max: number, idealMin: number, idealMax: number, unit: Range["unit"], target?: number): Range {
  return { min, max, idealMin, idealMax, target: target ?? (idealMin + idealMax) / 2, unit };
}

// ── Free chlorine scales with stabilizer [O'Brien] ──────────────────────────
//
// Stabilizer holds most free chlorine in reserve, so the same reading is far weaker in a pool
// with more stabilizer. Pool-trade guidance [Trade] expresses the limits as a share of the
// stabilizer reading:
//   minimum      7.5% of CYA: below this, algae can start
//   ideal top    15% of CYA
//   shock level  40% of CYA: the level used to clear algae; above it, wait before swimming
// with floors so a pool with little or no stabilizer still keeps a working residual.

export const FC_MIN_SHARE_OF_CYA = 0.075;
export const FC_IDEAL_SHARE_OF_CYA = 0.15;
export const FC_SHOCK_SHARE_OF_CYA = 0.4;

/** Free chlorine range for this stabilizer reading. */
export function freeChlorineRange(cyanuricAcid: number): Range {
  assertInRange("cyanuricAcid", cyanuricAcid, { min: 0, max: 300 });
  const min = Math.max(1, FC_MIN_SHARE_OF_CYA * cyanuricAcid);
  const idealMax = Math.max(3, FC_IDEAL_SHARE_OF_CYA * cyanuricAcid);
  // [ANSI-11] caps public pools at 10 ppm; a backyard pool may go higher to shock.
  const max = Math.max(10, FC_SHOCK_SHARE_OF_CYA * cyanuricAcid);
  return range(round1(min), round1(max), round1(min), round1(idealMax), "ppm");
}

/** The level that clears algae at this stabilizer reading. */
export function shockLevel(cyanuricAcid: number): number {
  return freeChlorineRange(cyanuricAcid).max;
}

const DEFAULT_SALT_CELL = { min: 2_700, max: 3_400, ideal: 3_200 } as const; // [Trade] common cell manuals

/**
 * Target ranges for this pool. Free chlorine depends on the stabilizer reading, so pass it
 * (the stabilizer target is used when there is no reading yet).
 */
export function targetsFor(pool: PoolProfile, cyanuricAcid?: number): Targets {
  const salt = pool.sanitizer === "salt";
  const plaster = pool.surface === "plaster";

  // Stabilizer [ANSI-11]: at most 100. Ideal [Trade]: 30–50 for chlorine; 60–80 for salt,
  // because the cell makes chlorine slowly all day and needs more protection from the sun.
  const cya = salt ? range(30, 100, 60, 80, "ppm") : range(20, 100, 30, 50, "ppm");

  // Calcium [ANSI-11]: 150–1,000. Low calcium etches plaster, so plaster aims higher [Trade];
  // vinyl has nothing to etch, and fiberglass makers ask for moderate calcium to protect the
  // gelcoat. Check your pool's warranty: maker guidance varies.
  const calcium = plaster
    ? range(150, 1_000, 250, 450, "ppm")
    : pool.surface === "fiberglass"
      ? range(150, 1_000, 200, 400, "ppm")
      : range(0, 1_000, 150, 300, "ppm");

  // Water balance [Trade]: ±0.3 for plaster, which etches or scales on either side. Vinyl and
  // fiberglass tolerate more, but heaters and metal fittings still corrode below about −0.5.
  const lsi = plaster ? range(-0.3, 0.3, -0.3, 0.3, "LSI", 0) : range(-0.5, 0.5, -0.3, 0.3, "LSI", 0);

  const targets: Targets = {
    freeChlorine: freeChlorineRange(cyanuricAcid ?? cya.target),
    pH: range(7.2, 7.8, 7.4, 7.6, "pH"), // [ANSI-11] acceptable, [Trade] ideal
    // Alkalinity [ANSI-11]: 60–180. Ideal [Trade]: 80–120, lower for salt because the cell
    // pushes pH up and lower alkalinity slows that rise.
    totalAlkalinity: salt ? range(60, 180, 60, 80, "ppm") : range(60, 180, 80, 120, "ppm"),
    calciumHardness: calcium,
    cyanuricAcid: cya,
    saturationIndex: lsi,
  };

  if (salt) {
    const cell = pool.saltCell ?? DEFAULT_SALT_CELL;
    assertInRange("saltCell.min", cell.min, { min: 0, max: 10_000 });
    assertInRange("saltCell.max", cell.max, { min: cell.min, max: 10_000 });
    assertInRange("saltCell.ideal", cell.ideal, { min: cell.min, max: cell.max });
    // The cell's own range is the ideal; it shuts off or warns outside it, so it is also the limit.
    targets.salt = range(cell.min, cell.max, cell.min, cell.max, "ppm", cell.ideal);
  }
  return targets;
}

// ── Assessing a test ────────────────────────────────────────────────────────

export interface WaterReadings {
  freeChlorine?: number;
  pH?: number;
  totalAlkalinity?: number;
  calciumHardness?: number;
  cyanuricAcid?: number;
  salt?: number;
  /** Needed, with pH, alkalinity and calcium, for the water balance. */
  temperatureF?: number;
  totalDissolvedSolids?: number;
}

export type ReadingStatus = "low" | "ok" | "high";

export interface ReadingAssessment {
  reading: Reading;
  value: number;
  status: ReadingStatus;
  /** Inside the ideal band, not just the acceptable one. */
  ideal: boolean;
  /** How far outside the acceptable range, in the reading's unit. 0 when ok. */
  offBy: number;
  range: Range;
  /** One short line the app can show as is. */
  message: string;
}

const LABELS: Record<Reading, string> = {
  freeChlorine: "Free chlorine",
  pH: "pH",
  totalAlkalinity: "Alkalinity",
  calciumHardness: "Calcium",
  cyanuricAcid: "Stabilizer",
  salt: "Salt",
  saturationIndex: "Water balance",
};

/**
 * Compares each reading in a test with this pool's targets. Readings left out of the test are
 * left out of the result; water balance is included when pH, alkalinity, calcium and
 * temperature are all present.
 */
export function assessTest(pool: PoolProfile, test: WaterReadings): ReadingAssessment[] {
  const targets = targetsFor(pool, test.cyanuricAcid);
  const results: ReadingAssessment[] = [];
  const order: Reading[] = ["freeChlorine", "pH", "totalAlkalinity", "calciumHardness", "cyanuricAcid", "salt"];

  for (const reading of order) {
    const value = test[reading as keyof WaterReadings];
    const target = targets[reading];
    if (value === undefined || target === undefined) continue;
    assertInRange(reading, value, { min: 0, max: reading === "salt" ? 10_000 : 2_000 });
    results.push(assess(reading, value, target));
  }

  const { pH, totalAlkalinity, calciumHardness, temperatureF } = test;
  if (pH !== undefined && totalAlkalinity !== undefined && calciumHardness !== undefined && temperatureF !== undefined) {
    const { lsi } = saturationIndex({
      pH,
      totalAlkalinity,
      calciumHardness,
      temperatureF,
      ...(test.cyanuricAcid !== undefined && { cyanuricAcid: test.cyanuricAcid }),
      ...(test.totalDissolvedSolids !== undefined && { totalDissolvedSolids: test.totalDissolvedSolids }),
    });
    results.push(assess("saturationIndex", lsi, targets.saturationIndex));
  }
  return results;
}

function assess(reading: Reading, value: number, range: Range): ReadingAssessment {
  const status: ReadingStatus = value < range.min ? "low" : value > range.max ? "high" : "ok";
  const offBy = status === "low" ? range.min - value : status === "high" ? value - range.max : 0;
  const ideal = value >= range.idealMin && value <= range.idealMax;
  return { reading, value, status, ideal, offBy, range, message: messageFor(reading, value, status, ideal, range) };
}

function messageFor(reading: Reading, value: number, status: ReadingStatus, ideal: boolean, range: Range): string {
  const label = LABELS[reading];
  const band = bandText(range);
  if (reading === "saturationIndex") {
    if (status === "low") return `${label} is corrosive (${format(value, "LSI")}): it can etch surfaces and damage the heater.`;
    if (status === "high") return `${label} is scaling (${format(value, "LSI")}): expect cloudy water and scale.`;
  }
  if (status === "low") return `${label} is low at ${format(value, range.unit)}. Aim for ${band}.`;
  if (status === "high") return `${label} is high at ${format(value, range.unit)}. Aim for ${band}.`;
  if (!ideal) return `${label} is OK at ${format(value, range.unit)}; ${band} is ideal.`;
  return `${label} is good at ${format(value, range.unit)}.`;
}

function format(value: number, unit: Range["unit"]): string {
  if (unit === "pH") return value.toFixed(1);
  if (unit === "LSI") return (value > 0 ? "+" : value < 0 ? "−" : "") + Math.abs(value).toFixed(2);
  return `${trim(value)} ppm`;
}

/** "80–120 ppm", "7.4–7.6", "−0.30 to +0.30". */
function bandText(range: Range): string {
  if (range.unit === "LSI") return `${format(range.idealMin, "LSI")} to ${format(range.idealMax, "LSI")}`;
  const pair = `${trim(range.idealMin)}–${trim(range.idealMax)}`;
  return range.unit === "ppm" ? `${pair} ppm` : pair;
}

function trim(value: number): string {
  return String(Math.round(value * 10) / 10);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
