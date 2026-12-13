import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { BottomNav } from "@/components/bottom-nav";
import { LangProvider } from "@/components/lang-provider";
import {
  APP_DESCRIPTION,
  APP_DESCRIPTION_EN,
  APP_NAME,
  DARK_BACKGROUND,
  THEME_COLOR,
} from "@/lib/brand";
import { getLang } from "@/lib/lang";
import { INSTALL_SCRIPT } from "@/lib/install";
import { THEME_SCRIPT } from "@/lib/theme";
import { OfflineSupport } from "./offline-support";
import { VisitCounter } from "./visit-counter";
import "./globals.css";

// favicon.ico, icon.svg and apple-icon.png in this folder, and manifest.ts,
// are linked by Next.js itself.
export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return {
    title: APP_NAME,
    description: lang === "en" ? APP_DESCRIPTION_EN : APP_DESCRIPTION,
    applicationName: APP_NAME,
    // iPhone: "Sur l'écran d'accueil" opens the site full screen, under this name.
    appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // The browser bar: orange on the light theme, the dark background on the
  // dark one (no bright band above a dark page).
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR },
    { media: "(prefers-color-scheme: dark)", color: DARK_BACKGROUND },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const lang = await getLang();
  return (
    // suppressHydrationWarning: the theme script sets data-theme on <html>
    // before React starts, on purpose.
    <html lang={lang} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INSTALL_SCRIPT }} />
      </head>
      <body className="antialiased">
        <LangProvider lang={lang}>
          {/* Suspense: it reads the address, which static pages know only in
              the browser. */}
          <Suspense fallback={null}>
            <OfflineSupport />
          </Suspense>
          {/* One anonymous visit a week per phone (ADR-104). */}
          <Suspense fallback={null}>
            <VisitCounter />
          </Suspense>
          {children}
          {/* On every page but the back-office, signed in or not. */}
          <Suspense fallback={null}>
            <BottomNav />
          </Suspense>
        </LangProvider>
      </body>
    </html>
  );
}
