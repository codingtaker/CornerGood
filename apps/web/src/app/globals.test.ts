// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BACKGROUND_COLOR, DARK_BACKGROUND } from "@/lib/brand";

/*
 * The themes must stay readable and soft (ADR-067): every text colour at
 * 4.5:1 at least on what it sits on, in both themes; and a dark theme that
 * never uses pure black or pure white.
 */
const css = readFileSync(join(__dirname, "globals.css"), "utf8");

/** The --name: #hex variables of the first block opened by selector. */
function variables(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  const block = css.slice(open + 1, close);
  return Object.fromEntries(
    [...block.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})\b/g)].map((m) => [
      m[1],
      m[2],
    ]),
  );
}

const light = variables(":root {");
const dark = variables(':root[data-theme="dark"] {');
const system = variables(':root:not([data-theme="light"]) {');

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** [text, background]: every pair the screens use for words. */
const TEXT_PAIRS: [string, string][] = [
  ["foreground", "background"],
  ["foreground", "surface"],
  ["muted", "background"],
  ["muted", "surface"],
  ["accent", "background"],
  ["accent", "surface"],
  ["on-accent", "accent"],
  ["brown", "background"],
  ["brown", "surface"],
  ["brown", "cream"],
  ["ok", "ok-bg"],
  ["ok", "surface"],
  ["danger", "danger-bg"],
  ["danger", "surface"],
  ["on-danger", "danger"],
  ["warn", "warn-bg"],
  ["on-deep", "deep"],
  ["deep", "on-deep"],
];

describe.each([
  ["light", light],
  ["dark", dark],
])("%s theme", (_name, theme) => {
  it.each(TEXT_PAIRS)("%s on %s reads at 4.5:1 at least", (text, back) => {
    expect(theme[text], text).toBeDefined();
    expect(theme[back], back).toBeDefined();
    expect(contrast(theme[text], theme[back])).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the brown lines of the drawings visible on their disc", () => {
    // The drawings are not themed: their outline is the logo brown.
    expect(contrast("#542b1c", theme["art-disc"])).toBeGreaterThanOrEqual(3);
  });
});

describe("dark theme", () => {
  it("is the same whether chosen or asked by the phone", () => {
    expect(system).toEqual(dark);
  });

  it("is soft: no pure black, no pure white, no glaring text", () => {
    expect(dark.background).not.toBe("#000000");
    expect(luminance(dark.background)).toBeGreaterThan(0.005);
    expect(dark.foreground).not.toBe("#ffffff");
    // Light text, but not at full brightness.
    expect(luminance(dark.foreground)).toBeLessThan(0.85);
    // Text against the page: readable, below the harsh 21:1 of white on black.
    expect(contrast(dark.foreground, dark.background)).toBeLessThan(17);
    // The orange of the buttons is toned down from the light theme's.
    expect(luminance(dark.accent)).toBeLessThan(luminance("#f97316") + 0.15);
  });

  it("gives the browser bar the dark background", () => {
    expect(dark.background).toBe(DARK_BACKGROUND);
    expect(light.background).toBe(BACKGROUND_COLOR);
  });

  it("dims the light map tiles", () => {
    expect(css).toMatch(
      /:root\[data-theme="dark"\] \.maplibregl-canvas \{\s*filter: brightness\(0\.8\)/,
    );
  });
});
