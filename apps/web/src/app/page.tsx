import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BottomNav } from "@/components/bottom-nav";
import { CategoryGrid } from "@/components/category-grid";
import { Icon } from "@/components/icon";
import { Preferences } from "@/components/preferences";
import { firstLevel } from "@/lib/categories";
import { loadCategories, loadCommunes } from "@/lib/reference-data";
import { getUi } from "@/lib/lang";
import { AroundMe } from "./around-me";
import { DiscoverStrip } from "./discover-strip";
import { Onboarding } from "./onboarding";
import { VisualSearch } from "./visual-search";

/**
 * The home page is the search (ADR-014), built to be understood from its
 * pictures: the logo, a large search field, "Autour de moi", the activities
 * as picture cards, a few listings to discover, the map, and the bar at the
 * bottom. One picture, one action.
 */
export default async function HomePage() {
  // Rendered on each visit, never at build time: a build without the API
  // would otherwise serve empty lists for an hour. The lists themselves are
  // still read again at most every hour (reference-data.ts).
  await connection();
  const ui = await getUi();
  const [categories, communes] = await Promise.all([
    loadCategories(),
    loadCommunes(),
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
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 pt-5 pb-32">
        <header className="flex items-center justify-between gap-3">
          <h1>
            {/* The logo, made from brand/ by scripts/make-icons.mjs. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/logo.webp"
              alt="CornerGood"
              width={480}
              height={346}
              className="logo-plate h-auto w-28"
            />
          </h1>
          <Preferences />
        </header>
        <div className="flex flex-col gap-1">
          <p className="flex items-center gap-1 text-sm font-semibold text-muted">
            <Icon name="pin" size={18} className="text-accent" />
            {ui.home.where}
          </p>
          <p className="text-2xl leading-tight font-bold text-brown">
            {ui.home.greeting}
          </p>
        </div>

        <VisualSearch categories={categories} />
        <AroundMe communes={communes} />

        <CategoryGrid
          title={ui.home.categories}
          categories={business}
          layout="row"
          moreHref="/recherche"
          t={ui}
        />
        <CategoryGrid
          title={ui.home.community}
          categories={community}
          layout="row"
          moreHref="/recherche"
          t={ui}
        />

        <DiscoverStrip />

        <Link
          href="/recherche?vue=carte"
          className="card flex min-h-20 items-center gap-4"
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand/15 text-accent">
            <Icon name="map" size={32} />
          </span>
          <span className="flex flex-1 flex-col">
            <span className="text-xl font-bold text-brown">
              {ui.home.mapTitle}
            </span>
            <span className="text-sm text-muted">{ui.home.mapHint}</span>
          </span>
          <Icon name="arrowRight" size={24} className="text-accent" />
        </Link>

        <section className="flex flex-col gap-3 rounded-3xl bg-deep p-5 text-on-deep shadow-soft">
          <h2 className="flex items-center gap-2 text-lg font-bold text-on-deep">
            <Icon name="store" size={26} />
            {ui.home.proTitle}
          </h2>
          <p className="text-sm">{ui.home.proText}</p>
          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/inscription"
              className="flex min-h-12 items-center justify-center rounded-xl bg-on-deep px-3 text-center font-semibold text-deep"
            >
              {ui.home.proSignUp}
            </Link>
            <Link
              href="/pro"
              className="flex min-h-12 items-center justify-center rounded-xl border border-on-deep px-3 text-center font-semibold"
            >
              {ui.home.proSpace}
            </Link>
          </div>
        </section>
      </main>
      {/* Suspense: they read the address, known only in the browser. */}
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
      <Onboarding />
    </>
  );
}
