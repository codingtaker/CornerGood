import Link from "next/link";
import { connection } from "next/server";
import { CategoryTabs } from "@/components/category-tabs";
import { Icon } from "@/components/icon";
import { InstallCard } from "@/components/install-app";
import { LegalLinks } from "@/components/legal-page";
import { Preferences } from "@/components/preferences";
import { firstLevel } from "@/lib/categories";
import { loadDiscover } from "@/lib/discover";
import { loadCategories, loadCommunes } from "@/lib/reference-data";
import { getUi } from "@/lib/lang";
import { AroundMe } from "./around-me";
import { DiscoverStrip } from "./discover-strip";
import { Onboarding } from "./onboarding";
import { VisualSearch } from "./visual-search";

/**
 * The home page is the search (ADR-014), kept to what a visitor needs first:
 * the search field; two quick actions (around me, the map); the categories,
 * activities and neighbourhood places in two tabs; a few listings to
 * discover; one line for professionals. The bar at the bottom does the rest.
 */
export default async function HomePage() {
  // Rendered on each visit, never at build time: a build without the API
  // would otherwise serve empty lists for an hour. The lists themselves are
  // still read again at most every hour (reference-data.ts).
  await connection();
  const ui = await getUi();
  const [categories, communes, discover] = await Promise.all([
    loadCategories(),
    loadCommunes(),
    loadDiscover(),
  ]);
  // The cards name first-level categories; the search takes in their
  // subcategories (ADR-065).
  const business = firstLevel(categories).filter(
    (category) => category.applicableTo !== "COMMUNITY",
  );
  const community = firstLevel(categories).filter(
    (category) => category.applicableTo !== "BUSINESS",
  );

  return (
    <>
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 pt-4 pb-6">
        <header className="flex items-center justify-between gap-3">
          <h1>
            {/* The logo, made from brand/ by scripts/make-icons.mjs. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/logo.webp"
              alt="CornerGood"
              width={480}
              height={346}
              className="logo-plate h-auto w-20"
            />
          </h1>
          <Preferences />
        </header>
        <div className="flex flex-col gap-1">
          <p className="flex items-center gap-1 text-sm text-muted">
            <Icon name="pin" size={16} className="text-accent" />
            {ui.home.where}
          </p>
          <p className="text-xl leading-snug font-semibold text-brown">
            {ui.home.greeting}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <VisualSearch categories={categories} />
          <AroundMe
            communes={communes}
            aside={
              <Link
                href="/recherche?vue=carte"
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-medium text-brown shadow-soft"
              >
                <Icon name="map" size={20} className="shrink-0 text-accent" />
                {ui.nav.map}
              </Link>
            }
          />
        </div>

        <CategoryTabs
          groups={[
            { label: ui.home.tabActivities, categories: business },
            { label: ui.home.tabPlaces, categories: community },
          ]}
          moreHref="/recherche"
        />

        <DiscoverStrip results={discover} />

        <InstallCard />

        {/* Professionals: one line; their space is under "Profil". */}
        <Link href="/inscription" className="card flex items-center gap-3 py-3">
          <Icon name="store" size={20} className="shrink-0 text-accent" />
          <span className="flex flex-1 flex-col">
            <span className="text-sm font-semibold text-brown">
              {ui.home.proTitle}
            </span>
            <span className="text-sm text-muted">{ui.home.proSignUp}</span>
          </span>
          <Icon name="arrowRight" size={18} className="text-accent" />
        </Link>

        <footer className="flex flex-col items-center">
          <Link
            href="/installer"
            className="inline-flex min-h-10 items-center text-sm font-medium text-accent underline underline-offset-2"
          >
            {ui.home.install}
          </Link>
          <LegalLinks />
        </footer>
      </main>
      <Onboarding />
    </>
  );
}
