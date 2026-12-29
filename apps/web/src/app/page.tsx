import Link from "next/link";
import { connection } from "next/server";
import { CategoryTabs } from "@/components/category-tabs";
import { Icon } from "@/components/icon";
import { InstallCard } from "@/components/install-app";
import { LegalLinks } from "@/components/legal-page";
import { NotificationBell } from "@/components/notification-bell";
import { Preferences } from "@/components/preferences";
import { firstLevel } from "@/lib/categories";
import { loadDiscover } from "@/lib/discover";
import { loadOnDuty } from "@/lib/pharmacies-server";
import { weeklySlides } from "@/lib/weekly";
import { loadWeekly } from "@/lib/weekly-server";
import { loadCategories } from "@/lib/reference-data";
import { getUi } from "@/lib/lang";
import { DiscoverStrip } from "./discover-strip";
import { Onboarding } from "./onboarding";
import { PharmacyStrip } from "./pharmacy-strip";
import { VisualSearch } from "./visual-search";
import { WeeklyCarousel } from "./weekly-carousel";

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
  const [categories, discover, weekly, onDuty] = await Promise.all([
    loadCategories(),
    loadDiscover(),
    loadWeekly(),
    loadOnDuty(2000),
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
          <div className="flex items-center gap-2">
            <NotificationBell />
            <Preferences />
          </div>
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

        <VisualSearch categories={categories} />

        <PharmacyStrip roster={onDuty} lang={ui.lang} />

        <WeeklyCarousel
          page={weekly}
          slides={weeklySlides(weekly, ui.lang)}
          lang={ui.lang}
        />

        <CategoryTabs
          groups={[
            { label: ui.home.tabActivities, categories: business },
            { label: ui.home.tabPlaces, categories: community },
          ]}
          moreHref="/recherche"
        />

        <DiscoverStrip results={discover} />

        {/* Professionals: a light orange banner, their way in (ADR-109). */}
        <Link
          href="/inscription"
          className="flex items-center gap-3 rounded-2xl border border-brand/30 bg-cream p-4 focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand/15 text-accent">
            <Icon name="store" size={24} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-semibold text-brown">{ui.home.proTitle}</span>
            <span className="text-sm text-muted">{ui.home.proFree}</span>
          </span>
          <span className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-sm font-semibold text-surface">
            {ui.home.proCta}
          </span>
        </Link>

        <InstallCard />

        <footer className="flex flex-col items-center">
          <LegalLinks />
        </footer>
      </main>
      <Onboarding />
    </>
  );
}
