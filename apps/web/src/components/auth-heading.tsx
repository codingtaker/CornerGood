import type { ReactNode } from "react";

/**
 * The top of the sign-in, sign-up and password pages: the logo, the title
 * and one line saying what the page is for, centred together.
 */
export function AuthHeading({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-col items-center gap-1 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/logo.webp"
        alt=""
        width={480}
        height={346}
        className="logo-plate mb-4 h-auto w-28"
      />
      <h1 className="text-2xl font-semibold text-brown">{title}</h1>
      {children && <p className="max-w-xs text-muted">{children}</p>}
    </header>
  );
}

/** The main element of these pages; "safe" keeps a long form's top in view. */
export const AUTH_MAIN =
  "mx-auto flex min-h-dvh max-w-md flex-col justify-center-safe gap-6 px-4 py-8";
