import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pas de connexion · No connection · CornerGood",
  robots: { index: false },
};

/**
 * Shown by the service worker, at the address asked for, when the network
 * fails and no copy of that page is kept (or it is more than a day old).
 * Plain links, no script: it must work with only the cached HTML and CSS.
 * In both languages: it is kept once, whatever the language of the visit.
 */
export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4">
      <section lang="fr" className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">Pas de connexion</h1>
        <p>
          Cette page n&apos;est pas enregistrée sur votre téléphone. Les pages
          déjà consultées (accueil, recherches, fiches) restent visibles hors
          ligne pendant 24 heures.
        </p>
        <p className="text-sm text-muted">
          L&apos;espace pro et le back-office demandent toujours le réseau.
        </p>
      </section>
      <section lang="en" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">No connection</h2>
        <p>
          This page is not saved on your phone. Pages already seen (home,
          searches, listings) stay visible offline for 24 hours.
        </p>
      </section>
      <div className="flex gap-4">
        {/* An empty href reloads this same address, without any script. */}
        <a href="" className="btn-primary">
          Réessayer · Retry
        </a>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="btn-secondary">
          Accueil · Home
        </a>
      </div>
    </main>
  );
}
