import qrcode from "qrcode-generator";

/** Light modules around the code: the standard asks for 4. */
const QUIET = 4;

/**
 * The QR code of an address as one SVG path, a unit per module, drawn here
 * so that no outside service learns which codes are made (ADR-091). Level M:
 * still read with 15% of the code damaged, as a poster gets.
 */
export function qrPath(text: string): { size: number; path: string } {
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  const count = code.getModuleCount();
  let path = "";
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (code.isDark(row, col)) {
        path += `M${col + QUIET} ${row + QUIET}h1v1h-1z`;
      }
    }
  }
  return { size: count + 2 * QUIET, path };
}
