import { describe, expect, it } from "vitest";
import { GUIDES, guideBySlug } from "./content";

const allText = (g: (typeof GUIDES)[number]) =>
  [
    g.title,
    g.summary,
    g.intro,
    g.oklahoma.text,
    ...g.sections.flatMap((s) => [s.heading, s.intro ?? "", ...s.items.map((i) => i.text)]),
  ].join("\n");

describe("the season guides", () => {
  it("are opening, summer and closing, each found by its slug", () => {
    expect(GUIDES.map((g) => g.slug)).toEqual(["opening", "summer", "closing"]);
    for (const g of GUIDES) expect(guideBySlug(g.slug)).toBe(g);
    expect(guideBySlug("winter")).toBeUndefined();
  });

  it("give every item an id that is unique in its guide, so a ticked box is remembered", () => {
    for (const g of GUIDES) {
      const ids = g.sections.flatMap((s) => s.items.map((i) => i.id));
      expect(new Set(ids).size, g.slug).toBe(ids.length);
      expect(
        ids.every((id) => /^[a-z][a-z0-9-]*$/.test(id)),
        g.slug,
      ).toBe(true);
      const sections = g.sections.map((s) => s.id);
      expect(new Set(sections).size, g.slug).toBe(sections.length);
    }
  });

  it("are short checklists: a few sections, each with a few items", () => {
    for (const g of GUIDES) {
      expect(g.sections.length, g.slug).toBeGreaterThanOrEqual(3);
      expect(g.sections.length, g.slug).toBeLessThanOrEqual(6);
      for (const s of g.sections) {
        expect(s.items.length, `${g.slug}/${s.id}`).toBeGreaterThanOrEqual(2);
        expect(s.items.length, `${g.slug}/${s.id}`).toBeLessThanOrEqual(8);
      }
    }
  });

  it("type no doses and no target numbers: the plan and the engine own those", () => {
    for (const g of GUIDES) {
      const text = allText(g);
      expect(text, g.slug).not.toMatch(
        /\b(ppm|fl\.? ?oz|oz|ounces?|pounds?|lbs?|gallons?|cups?|quarts?|qt)\b/i,
      );
      expect(text, g.slug).not.toMatch(/\bpH\s*\d/);
      expect(text, g.slug).not.toMatch(/\d+(\.\d+)?\s*(–|-|to)\s*\d+(\.\d+)?\s*(ppm|pH)/);
    }
  });

  it("never put acid and chlorine together: any step naming both says to keep them apart", () => {
    for (const g of GUIDES) {
      for (const s of g.sections) {
        for (const i of s.items) {
          const t = i.text.toLowerCase();
          if (t.includes("acid") && t.includes("chlorine")) {
            expect(t, `${g.slug}/${i.id}`).toMatch(/never|away|separate/);
          }
        }
      }
    }
  });

  it("tell people to follow the product label wherever chemicals are added", () => {
    for (const g of GUIDES) {
      const addsChemicals = g.sections.some((s) =>
        s.items.some((i) => /\bplan\b|winter chemical/i.test(i.text)),
      );
      if (addsChemicals) expect(allText(g), g.slug).toMatch(/label/i);
    }
  });

  it("say where in the Oklahoma year each applies", () => {
    for (const g of GUIDES) {
      expect(g.when.length).toBeGreaterThan(5);
      expect(g.oklahoma.title.length).toBeGreaterThan(0);
    }
  });
});
