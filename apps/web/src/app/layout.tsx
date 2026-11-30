import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { APP_DESCRIPTION, APP_NAME, THEME_COLOR } from "@/lib/brand";
import { OfflineSupport } from "./offline-support";
import "./globals.css";

// favicon.ico, icon.svg and apple-icon.png in this folder, and manifest.ts,
// are linked by Next.js itself.
export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
  // iPhone: "Sur l'écran d'accueil" opens the site full screen, under this name.
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: THEME_COLOR,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className="antialiased">
        {/* Suspense: it reads the address, which static pages know only in
            the browser. */}
        <Suspense fallback={null}>
          <OfflineSupport />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
