import type { PoolProfile } from "@poolsmith/chem";
import {
  READING_SPECS,
  SPEC_BY_KEY,
  assessReadings,
  formatBalance,
  formatReading,
  type ReadingKey,
  type SavedTest,
} from "./readings";

/** What can be charted: each reading a person types, and the water balance worked out from them. */
export type ChartKey = ReadingKey | "saturationIndex";

export interface ChartOption {
  key: ChartKey;
  label: string;
  unit: string;
  /** How many saved tests have this reading. */
  count: number;
}

export interface SeriesPoint {
  /** Milliseconds since 1970, for the time axis. */
  t: number;
  value: number;
}

export interface Series {
  key: ChartKey;
  label: string;
  /** Shown on the axis. Water balance has no unit, so it says so. */
  unit: string;
  /** Oldest first, the order a line is drawn. */
  points: SeriesPoint[];
  /** The ideal range for the latest test that has this reading; null when there is no target. */
  band: { min: number; max: number } | null;
}

const BALANCE_LABEL = "Water balance";
const BALANCE_UNIT = "balance (0 is ideal)";

function valueOf(
  key: ChartKey,
  test: SavedTest,
  profile: PoolProfile,
  cache: Map<SavedTest, ReturnType<typeof assessReadings>>,
): number | undefined {
  if (key !== "saturationIndex") return test.readings[key];
  let assessment = cache.get(test);
  if (!assessment) {
    assessment = assessReadings(profile, test.readings);
    cache.set(test, assessment);
  }
  return assessment.results.find((r) => r.reading === "saturationIndex")?.value;
}

/** The readings that have at least one value, in the order they are asked, balance last. */
export function chartOptions(tests: SavedTest[], profile: PoolProfile): ChartOption[] {
  const cache = new Map<SavedTest, ReturnType<typeof assessReadings>>();
  const keys: ChartKey[] = [...READING_SPECS.map((s) => s.key), "saturationIndex"];
  return keys.flatMap((key) => {
    const count = tests.filter((t) => valueOf(key, t, profile, cache) !== undefined).length;
    if (count === 0) return [];
    return [
      key === "saturationIndex"
        ? { key, label: BALANCE_LABEL, unit: BALANCE_UNIT, count }
        : { key, label: SPEC_BY_KEY[key].label, unit: SPEC_BY_KEY[key].unit, count },
    ];
  });
}

/** One reading over time, with the ideal band the engine gave for the latest test that has it. */
export function seriesFor(key: ChartKey, tests: SavedTest[], profile: PoolProfile): Series {
  const cache = new Map<SavedTest, ReturnType<typeof assessReadings>>();
  const points = tests
    .flatMap((test) => {
      const value = valueOf(key, test, profile, cache);
      return value === undefined ? [] : [{ t: Date.parse(test.testedAt), value, test }];
    })
    .sort((a, b) => a.t - b.t);

  // The band comes from the newest test, because free chlorine's target moves with the stabilizer
  // and the newest reading is the one the person is working on.
  const newest = points.at(-1)?.test;
  const range = newest
    ? assessReadings(profile, newest.readings).results.find((r) => r.reading === key)?.range
    : undefined;

  const label = key === "saturationIndex" ? BALANCE_LABEL : SPEC_BY_KEY[key].label;
  const unit = key === "saturationIndex" ? BALANCE_UNIT : SPEC_BY_KEY[key].unit;
  return {
    key,
    label,
    unit,
    points: points.map(({ t, value }) => ({ t, value })),
    band: range ? { min: range.idealMin, max: range.idealMax } : null,
  };
}

/** A value as it reads on an axis or in a caption: "7.4 pH", "3 ppm", "−0.30". */
export function formatChartValue(key: ChartKey, value: number): string {
  if (key === "saturationIndex") return formatBalance(value);
  return formatReading(key, value);
}

/** The text a screen reader gets in place of the picture. */
export function describeSeries(series: Series): string {
  const { points, label } = series;
  if (points.length === 0) return `${label}: no readings yet.`;
  const last = points.at(-1)!;
  const first = points[0]!;
  const latest = formatChartValue(series.key, last.value);
  const band = series.band
    ? ` Ideal: ${formatChartValue(series.key, series.band.min)} to ${formatChartValue(series.key, series.band.max)}.`
    : "";
  if (points.length === 1) return `${label}: one reading so far, ${latest}.${band}`;
  const from = formatChartValue(series.key, first.value);
  return `${label} over ${points.length} tests: from ${from} to ${latest}.${band}`;
}
