import { describe, expect, it } from "vitest";
import { formatMeasured, massFromGrams, measureMass, measureVolume, volumeFromMilliliters } from "../src/index.js";

const floz = (n: number) => volumeFromMilliliters(n * 29.5735295625);
const oz = (n: number) => massFromGrams(n * 28.349523125);
const lb = (n: number) => massFromGrams(n * 453.59237);

describe("measureVolume", () => {
  it("whole fluid ounces under a quart", () => {
    expect(measureVolume(floz(14.2))).toEqual({ value: 14, unit: "fl oz" });
    expect(measureVolume(floz(6.4))).toEqual({ value: 6, unit: "fl oz" });
    expect(measureVolume(floz(0.4))).toEqual({ value: 0, unit: "fl oz" });
  });

  it("quarter quarts from a quart to a gallon, including a dose that rounds up to a quart", () => {
    expect(measureVolume(floz(31.6))).toEqual({ value: 1, unit: "qt" });
    expect(measureVolume(floz(46.1))).toEqual({ value: 1.5, unit: "qt" });
    expect(measureVolume(floz(103.7))).toEqual({ value: 3.25, unit: "qt" });
  });

  it("quarter gallons from a gallon up", () => {
    expect(measureVolume(floz(256))).toEqual({ value: 2, unit: "gal" });
    expect(measureVolume(floz(300))).toEqual({ value: 2.25, unit: "gal" });
  });
});

describe("measureMass", () => {
  it("whole ounces under a pound", () => {
    expect(measureMass(oz(12.53))).toEqual({ value: 13, unit: "oz" });
    expect(measureMass(oz(15.6))).toEqual({ value: 1, unit: "lb" });
  });

  it("tenths of a pound up to 20, whole pounds after", () => {
    expect(measureMass(lb(7.004))).toEqual({ value: 7, unit: "lb" });
    expect(measureMass(lb(4.17))).toEqual({ value: 4.2, unit: "lb" });
    expect(measureMass(lb(90.13))).toEqual({ value: 90, unit: "lb" });
  });

  it("never moves a dose by more than half a step", () => {
    for (let pounds = 0.05; pounds < 60; pounds += 0.37) {
      const m = measureMass(lb(pounds));
      const inPounds = m.unit === "oz" ? m.value / 16 : m.value;
      const step = m.unit === "oz" ? 1 / 16 : m.value < 20 ? 0.1 : 1;
      expect(Math.abs(inPounds - pounds)).toBeLessThanOrEqual(step / 2 + 1e-9);
    }
  });
});

describe("formatMeasured", () => {
  it("reads naturally", () => {
    expect(formatMeasured({ value: 1.5, unit: "qt" })).toBe("1.5 qt");
    expect(formatMeasured({ value: 7, unit: "lb" })).toBe("7 lb");
  });
});
