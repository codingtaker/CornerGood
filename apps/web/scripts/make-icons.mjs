/*
 * Makes the CornerGood icons and the page logo from the logo file,
 * brand/cornergood-logo.webp (pin, shop and people above the name).
 *
 *   node scripts/make-icons.mjs        (in apps/web)
 *
 * The symbol alone (the pin with the shop) gives the app icons and the
 * favicon; the whole logo, trimmed and reduced, is shown on the home page.
 * It uses sharp, the image library Next.js installs; the PNG files are then
 * written by this script itself (8-bit RGBA, no filter), which the tests
 * can read back without any library.
 */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync, inflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
export const LOGO = "brand/cornergood-logo.webp";

/*
 * Where the symbol is in the logo file, in its pixels. It is taken as the
 * region connected to the top of the pin, which leaves out the arcs around
 * it; the brown arc touching the tip is left out by its colour.
 */
const SYMBOL = { seedX: 766, seedY: 70, arcBelowY: 600 };

/** How the symbol sits in each icon. */
const ICONS = {
  // Shown as is, on any background: transparent around the pin.
  "public/icons/icon-192.png": { size: 192, height: 0.9, background: null },
  "public/icons/icon-512.png": { size: 512, height: 0.9, background: null },
  // Android crops it to its own shape, keeping at least the circle of
  // radius 0.4 around the centre: the pin stays inside it, on white.
  "public/icons/maskable-512.png": {
    size: 512,
    height: 0.64,
    background: "white",
  },
  // iPhone rounds the corners itself and wants no transparency.
  "src/app/apple-icon.png": { size: 180, height: 0.78, background: "white" },
};
const FAVICON = {
  path: "src/app/favicon.ico",
  sizes: [16, 32, 48],
  height: 0.96,
};
const PAGE_LOGO = { path: "public/brand/logo.webp", width: 480 };

export const ICON_FILES = [...Object.keys(ICONS), FAVICON.path, PAGE_LOGO.path];

async function loadSharp() {
  try {
    return createRequire(import.meta.url)("sharp");
  } catch {
    throw new Error(
      "sharp is missing: run npm install at the root (Next.js brings it).",
    );
  }
}

/** The symbol, cut out of the logo, on a transparent background. */
async function cutSymbol(sharp) {
  const { data, info } = await sharp(join(WEB, LOGO))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const keep = new Uint8Array(W * H);
  const start = SYMBOL.seedY * W + SYMBOL.seedX;
  const stack = [start];
  keep[start] = 1;
  let minX = W,
    maxX = 0,
    minY = H,
    maxY = 0;
  while (stack.length > 0) {
    const p = stack.pop();
    const x = p % W;
    const y = (p - x) / W;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    for (const q of [p - 1, p + 1, p - W, p + W]) {
      if (q < 0 || q >= W * H || keep[q]) continue;
      const alpha = data[q * 4 + 3];
      const brown = data[q * 4] < 170 && alpha > 60;
      if ((q - (q % W)) / W >= SYMBOL.arcBelowY && brown) continue;
      if (alpha > 20) {
        keep[q] = 1;
        stack.push(q);
      }
    }
  }
  const pixels = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i += 1) {
    if (keep[i]) data.copy(pixels, i * 4, i * 4, i * 4 + 4);
  }
  return sharp(pixels, { raw: { width: W, height: H, channels: 4 } })
    .extract({
      left: minX,
      top: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    })
    .png()
    .toBuffer();
}

/** RGBA pixels of a square icon with the symbol centred. */
async function iconPixels(sharp, symbol, { size, height, background }) {
  const pin = await sharp(symbol)
    .resize({ height: Math.round(size * height), kernel: "lanczos3" })
    .toBuffer({ resolveWithObject: true });
  const { data } = await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background:
        background === "white"
          ? { r: 255, g: 255, b: 255, alpha: 1 }
          : { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      {
        input: pin.data,
        left: Math.round((size - pin.info.width) / 2),
        top: Math.round((size - pin.info.height) / 2),
      },
    ])
    .raw()
    .toBuffer({ resolveWithObject: true });
  return data;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** A PNG file (8-bit RGBA, no filter) of square RGBA pixels. */
export function encodePng(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bits per channel
  header[9] = 6; // RGBA
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    pixels.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Reads back a PNG written by encodePng: { size, pixels }. */
export function decodePng(bytes) {
  const size = bytes.readUInt32BE(16);
  const idat = [];
  for (let at = 8; at < bytes.length;) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString("ascii", at + 4, at + 8);
    if (type === "IDAT") idat.push(bytes.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const rows = inflateSync(Buffer.concat(idat));
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    if (rows[y * (size * 4 + 1)] !== 0)
      throw new Error("unexpected PNG filter");
    rows.copy(
      pixels,
      y * size * 4,
      y * (size * 4 + 1) + 1,
      (y + 1) * (size * 4 + 1),
    );
  }
  return { size, pixels };
}

/** An ICO file holding PNG images, which every current browser reads. */
export function encodeIco(images) {
  const header = Buffer.from([0, 0, 1, 0, images.length, 0]);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry.writeUInt16LE(1, 4); // colour planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

/** Every file, by its path from apps/web. */
export async function renderIcons() {
  const sharp = await loadSharp();
  const symbol = await cutSymbol(sharp);
  const files = {};
  for (const [path, spec] of Object.entries(ICONS)) {
    files[path] = encodePng(spec.size, await iconPixels(sharp, symbol, spec));
  }
  const favicons = [];
  for (const size of FAVICON.sizes) {
    const pixels = await iconPixels(sharp, symbol, {
      size,
      height: FAVICON.height,
      background: null,
    });
    favicons.push({ size, png: encodePng(size, pixels) });
  }
  files[FAVICON.path] = encodeIco(favicons);
  // The whole logo for the page: margins trimmed, small enough for a phone.
  files[PAGE_LOGO.path] = await sharp(readFileSync(join(WEB, LOGO)))
    .trim()
    .resize({ width: PAGE_LOGO.width })
    .webp({ quality: 85 })
    .toBuffer();
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [path, bytes] of Object.entries(await renderIcons())) {
    writeFileSync(join(WEB, path), bytes);
    console.log(`${path} (${bytes.length} bytes)`);
  }
}
