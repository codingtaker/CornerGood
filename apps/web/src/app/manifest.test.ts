// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { config as proxyConfig } from "@/proxy";
import { BACKGROUND_COLOR, THEME_COLOR } from "@/lib/brand";
import {
  ICON_FILES,
  ORANGE,
  drawIcon,
  renderIcons,
} from "../../scripts/make-icons.mjs";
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
    expect(css).toContain(`--accent: ${THEME_COLOR};`);
    expect(css).toContain(`--background: ${BACKGROUND_COLOR};`);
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

describe("icon files", () => {
  it("are exactly what scripts/make-icons.mjs draws", () => {
    // Run "node scripts/make-icons.mjs" after changing the drawing.
    for (const [path, bytes] of Object.entries(renderIcons())) {
      expect(read(path).equals(bytes), path).toBe(true);
    }
  });

  it("include the Apple icon at 180 pixels and the favicon at 16, 32, 48", () => {
    expect(ICON_FILES).toContain("src/app/apple-icon.png");
    expect(pngSize(read("src/app/apple-icon.png"))).toEqual([180, 180]);

    const ico = read("src/app/favicon.ico");
    expect(ico.readUInt16LE(2)).toBe(1); // an icon file
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => ico[6 + 16 * i]);
    expect(sizes).toEqual([16, 32, 48]);
  });

  it("keep the pin inside the part Android keeps of a maskable icon", () => {
    // Android may crop a maskable icon to a circle of 40% of its width around
    // the centre: outside it, only orange.
    const size = 128;
    const pixels = drawIcon(size, true);
    let outside = 0;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = (x + 0.5) / size - 0.5;
        const dy = (y + 0.5) / size - 0.5;
        if (Math.hypot(dx, dy) <= 0.4) continue;
        outside += 1;
        const at = (y * size + x) * 4;
        expect([...pixels.subarray(at, at + 4)]).toEqual([...ORANGE, 255]);
      }
    }
    expect(outside).toBeGreaterThan(0);
  });

  it("leave the corners of the other icons transparent", () => {
    const pixels = drawIcon(64, false);
    expect(pixels[3]).toBe(0); // top-left corner
    expect(pixels[(32 * 64 + 32) * 4 + 3]).toBe(255); // centre
  });
});
