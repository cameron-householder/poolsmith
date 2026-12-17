// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

/** Reads the custom properties out of a block of CSS. */
function vars(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6});/gi)) out[m[1]!] = m[2]!;
  return out;
}

const darkStart = css.indexOf("prefers-color-scheme: dark");
const light = vars(css.slice(css.indexOf(":root"), darkStart));
const dark = { ...light, ...vars(css.slice(darkStart, css.indexOf("@theme"))) };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

// [foreground, background, minimum ratio]. 4.5 for text, 3 for graphics and input borders.
const text: [string, string][] = [
  ["ink", "bg"],
  ["ink", "surface"],
  ["ink", "sunken"],
  ["muted", "bg"],
  ["muted", "surface"],
  ["muted", "sunken"],
  ["primary", "bg"],
  ["primary", "surface"],
  ["primary-hover", "bg"],
  ["on-primary", "primary"],
  ["on-primary", "primary-hover"],
  ["good", "bg"],
  ["good", "surface"],
  ["caution", "bg"],
  ["caution", "surface"],
  ["danger", "bg"],
  ["danger", "surface"],
  ["info", "bg"],
  ["info", "surface"],
];
const graphics: [string, string][] = [
  ["border-input", "bg"],
  ["border-input", "surface"],
  ["accent", "bg"],
  ["accent", "surface"],
  ["chart-2", "surface"],
  ["chart-3", "surface"],
  ["chart-4", "surface"],
];

describe.each([
  ["light", light],
  ["dark", dark],
] as const)("%s theme contrast", (_name, theme) => {
  it("defines every token", () => {
    for (const [fg, bg] of [...text, ...graphics]) {
      expect(theme[fg], fg).toBeDefined();
      expect(theme[bg], bg).toBeDefined();
    }
  });
  it.each(text)("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(ratio(theme[fg]!, theme[bg]!)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(graphics)("%s on %s is at least 3:1", (fg, bg) => {
    expect(ratio(theme[fg]!, theme[bg]!)).toBeGreaterThanOrEqual(3);
  });
});
