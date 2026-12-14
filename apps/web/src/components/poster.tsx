import { PrintButton } from "@/components/print-button";
import { qrPath } from "@/lib/qr";

/**
 * A poster to print on A4 (ADR-091): always white, in French (it is read in
 * the street, whatever the language of who prints it), with the address in
 * full for who cannot scan. Printing hides the rest of the page.
 */
export function Poster({
  title,
  text,
  url,
  address = url,
}: {
  title: string;
  text: string;
  /** What the QR code opens, with ?src=qr for the anonymous measure. */
  url: string;
  /** What is printed under it to type by hand: the plain address. */
  address?: string;
}) {
  const { size, path } = qrPath(url);
  return (
    <>
      <article
        lang="fr"
        className="poster mx-auto flex w-full max-w-md flex-col items-center gap-6 rounded-2xl border border-line bg-white px-6 py-8 text-center text-[#1f1a17] print:max-w-none print:gap-10 print:border-0 print:p-0"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/logo.webp"
          alt="CornerGood"
          width={480}
          height={346}
          className="h-auto w-32 print:w-56"
        />
        <h2 className="text-2xl font-semibold break-words text-[#542b1c] print:text-5xl">
          {title}
        </h2>
        <svg
          role="img"
          aria-label={`QR code vers ${url}`}
          viewBox={`0 0 ${size} ${size}`}
          shapeRendering="crispEdges"
          className="h-auto w-64 max-w-full print:w-[11cm]"
        >
          <rect width={size} height={size} fill="#ffffff" />
          <path d={path} fill="#000000" />
        </svg>
        <p className="text-lg print:text-3xl">{text}</p>
        <p className="text-sm break-all print:text-xl">
          {address.replace(/^https?:\/\//, "")}
        </p>
      </article>
      <PrintButton />
    </>
  );
}
