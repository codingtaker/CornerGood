import { describe, expect, it } from "vitest";
import { qrPath } from "./qr";

/** The eight mask patterns of the standard (ISO 18004). */
const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r * c) % 3) + ((r + c) % 2)) % 2 === 0,
];

/**
 * Reads the drawing back, as a phone does, without the library that made it.
 * Versions 2 and 3 at level M: a single block, one alignment pattern.
 */
function read({ size, path }: { size: number; path: string }): string {
  const n = size - 8;
  const dark = new Set(
    [...path.matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map(
      ([, x, y]) => `${Number(y) - 4},${Number(x) - 4}`,
    ),
  );
  const at = (r: number, c: number) => dark.has(`${r},${c}`);
  const format = [0, 1, 2, 3, 4].map((c) => Number(at(8, c)));
  const bits = parseInt(format.join(""), 2) ^ 0b10101;
  expect(bits >> 3).toBe(0b00); // level M
  const mask = MASKS[bits & 7];
  const reserved = (r: number, c: number) =>
    (r < 9 && c < 9) ||
    (r < 9 && c >= n - 8) ||
    (r >= n - 8 && c < 9) ||
    r === 6 ||
    c === 6 ||
    (Math.abs(r - (n - 7)) <= 2 && Math.abs(c - (n - 7)) <= 2);

  let stream = "";
  let up = true;
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < n; i += 1) {
      const r = up ? n - 1 - i : i;
      for (const c of [right, right - 1]) {
        if (!reserved(r, c)) stream += at(r, c) !== mask(r, c) ? "1" : "0";
      }
    }
    up = !up;
  }
  expect(stream.slice(0, 4)).toBe("0100"); // bytes
  const length = parseInt(stream.slice(4, 12), 2);
  const bytes = Array.from({ length }, (_, i) =>
    parseInt(stream.slice(12 + i * 8, 20 + i * 8), 2),
  );
  return new TextDecoder().decode(new Uint8Array(bytes));
}

describe("QR code", () => {
  it("holds the address it was given", () => {
    for (const url of [
      "https://cornergoodtg.com/installer",
      "https://exemple.tg/fiches/salon-4f9k2a",
    ]) {
      expect(read(qrPath(url))).toBe(url);
    }
  });

  it("keeps the 4 light modules a phone needs around it", () => {
    const { size, path } = qrPath("https://cornergoodtg.com/installer");
    const places = [...path.matchAll(/M(\d+) (\d+)/g)].flatMap(([, x, y]) => [
      Number(x),
      Number(y),
    ]);
    expect(Math.min(...places)).toBe(4);
    expect(Math.max(...places)).toBe(size - 5);
  });

  it("takes the longest address of a listing", () => {
    const url = `https://cornergoodtg.com/fiches/${"a".repeat(60)}-4f9k2a`;
    expect(qrPath(url).size).toBeGreaterThan(37);
  });
});
