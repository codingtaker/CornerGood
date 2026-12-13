import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { displayPhone } from "@/lib/contact-links";
import { getUi } from "@/lib/lang";
import { formatDate } from "@/lib/listings";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { translator } from "@/lib/ui-text";
import { AccessDenied } from "../access-denied";
import {
  AdminPage,
  Badge,
  EmptyState,
  PageHeading,
  Pagination,
  Panel,
  Unavailable,
} from "../admin-ui";
import { AdminOnly } from "../admin-only";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return { title: t("Comptes · CornerGood", "Accounts · CornerGood") };
}

interface AccountSummary {
  id: string;
  fullName: string;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  listings: number;
}

interface Filters {
  q: string;
  etat: string;
}

const STATES: { value: string; api: string; label: [string, string] }[] = [
  { value: "", api: "", label: ["Tous", "All"] },
  { value: "actifs", api: "active", label: ["Actifs", "Active"] },
  {
    value: "desactives",
    api: "inactive",
    label: ["Désactivés", "Deactivated"],
  },
];

function accountsHref(filters: Filters, page = 1): string {
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  if (filters.etat) query.set("etat", filters.etat);
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return `/admin/comptes${text ? `?${text}` : ""}`;
}

/**
 * Professional accounts (ADR-078), for the administrator: find a person who
 * calls, see their listings, deactivate or reactivate the account.
 */
export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; etat?: string; page?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/equipe/connexion?suivant=/admin/comptes");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const { lang } = await getUi();
  const t = translator(lang);
  if (user.role !== "ADMIN") {
    return (
      <AdminOnly
        title={t("Comptes", "Accounts")}
        text={t(
          "La gestion des comptes est réservée à l'administrateur.",
          "Managing accounts is for the administrator only.",
        )}
      />
    );
  }

  const params = await searchParams;
  const state = STATES.find((s) => s.value === params.etat) ?? STATES[0];
  const filters: Filters = {
    q: (params.q ?? "").trim().slice(0, 100),
    etat: state.value,
  };
  const page = /^\d{1,5}$/.test(params.page ?? "") ? Number(params.page) : 1;
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  if (state.api) query.set("status", state.api);
  if (page > 1) query.set("page", String(page));

  const response = await apiFetch(`/admin/accounts?${query.toString()}`);
  const result = response.ok
    ? ((await response.json()) as {
        accounts: AccountSummary[];
        meta: { page: number; limit: number; total: number };
      })
    : null;
  const filtered = Boolean(filters.q || filters.etat);
  const view = result && {
    page: result.meta.page,
    pages: Math.max(1, Math.ceil(result.meta.total / result.meta.limit)),
    first: (result.meta.page - 1) * result.meta.limit + 1,
    last: (result.meta.page - 1) * result.meta.limit + result.accounts.length,
    total: result.meta.total,
  };
  const stateBadge = (account: AccountSummary) =>
    account.isActive ? (
      <Badge tone="ok">{t("Actif", "Active")}</Badge>
    ) : (
      <Badge tone="danger">{t("Désactivé", "Deactivated")}</Badge>
    );

  return (
    <AdminPage>
      <PageHeading
        title={t("Comptes", "Accounts")}
        subtitle={t(
          "Les comptes des professionnels. Les comptes de l'équipe sont dans « Équipe ».",
          "The professionals' accounts. The team's accounts are under “Team”.",
        )}
      />

      <Panel>
        <form
          role="search"
          method="get"
          className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end"
        >
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">
              {t("Nom ou numéro", "Name or number")}
            </span>
            <input
              name="q"
              type="search"
              defaultValue={filters.q}
              maxLength={100}
              placeholder={t("Ex. : Kossi ou 90 12", "E.g. Kossi or 90 12")}
              className="field"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t("État", "State")}</span>
            <select name="etat" defaultValue={filters.etat} className="field">
              {STATES.map((s) => (
                <option key={s.value} value={s.value}>
                  {t(...s.label)}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <button type="submit" className="btn-primary">
              <Icon name="search" size={18} />
              {t("Chercher", "Search")}
            </button>
            {filtered && (
              <Link href="/admin/comptes" className="btn-secondary">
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
        <EmptyState title={t("Aucun compte ici.", "No account here.")}>
          {filtered
            ? t(
                "Changez ou effacez la recherche.",
                "Change or clear the search.",
              )
            : t(
                "Aucun professionnel ne s'est encore inscrit.",
                "No professional has signed up yet.",
              )}
        </EmptyState>
      )}
      {result && view && result.accounts.length > 0 && (
        <>
          {/* Computer: a table. */}
          <div className="card hidden overflow-hidden p-0 md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t("Comptes", "Accounts")}</caption>
              <thead className="border-b border-line bg-foreground/[0.03] text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Professionnel", "Professional")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("État", "State")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Fiches", "Listings")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Inscription", "Signed up")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Dernière connexion", "Last sign-in")}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.accounts.map((account) => (
                  <tr key={account.id} className="hover:bg-foreground/[0.03]">
                    <td className="px-4 py-3">
                      <span className="block font-medium text-brown">
                        {account.fullName}
                      </span>
                      {account.phone && (
                        <span className="text-xs text-muted tabular-nums">
                          {displayPhone(account.phone)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">{stateBadge(account)}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {account.listings}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {formatDate(account.createdAt, lang)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {account.lastLoginAt
                        ? formatDate(account.lastLoginAt, lang)
                        : t("Jamais", "Never")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/comptes/${account.id}`}
                        aria-label={t(
                          `Ouvrir le compte de ${account.fullName}`,
                          `Open ${account.fullName}'s account`,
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

          {/* Phone: one card per account. */}
          <ol className="flex flex-col gap-3 md:hidden">
            {result.accounts.map((account) => (
              <li key={account.id}>
                <Link
                  href={`/admin/comptes/${account.id}`}
                  className="card flex flex-col gap-2 focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="flex items-center justify-between gap-2">
                    {stateBadge(account)}
                    <span className="text-xs text-muted">
                      {t(
                        `${account.listings} fiche(s)`,
                        `${account.listings} listing(s)`,
                      )}
                    </span>
                  </span>
                  <span className="font-semibold text-brown">
                    {account.fullName}
                  </span>
                  {account.phone && (
                    <span className="text-sm text-muted tabular-nums">
                      {displayPhone(account.phone)}
                    </span>
                  )}
                  <span className="text-xs text-muted">
                    {t("Dernière connexion :", "Last sign-in:")}{" "}
                    {account.lastLoginAt
                      ? formatDate(account.lastLoginAt, lang)
                      : t("jamais", "never")}
                  </span>
                </Link>
              </li>
            ))}
          </ol>

          <Pagination
            {...view}
            hrefFor={(next) => accountsHref(filters, next)}
            lang={lang}
          />
        </>
      )}
    </AdminPage>
  );
}
