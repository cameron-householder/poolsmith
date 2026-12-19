import { describe, expect, it } from "vitest";
import {
  READING_SPECS,
  assessReadings,
  formatReading,
  emptyTestForm,
  formatBalance,
  readingsSoFar,
  validateTestForm,
  type TestForm,
} from "./readings";
import { parseTests } from "./local-backend";
import { emptyForm, validateForm } from "./model";
import { makePlan } from "./plan";

function poolFixture() {
  const result = validateForm({
    ...emptyForm,
    name: "Pool",
    lengthFt: "30",
    widthFt: "15",
    constantFt: "5",
  });
  if (!result.ok) throw new Error("fixture");
  return result.pool;
}

const plasterChlorine = { surface: "plaster", sanitizer: "chlorine" } as const;
const form = (change: Partial<TestForm>): TestForm => ({ ...emptyTestForm, ...change });

describe("validateTestForm", () => {
  it("turns typed text into readings", () => {
    const result = validateTestForm(
      form({ pH: "7.4", freeChlorine: "3", totalAlkalinity: "90" }),
      false,
    );
    expect(result).toEqual({
      ok: true,
      readings: { pH: 7.4, freeChlorine: 3, totalAlkalinity: 90 },
    });
  });

  it("needs at least one reading, but any one will do", () => {
    const empty = validateTestForm(emptyTestForm, false);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.errors.form).toBe("Enter at least one reading from your test kit.");
    expect(validateTestForm(form({ pH: "7.6" }), false).ok).toBe(true);
  });

  it("trims spaces and accepts a leading-dot decimal", () => {
    const result = validateTestForm(form({ freeChlorine: " .5 " }), false);
    expect(result).toEqual({ ok: true, readings: { freeChlorine: 0.5 } });
  });

  it.each([
    ["pH", "5.9"],
    ["pH", "9.1"],
    ["freeChlorine", "101"],
    ["totalAlkalinity", "0"],
    ["totalAlkalinity", "501"],
    ["calciumHardness", "2001"],
    ["cyanuricAcid", "301"],
    ["temperatureF", "31"],
    ["temperatureF", "111"],
  ] as const)("refuses %s = %s, which the engine would refuse", (key, value) => {
    const result = validateTestForm(form({ [key]: value }), true);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[key]).toContain("between");
  });

  it.each([
    ["pH", "6"],
    ["pH", "9"],
    ["cyanuricAcid", "0"],
    ["temperatureF", "110"],
    ["salt", "10000"],
  ] as const)("accepts the limit itself: %s = %s", (key, value) => {
    expect(validateTestForm(form({ [key]: value }), true).ok).toBe(true);
  });

  it.each(["abc", "7,4", "-1", "1e2", "7.4.1"])("refuses %s as a number", (text) => {
    expect(validateTestForm(form({ pH: text }), false).ok).toBe(false);
  });

  it("asks for whole numbers where kits report them, decimals where they don't", () => {
    const whole = validateTestForm(form({ totalAlkalinity: "90.5" }), false);
    expect(whole.ok).toBe(false);
    if (!whole.ok) expect(whole.errors.totalAlkalinity).toContain("whole number");
    expect(validateTestForm(form({ freeChlorine: "1.5", pH: "7.45" }), false).ok).toBe(true);
  });

  it("says what is wrong for a pH outside what can be advised", () => {
    const result = validateTestForm(form({ pH: "5.5" }), false);
    if (result.ok) throw new Error("should be refused");
    expect(result.errors.pH).toBe(
      "pH should be between 6 and 9. Retest to check. A reading outside that needs a pool pro.",
    );
  });

  it("asks for salt only on a salt-system pool", () => {
    expect(validateTestForm(form({ salt: "3200" }), true)).toEqual({
      ok: true,
      readings: { salt: 3200 },
    });
    // On a chlorine pool the salt box isn't there, so anything typed in it is ignored.
    const ignored = validateTestForm(form({ salt: "3200", pH: "7.5" }), false);
    expect(ignored).toEqual({ ok: true, readings: { pH: 7.5 } });
  });

  it("names every wrong field at once", () => {
    const result = validateTestForm(form({ pH: "12", totalAlkalinity: "x" }), false);
    if (result.ok) throw new Error("should be refused");
    expect(Object.keys(result.errors).sort()).toEqual(["pH", "totalAlkalinity"]);
  });
});

// docs/DESIGN.md §8 names exactly these two as decimal readings. If this list changes, change that
// line too.
describe("which readings take decimals", () => {
  it("is pH and free chlorine only", () => {
    const decimal = READING_SPECS.filter((s) => !s.whole).map((s) => s.key);
    expect(decimal).toEqual(["pH", "freeChlorine"]);
  });
});

describe("readingsSoFar", () => {
  it("keeps the valid readings and skips blank or wrong ones", () => {
    expect(
      readingsSoFar(form({ pH: "7.4", freeChlorine: "abc", totalAlkalinity: "" }), false),
    ).toEqual({ pH: 7.4 });
  });
});

