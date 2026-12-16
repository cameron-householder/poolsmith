import type { Mass, Volume } from "./units.js";

/*
 * Amounts a person can actually measure at a pool. The engine computes exact doses; a plan
 * shows them rounded to what a measuring cup, a jug or a bathroom scale can do:
 *
 *   liquids   under a quart → whole fluid ounces
 *             a quart up to a gallon → quarter quarts
 *             a gallon or more → quarter gallons
 *   dry       under a pound → whole ounces
 *             1 to 20 pounds → tenths of a pound
 *             20 pounds or more → whole pounds
 *
 * Rounding is to the nearest step, so a dose can move by at most half a step: half an
 * ounce, an eighth of a quart, a twentieth of a pound. Each is well inside how evenly a pool
 * mixes and how precisely a home test kit reads.
 */

export type MeasureUnit = "fl oz" | "qt" | "gal" | "oz" | "lb";

export interface Measured {
  value: number;
  unit: MeasureUnit;
}

const FLUID_OUNCES_PER_QUART = 32;
const FLUID_OUNCES_PER_GALLON = 128;
const OUNCES_PER_POUND = 16;

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/** A liquid dose in the unit and precision a person would pour it. */
export function measureVolume(volume: Volume): Measured {
  const fluidOunces = volume.fluidOunces;
  const wholeOunces = Math.round(fluidOunces);
  if (wholeOunces < FLUID_OUNCES_PER_QUART) return { value: wholeOunces, unit: "fl oz" };
  const quarts = roundTo(fluidOunces / FLUID_OUNCES_PER_QUART, 0.25);
  if (quarts < FLUID_OUNCES_PER_GALLON / FLUID_OUNCES_PER_QUART) return { value: quarts, unit: "qt" };
  return { value: roundTo(fluidOunces / FLUID_OUNCES_PER_GALLON, 0.25), unit: "gal" };
}

/** A dry dose in the unit and precision a person would weigh it. */
export function measureMass(mass: Mass): Measured {
  const wholeOunces = Math.round(mass.ounces);
  if (wholeOunces < OUNCES_PER_POUND) return { value: wholeOunces, unit: "oz" };
  const tenths = roundTo(mass.pounds, 0.1);
  if (tenths < 20) return { value: Number(tenths.toFixed(1)), unit: "lb" };
  return { value: Math.round(mass.pounds), unit: "lb" };
}

/** "14 fl oz", "1.5 qt", "7 lb". */
export function formatMeasured({ value, unit }: Measured): string {
  return `${Number(value.toFixed(2))} ${unit}`;
}
