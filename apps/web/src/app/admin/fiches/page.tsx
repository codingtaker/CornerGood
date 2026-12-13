import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { getUi } from "@/lib/lang";
import { formatDate, STATUS_LABELS, STATUS_LABELS_EN } from "@/lib/listings";
import { loadCategories, loadCommunes } from "@/lib/reference-data";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { categoryName, translator } from "@/lib/ui-text";
import { AccessDenied } from "../access-denied";
import {
  AdminPage,
  Badge,
  EmptyState,
  LISTING_STATUS_TONES,
  PageHeading,
  Pagination,
  Panel,
  Unavailable,
} from "../admin-ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return {
    title: t("Toutes les fiches · CornerGood", "All listings · CornerGood"),
  };
}

/** Drafts are never listed: they are the professional's (ADR-077). */
const STATUSES = ["PENDING", "PUBLISHED", "SUSPENDED", "REJECTED", "ARCHIVED"];

interface DirectoryListing {
  id: string;
  name: string;
  status: string;
  category: { slug: string; name: string };
  commune: string | null;
  ownerName: string | null;
  assisted: boolean;
  updatedAt: string;
}

interface DirectoryPage {
  listings: DirectoryListing[];
  meta: { page: number; limit: number; total: number };
}

interface Filters {
  statut: string;
  q: string;
  categorie: string;
  commune: string;
  /** The listings of one account (ADR-078), by its id. */
  proprietaire: string;
}

/** The address of these filters at a page; empty filters and page 1 stay implicit. */
function directoryHref(filters: Filters, page = 1): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return `/admin/fiches${text ? `?${text}` : ""}`;
}

/**
 * Every listing sent at least once for validation (ADR-077): the team finds a
 * published or suspended listing here, not only the ones in the queue.
 */
