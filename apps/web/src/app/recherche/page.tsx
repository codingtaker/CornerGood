import type { Metadata } from "next";
import Link from "next/link";
import { CategoryGrid } from "@/components/category-grid";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { firstLevel } from "@/lib/categories";
import { getUi } from "@/lib/lang";
import { categoryName, type UiText } from "@/lib/ui-text";
import { loadCategories, loadCommunes } from "@/lib/reference-data";
import {
  hasCriterion,
  readCriteria,
  searchHref,
  searchQuery,
  type SearchCriteria,
} from "@/lib/search";
import { SearchForm } from "../search-form";
import { ResultsMapLoader } from "./results-map-loader";
import { SearchResults } from "./search-results";

export const metadata: Metadata = {
  title: "Recherche · CornerGood",
  // Result pages change all the time and may carry a position.
  robots: { index: false },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(key, first);
  }
  const criteria = readCriteria(params);
  const ui = await getUi();
  const query = searchQuery(criteria);
  const [categories, communes] = await Promise.all([
    loadCategories(),
    loadCommunes(),
  ]);
  // What is looked for, in words, after the number of results (ADR-110).
  const chosen = categories.find((c) => c.slug === criteria.category);
  const subject = [
    criteria.q ? `« ${criteria.q} »` : "",
    chosen ? categoryName(ui, chosen) : "",
    communes.find((c) => c.slug === criteria.commune)?.name ?? "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      {/*
        The map fills what is left down to the bottom bar, without scrolling
        (ADR-114); -mb-24 takes back the room kept under the page for the bar.
      */}
      <main
        className={`mx-auto flex max-w-md flex-col gap-4 px-4 pt-4 ${
          criteria.view === "map"
            ? "-mb-24 h-[calc(100dvh-4.5rem)] pb-0"
            : "min-h-dvh pb-6"
        }`}
      >
        <PageHeader
          title={hasCriterion(criteria) ? ui.explore.results : ui.explore.title}
          backLabel={ui.listing.back}
          action={<ViewSwitch criteria={criteria} ui={ui} />}
        />
        <h1 className="sr-only">{ui.explore.results}</h1>
        {/* key: a new search starts from its own address, not the last form. */}
        <SearchForm
          key={`form-${query}`}
          categories={categories}
          communes={communes}
          initial={criteria}
          filters
        />
        {criteria.view === "map" ? (
          <ResultsMapLoader key={query} criteria={criteria} />
        ) : hasCriterion(criteria) ? (
          <SearchResults
            key={query}
            criteria={criteria}
            query={query}
            subject={subject}
          />
        ) : (
          // Explorer without a search yet: the activities, as on the home page.
          <>
            <CategoryGrid
              title={ui.home.categories}
              categories={firstLevel(categories).filter(
                (c) => c.applicableTo !== "COMMUNITY",
              )}
              t={ui}
            />
            <CategoryGrid
              title={ui.home.community}
              categories={firstLevel(categories).filter(
                (c) => c.applicableTo !== "BUSINESS",
              )}
              t={ui}
            />
          </>
        )}
      </main>
    </>
  );
}

/**
 * Liste or Carte, for the same search, as two small icons in the header;
 * the map has no pages. The words stay for screen readers.
 */
function ViewSwitch({
  criteria,
  ui,
}: {
  criteria: SearchCriteria;
  ui: UiText;
}) {
  const views = [
    { label: ui.views.list, view: undefined, icon: "list" as const },
    { label: ui.views.map, view: "map" as const, icon: "map" as const },
  ];
  return (
    <nav
      aria-label={ui.views.label}
      className="flex gap-0.5 rounded-full border border-line bg-cream p-0.5"
    >
      {views.map(({ label, view, icon }) => {
        const current = criteria.view === view;
        return (
          <Link
            key={label}
            href={searchHref({ ...criteria, view, page: undefined })}
            aria-current={current ? "page" : undefined}
            className={`flex h-9 w-10 items-center justify-center rounded-full ${
              current ? "bg-surface text-accent shadow-soft" : "text-muted"
            }`}
          >
            <Icon name={icon} size={18} />
            <span className="sr-only">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
