import type { Range } from "@poolsmith/chem";

/** A range as a person reads it, with its unit: "7.4–7.6 pH", "80–120 ppm", "−0.3 to 0.3". */
export function idealText(range: Range): string {
  const n = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const span =
    range.idealMin < 0
      ? `${n(range.idealMin).replace("-", "−")} to ${n(range.idealMax)}`
      : `${n(range.idealMin)}–${n(range.idealMax)}`;
  return range.unit === "ppm" ? `${span} ppm` : range.unit === "pH" ? `${span} pH` : span;
}
