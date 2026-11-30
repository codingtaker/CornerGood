// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { config as proxyConfig } from "@/proxy";
import {
  ACCENT,
  BACKGROUND_COLOR,
  BRAND_ORANGE,
  BROWN,
  THEME_COLOR,
} from "@/lib/brand";
import { ICON_FILES, decodePng } from "../../scripts/make-icons.mjs";
import manifest from "./manifest";

const web = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(web, path));

/** Width and height of a PNG, from its IHDR header. */
function pngSize(bytes: Buffer): [number, number] {
  expect(bytes.subarray(1, 4).toString("ascii")).toBe("PNG");
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

describe("web app manifest", () => {
  const m = manifest();

  it("describes an app a phone can install and open full screen", () => {
    expect(m.name).toContain("CornerGood");
    // Chrome shows short_name under the icon and cuts it past ~12 letters.
    expect(m.short_name).toBe("CornerGood");
    expect(m.short_name!.length).toBeLessThanOrEqual(12);
    expect(m.display).toBe("standalone");
    expect(m.lang).toBe("fr");
    expect(m.start_url).toBe("/");
    expect(m.scope).toBe("/");
    expect(m.id).toBe("/");
  });

  it("uses the colour of the site for the app bar", () => {
    expect(m.theme_color).toBe(THEME_COLOR);
    expect(m.background_color).toBe(BACKGROUND_COLOR);
    // The same values as the page itself.
    const css = read("src/app/globals.css").toString("utf8");
    expect(THEME_COLOR).toBe(BRAND_ORANGE);
    expect(css).toContain(`--brand: ${BRAND_ORANGE};`);
    expect(css).toContain(`--accent: ${ACCENT};`);
    expect(css).toContain(`--brown: ${BROWN};`);
    expect(css).toContain(`--background: ${BACKGROUND_COLOR};`);
  });

  it("keeps text readable: buttons and links in the darker orange, 4.5:1 at least", () => {
    // WCAG relative luminance and contrast ratio.
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    expect(contrast(ACCENT, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(BROWN, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    // Why the logo orange is kept off text.
    expect(contrast(BRAND_ORANGE, "#ffffff")).toBeLessThan(4.5);
  });

  it("opens on a public page, which the sign-in check never redirects", () => {
    // proxy.ts sends visitors without a session to /connexion; the installed
    // app must open on a page every visitor can see.
    for (const pattern of proxyConfig.matcher) {
      const prefix = pattern.replace("/:path*", "");
      expect(m.start_url!.startsWith(prefix)).toBe(false);
    }
  });

  it("gives the icons installation needs, files of the stated size", () => {
    const icons = m.icons ?? [];
    const any = icons.filter((i) => i.purpose === "any");
    // Chrome asks for 192 and 512 pixels to offer installation.
    expect(any.map((i) => i.sizes).sort()).toEqual(["192x192", "512x512"]);
    expect(icons.some((i) => i.purpose === "maskable")).toBe(true);

    for (const icon of icons) {
      expect(icon.type).toBe("image/png");
      const [w, h] = icon.sizes!.split("x").map(Number);
      expect(pngSize(read(join("public", icon.src)))).toEqual([w, h]);
    }
  });
});

/** RGBA of the pixel at (x, y), as fractions of the size. */
function pixelAt(path: string, fx: number, fy: number): number[] {
  const { size, pixels } = decodePng(read(path));
  const at =
    (Math.floor(fy * (size - 1)) * size + Math.floor(fx * (size - 1))) * 4;
  return [...pixels.subarray(at, at + 4)];
}

const isOrange = ([r, g, b, a]: number[]) =>
  a > 200 && r > 200 && g < 170 && b < 90;

describe("icon files", () => {
  it("are all there", () => {
    for (const path of ICON_FILES)
      expect(read(path).length, path).toBeGreaterThan(0);
  });

  it("show the orange pin of the logo", () => {
    for (const path of [
      "public/icons/icon-512.png",
      "public/icons/maskable-512.png",
      "src/app/apple-icon.png",
    ]) {
      // The left side of the pin's ring, at the height of its widest part.
      const { size, pixels } = decodePng(read(path));
      let orange = 0;
      for (let i = 0; i < size * size; i += 1) {
        if (isOrange([...pixels.subarray(i * 4, i * 4 + 4)])) orange += 1;
      }
      expect(orange / (size * size), path).toBeGreaterThan(0.1);
    }
  });

  it("keep the pin inside the part Android keeps of a maskable icon", () => {
    // Android may crop a maskable icon to a circle of 40% of its width around
    // the centre: outside it, only the white background.
    const { size, pixels } = decodePng(read("public/icons/maskable-512.png"));
    let outside = 0;
    const notWhite: string[] = [];
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) <= 0.4)
          continue;
        outside += 1;
        const at = (y * size + x) * 4;
        if (pixels.readUInt32BE(at) !== 0xffffffff) notWhite.push(`${x},${y}`);
      }
    }
    expect(outside).toBeGreaterThan(0);
    expect(notWhite.slice(0, 5)).toEqual([]);
  });

  it("are opaque for iPhone, transparent around the pin otherwise", () => {
    expect(pixelAt("src/app/apple-icon.png", 0, 0)).toEqual([
      255, 255, 255, 255,
    ]);
    expect(pixelAt("public/icons/icon-512.png", 0, 0)[3]).toBe(0);
    expect(pixelAt("public/icons/icon-192.png", 0, 0)[3]).toBe(0);
  });

  it("include the Apple icon at 180 pixels and the favicon at 16, 32, 48", () => {
    expect(pngSize(read("src/app/apple-icon.png"))).toEqual([180, 180]);
    const ico = read("src/app/favicon.ico");
    expect(ico.readUInt16LE(2)).toBe(1); // an icon file
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => ico[6 + 16 * i]);
    expect(sizes).toEqual([16, 32, 48]);
  });

  it("include the page logo, small enough for a phone", () => {
    const logo = read("public/brand/logo.webp");
    expect(logo.toString("ascii", 0, 4)).toBe("RIFF");
    expect(logo.toString("ascii", 8, 12)).toBe("WEBP");
    expect(logo.length).toBeLessThan(80_000);
  });
});
