/*
 * Draws the CornerGood icons: a white map pin on the orange of the site.
 * No image library and no download: the pin is plain geometry, rasterised
 * here and written as PNG (and ICO for the favicon) with node:zlib only.
 *
 *   node scripts/make-icons.mjs
 *
 * rewrites the files listed in ICON_FILES. A test checks that the committed
 * files are exactly what this script draws, so the drawing and the files
 * cannot drift apart.
 */
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

/** The accent colour of the site (globals.css, viewport themeColor). */
export const ORANGE = [0xe8, 0x59, 0x0c];
const WHITE = [0xff, 0xff, 0xff];

// The pin, in a 1 x 1 square: a circle with a hole, ending in a tip.
// It stays inside the central circle of radius 0.4 that Android keeps when
// it crops a maskable icon (the farthest point is 0.32 from the centre).
const PIN = { cx: 0.5, cy: 0.4, r: 0.22, hole: 0.09, tipY: 0.8 };
const CORNER = 0.22; // rounded corners of the icons that are not cropped

const tipDistance = PIN.tipY - PIN.cy;
const tangentAngle = Math.acos(PIN.r / tipDistance);
const TANGENT = {
  dx: PIN.r * Math.sin(tangentAngle),
  y: PIN.cy + PIN.r * Math.cos(tangentAngle),
};

function inPin(x, y) {
  const dx = x - PIN.cx;
  const dy = y - PIN.cy;
  if (dx * dx + dy * dy <= PIN.r * PIN.r) return true;
  // Triangle between the two tangent points and the tip.
  if (y < TANGENT.y || y > PIN.tipY) return false;
  const halfWidth = (TANGENT.dx * (PIN.tipY - y)) / (PIN.tipY - TANGENT.y);
  return Math.abs(dx) <= halfWidth;
}

function inHole(x, y) {
  const dx = x - PIN.cx;
  const dy = y - PIN.cy;
  return dx * dx + dy * dy <= PIN.hole * PIN.hole;
}

function inRoundedSquare(x, y) {
  const nx = Math.min(x, 1 - x);
  const ny = Math.min(y, 1 - y);
  if (nx >= CORNER || ny >= CORNER) return true;
  const dx = CORNER - nx;
  const dy = CORNER - ny;
  return dx * dx + dy * dy <= CORNER * CORNER;
}

const SAMPLES = 4; // 4 x 4 points per pixel: smooth edges

/**
 * RGBA pixels of a size x size icon. fullBleed: orange to the edges (a
 * maskable or Apple icon, which the system crops itself); otherwise rounded
 * corners, transparent outside.
 */
export function drawIcon(size, fullBleed) {
  const pixels = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let covered = 0;
      let white = 0;
      for (let sy = 0; sy < SAMPLES; sy += 1) {
        for (let sx = 0; sx < SAMPLES; sx += 1) {
          const x = (px + (sx + 0.5) / SAMPLES) / size;
          const y = (py + (sy + 0.5) / SAMPLES) / size;
          if (!fullBleed && !inRoundedSquare(x, y)) continue;
          covered += 1;
          if (inPin(x, y) && !inHole(x, y)) white += 1;
        }
      }
      const at = (py * size + px) * 4;
      const share = covered === 0 ? 0 : white / covered;
      for (let c = 0; c < 3; c += 1) {
        pixels[at + c] = Math.round(ORANGE[c] + (WHITE[c] - ORANGE[c]) * share);
      }
      pixels[at + 3] = Math.round((covered / (SAMPLES * SAMPLES)) * 255);
    }
  }
  return pixels;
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

/** A PNG file (8-bit RGBA, no filter) of RGBA pixels. */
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

const png = (size, fullBleed) => encodePng(size, drawIcon(size, fullBleed));

/** The same pin as a vector, for browsers that take an SVG icon. */
export function iconSvg() {
  const f = (n) => Number((n * 100).toFixed(2));
  const left = `${f(PIN.cx - TANGENT.dx)} ${f(TANGENT.y)}`;
  const right = `${f(PIN.cx + TANGENT.dx)} ${f(TANGENT.y)}`;
  const orange = `#${ORANGE.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">',
    `<rect width="100" height="100" rx="${f(CORNER)}" fill="${orange}"/>`,
    `<path d="M${left}A${f(PIN.r)} ${f(PIN.r)} 0 1 1 ${right}L${f(PIN.cx)} ${f(PIN.tipY)}Z" fill="#fff"/>`,
    `<circle cx="${f(PIN.cx)}" cy="${f(PIN.cy)}" r="${f(PIN.hole)}" fill="${orange}"/>`,
    "</svg>",
    "",
  ].join("");
}

/** Every icon file, by its path from apps/web. */
export function renderIcons() {
  return {
    "public/icons/icon-192.png": png(192, false),
    "public/icons/icon-512.png": png(512, false),
    "public/icons/maskable-512.png": png(512, true),
    "src/app/apple-icon.png": png(180, true),
    "src/app/icon.svg": Buffer.from(iconSvg(), "utf8"),
    "src/app/favicon.ico": encodeIco(
      [16, 32, 48].map((size) => ({ size, png: png(size, false) })),
    ),
  };
}

export const ICON_FILES = Object.keys(renderIcons());

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const web = join(dirname(fileURLToPath(import.meta.url)), "..");
  for (const [path, bytes] of Object.entries(renderIcons())) {
    writeFileSync(join(web, path), bytes);
    console.log(`${path} (${bytes.length} bytes)`);
  }
}