describe("assessReadings", () => {
  // Plaster pool on chlorine: pH acceptable 7.2–7.8, ideal 7.4–7.6; alkalinity ideal 80–120 ppm;
  // free chlorine (stabilizer unknown, so the stabilizer target of 40) ideal 3–6 ppm.
  it("marks a low pH low, with the engine's plain-words line", () => {
    const { results } = assessReadings(plasterChlorine, {
      pH: 7.0,
      freeChlorine: 3,
      totalAlkalinity: 90,
    });
    const byReading = Object.fromEntries(results.map((r) => [r.reading, r]));
    expect(byReading.pH).toMatchObject({
      status: "low",
      ideal: false,
      message: "pH is low at 7.0. Aim for 7.4–7.6.",
    });
    expect(byReading.freeChlorine).toMatchObject({ status: "ok", ideal: true });
    expect(byReading.totalAlkalinity).toMatchObject({ status: "ok", ideal: true });
  });

  it("separates 'in range' from 'ideal'", () => {
    const { results } = assessReadings(plasterChlorine, { pH: 7.7 });
    expect(results[0]).toMatchObject({ status: "ok", ideal: false });
  });

  it("works out the water balance when pH, alkalinity, calcium and temperature are in", () => {
    const { results, balanceNote } = assessReadings(plasterChlorine, {
      pH: 7.5,
      totalAlkalinity: 90,
      calciumHardness: 300,
      temperatureF: 80,
    });
    const balance = results.find((r) => r.reading === "saturationIndex");
    expect(balanceNote).toBeUndefined();
    expect(balance?.status).toBe("ok");
    expect(formatBalance(balance!.value)).toBe("−0.02");
  });

  it("explains instead of failing when the stabilizer reading contradicts the alkalinity", () => {
    // 100 ppm stabilizer would account for more than the whole 20 ppm of alkalinity.
    const { results, balanceNote } = assessReadings(plasterChlorine, {
      pH: 7.5,
      totalAlkalinity: 20,
      calciumHardness: 300,
      temperatureF: 80,
      cyanuricAcid: 100,
    });
    expect(balanceNote).toContain("one of the two readings is likely wrong");
    expect(results.map((r) => r.reading)).toEqual([
      "pH",
      "totalAlkalinity",
      "calciumHardness",
      "cyanuricAcid",
    ]);
  });

  it("uses the stabilizer reading for the free chlorine target", () => {
    // 80 ppm stabilizer: minimum 7.5% = 6 ppm, so 3 ppm is low.
    const { results } = assessReadings(plasterChlorine, { freeChlorine: 3, cyanuricAcid: 80 });
    expect(results.find((r) => r.reading === "freeChlorine")?.status).toBe("low");
  });
});

describe("formatBalance", () => {
  it.each([
    [0.123, "+0.12"],
    [-0.3, "−0.30"],
    [0, "0.00"],
  ])("%s is %s", (value, text) => expect(formatBalance(value)).toBe(text));
});

describe("saved tests in browser storage", () => {
  const good = { testedAt: "2026-12-19T18:00:00.000Z", readings: { pH: 7.4 } };

  it("reads saved tests back", () => {
    expect(parseTests(JSON.stringify([good]))).toEqual([
      { id: null, ...good, plan: null, engineVersion: null },
    ]);
    expect(parseTests(null)).toEqual([]);
  });

  it("keeps a saved plan with its test, and drops a plan that no longer fits without losing the test", () => {
    const plan = makePlan(poolFixture(), { pH: 7.8 }, "clear");
    const kept = parseTests(JSON.stringify([{ ...good, plan, engineVersion: "0.2.1" }]));
    expect(kept[0]).toMatchObject({ plan, engineVersion: "0.2.1" });

    const dropped = parseTests(JSON.stringify([{ ...good, plan: { steps: "nonsense" } }]));
    expect(dropped).toHaveLength(1);
    expect(dropped[0]!.plan).toBeNull();
  });

  it.each([
    ["not json", "{nope"],
    ["not a list", JSON.stringify({ a: 1 })],
  ])("treats %s as no tests", (_label, raw) => expect(parseTests(raw)).toEqual([]));

  it("skips entries that don't fit and keeps the rest", () => {
    const raw = JSON.stringify([
      { testedAt: "yesterday-ish", readings: { pH: 7.4 } },
      { testedAt: good.testedAt, readings: { pH: "high" } },
      { testedAt: good.testedAt, readings: {} },
      good,
    ]);
    expect(parseTests(raw)).toEqual([{ id: null, ...good, plan: null, engineVersion: null }]);
  });
});

describe("formatReading", () => {
  it.each([
    ["pH", 7, "7.0 pH"],
    ["pH", 7.45, "7.45 pH"],
    ["freeChlorine", 3, "3 ppm"],
    ["temperatureF", 80, "80 °F"],
  ] as const)("%s %s reads %s", (key, value, text) => expect(formatReading(key, value)).toBe(text));
});