export default async function AllListingsPage({
  searchParams,
}: {
  searchParams: Promise<Partial<Filters> & { page?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/equipe/connexion?suivant=/admin/fiches");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const ui = await getUi();
  const { lang } = ui;
  const t = translator(lang);
  const statusLabels = t(STATUS_LABELS, STATUS_LABELS_EN);

  const params = await searchParams;
  const filters: Filters = {
    statut: STATUSES.includes(params.statut ?? "")
      ? (params.statut as string)
      : "",
    q: (params.q ?? "").trim().slice(0, 100),
    categorie: params.categorie ?? "",
    commune: params.commune ?? "",
    proprietaire: /^[0-9a-f-]{36}$/i.test(params.proprietaire ?? "")
      ? (params.proprietaire as string)
      : "",
  };
  const page = /^\d{1,5}$/.test(params.page ?? "") ? Number(params.page) : 1;

  const query = new URLSearchParams();
  if (filters.statut) query.set("status", filters.statut);
  if (filters.q) query.set("q", filters.q);
  if (filters.categorie) query.set("category", filters.categorie);
  if (filters.commune) query.set("commune", filters.commune);
  if (filters.proprietaire) query.set("owner", filters.proprietaire);
  if (page > 1) query.set("page", String(page));

  const [response, categories, communes] = await Promise.all([
    apiFetch(`/admin/listings?${query.toString()}`),
    loadCategories(),
    loadCommunes(),
  ]);
  const result = response.ok
    ? ((await response.json()) as DirectoryPage)
    : null;
  const filtered = Boolean(
    filters.statut ||
    filters.q ||
    filters.categorie ||
    filters.commune ||
    filters.proprietaire,
  );
  const view = result && {
    page: result.meta.page,
    pages: Math.max(1, Math.ceil(result.meta.total / result.meta.limit)),
    first: (result.meta.page - 1) * result.meta.limit + 1,
    last: (result.meta.page - 1) * result.meta.limit + result.listings.length,
    total: result.meta.total,
  };

  const owner = (listing: DirectoryListing) =>
    listing.assisted ? (
      <Badge tone="accent">{t("Sans compte", "No account")}</Badge>
    ) : (
      (listing.ownerName ?? t("Compte supprimé", "Deleted account"))
    );

  return (
    <AdminPage>
      <PageHeading
        title={t("Toutes les fiches", "All listings")}
        subtitle={t(
          "Les fiches envoyées au moins une fois en validation. Les brouillons restent privés.",
          "Listings sent at least once for approval. Drafts stay private.",
        )}
      />

      {filters.proprietaire && (
        <p role="status" className="flex flex-wrap items-center gap-2 text-sm">
          <Badge tone="accent">
            {t("Fiches d'un seul compte", "Listings of one account")}
          </Badge>
          {user.role === "ADMIN" && (
            <Link
              href={`/admin/comptes/${filters.proprietaire}`}
              className="font-medium text-accent underline"
            >
              {t("Voir le compte", "See the account")}
            </Link>
          )}
        </p>
      )}

      <Panel>
        <form
          role="search"
          method="get"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end"
        >
          {filters.proprietaire && (
            <input
              type="hidden"
              name="proprietaire"
              value={filters.proprietaire}
            />
          )}
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t("Nom", "Name")}</span>
            <input
              name="q"
              type="search"
              defaultValue={filters.q}
              maxLength={100}
              placeholder={t("Ex. : atelier", "E.g. workshop")}
              className="field"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t("Statut", "Status")}</span>
            <select
              name="statut"
              defaultValue={filters.statut}
              className="field"
            >
              <option value="">{t("Tous", "All")}</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {statusLabels[status]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">
              {t("Catégorie", "Category")}
            </span>
            <select
              name="categorie"
              defaultValue={filters.categorie}
              className="field"
            >
              <option value="">{t("Toutes", "All")}</option>
              {categories
                .filter((category) => category.parentId === null)
                .map((category) => (
                  <option key={category.id} value={category.slug}>
                    {categoryName(ui, category)}
                  </option>
                ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">
              {t("Commune", "Commune")}
            </span>
            <select
              name="commune"
              defaultValue={filters.commune}
              className="field"
            >
              <option value="">{t("Toutes", "All")}</option>
              {communes.map((commune) => (
                <option key={commune.id} value={commune.slug}>
                  {commune.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary">
              <Icon name="search" size={18} />
              {t("Filtrer", "Filter")}
            </button>
            {filtered && (
              <Link href="/admin/fiches" className="btn-secondary">
                {t("Effacer", "Clear")}
              </Link>
            )}
          </div>
        </form>
      </Panel>

      {!result && (
        <Unavailable>
          {t(
            "La liste est indisponible pour le moment.",
            "The list is unavailable for now.",
          )}
        </Unavailable>
      )}
      {result && result.meta.total === 0 && (
        <EmptyState title={t("Aucune fiche ici.", "No listing here.")}>
          {filtered
            ? t(
                "Changez ou effacez les filtres.",
                "Change or clear the filters.",
              )
            : t(
                "Aucune fiche n'a encore été envoyée en validation.",
                "No listing has been sent for approval yet.",
              )}
        </EmptyState>
      )}
      {result && view && result.listings.length > 0 && (
        <>
          {/* Computer: a table. */}
          <div className="card hidden overflow-hidden p-0 md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                {t("Toutes les fiches", "All listings")}
              </caption>
              <thead className="border-b border-line bg-foreground/[0.03] text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Fiche", "Listing")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Statut", "Status")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Commune", "Commune")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Professionnel", "Professional")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Modifiée le", "Changed on")}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.listings.map((listing) => (
                  <tr key={listing.id} className="hover:bg-foreground/[0.03]">
                    <td className="px-4 py-3">
                      <span className="block font-medium text-brown">
                        {listing.name}
                      </span>
                      <span className="text-xs text-muted">
                        {categoryName(ui, listing.category)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={LISTING_STATUS_TONES[listing.status]}>
                        {statusLabels[listing.status] ?? listing.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {listing.commune ?? "—"}
                    </td>
                    <td className="px-4 py-3">{owner(listing)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {formatDate(listing.updatedAt, lang)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/fiches/${listing.id}`}
                        aria-label={t(
                          `Ouvrir la fiche ${listing.name}`,
                          `Open the listing ${listing.name}`,
                        )}
                        className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 font-medium text-accent hover:bg-cream"
                      >
                        {t("Ouvrir", "Open")}
                        <Icon name="arrowRight" size={16} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone: one card per listing. */}
          <ol className="flex flex-col gap-3 md:hidden">
            {result.listings.map((listing) => (
              <li key={listing.id}>
                <Link
                  href={`/admin/fiches/${listing.id}`}
                  className="card flex flex-col gap-2 focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="flex items-center justify-between gap-2">
                    <Badge tone={LISTING_STATUS_TONES[listing.status]}>
                      {statusLabels[listing.status] ?? listing.status}
                    </Badge>
                    <span className="text-xs text-muted">
                      {formatDate(listing.updatedAt, lang)}
                    </span>
                  </span>
                  <span className="font-semibold text-brown">
                    {listing.name}
                  </span>
                  <span className="text-sm text-muted">
                    {categoryName(ui, listing.category)}
                    {listing.commune && ` · ${listing.commune}`}
                  </span>
                  <span className="text-sm">{owner(listing)}</span>
                </Link>
              </li>
            ))}
          </ol>

          <Pagination
            {...view}
            hrefFor={(next) => directoryHref(filters, next)}
            lang={lang}
          />
        </>
      )}
    </AdminPage>
  );
}
