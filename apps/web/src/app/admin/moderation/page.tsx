import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { getUi } from "@/lib/lang";
import {
  formatDate,
  LOCATION_LABELS,
  LOCATION_LABELS_EN,
  type QueuedListing,
} from "@/lib/listings";
import { translator, type Lang, type Translate } from "@/lib/ui-text";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { AccessDenied } from "../access-denied";
import {
  AdminPage,
  Badge,
  EmptyState,
  PageHeading,
  Pagination,
  paginate,
  Unavailable,
} from "../admin-ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return {
    title: t(
      "File de modération · CornerGood",
      "Moderation queue · CornerGood",
    ),
  };
}

const PAGE_SIZE = 15;

/** What is asked, and whether a moderator handed it over (UC24). */
function Request({ listing, t }: { listing: QueuedListing; t: Translate }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <RequestKind listing={listing} t={t} />
      {listing.escalation && (
        <Badge tone="danger">
          {t(
            `Transmise par ${listing.escalation.by}`,
            `Handed over by ${listing.escalation.by}`,
          )}
        </Badge>
      )}
    </span>
  );
}

function RequestKind({ listing, t }: { listing: QueuedListing; t: Translate }) {
  if (listing.status === "SUSPENDED")
    return (
      <>
        <Badge tone="danger">{t("Suspendue", "Suspended")}</Badge>{" "}
        <RequestKind listing={{ ...listing, status: "PUBLISHED" }} t={t} />
      </>
    );
  if (listing.pendingDeletion)
    return (
      <Badge tone="danger">
        {t("Suppression demandée", "Deletion requested")}
      </Badge>
    );
  if (listing.pendingRevision)
    return (
      <Badge tone="warn">{t("Modification proposée", "Change proposed")}</Badge>
    );
  // A listing already online with only a photo to check is not new.
  if (listing.status && listing.status !== "PENDING") return null;
  return <Badge tone="accent">{t("Nouvelle fiche", "New listing")}</Badge>;
}

function where(listing: QueuedListing, lang: Lang): string {
  const labels = lang === "en" ? LOCATION_LABELS_EN : LOCATION_LABELS;
  return [listing.commune, listing.locationType && labels[listing.locationType]]
    .filter(Boolean)
    .join(" · ");
}

function Photos({ count, t }: { count: number; t: Translate }) {
  return count > 0 ? (
    <span className="text-warn">
      {t(`${count} à vérifier`, `${count} to check`)}
    </span>
  ) : (
    <span className="text-muted">—</span>
  );
}

/** Listings awaiting a decision, the oldest submission first (S4). */
export default async function ModerationQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/equipe/connexion?suivant=/admin/moderation");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const { lang } = await getUi();
  const t = translator(lang);

  const response = await apiFetch("/admin/moderation");
  const listings = response.ok
    ? ((await response.json()) as { listings: QueuedListing[] }).listings
    : null;
  const view = paginate(
    listings ?? [],
    Number((await searchParams).page ?? 1),
    PAGE_SIZE,
  );

  return (
    <AdminPage>
      <PageHeading
        title={t("Fiches à examiner", "Listings to review")}
        subtitle={t(
          "Les plus anciennes en premier : nouvelles fiches, modifications et demandes de suppression.",
          "Oldest first: new listings, changes and deletion requests.",
        )}
      />

      {listings === null && (
        <Unavailable>
          {t(
            "La file est indisponible pour le moment.",
            "The queue is unavailable for now.",
          )}
        </Unavailable>
      )}
      {listings?.length === 0 && (
        <EmptyState
          title={t(
            "Aucune fiche n'attend de décision.",
            "No listing is awaiting a decision.",
          )}
        >
          {t(
            "Les nouvelles demandes apparaîtront ici.",
            "New requests will appear here.",
          )}
        </EmptyState>
      )}

      {view.total > 0 && (
        <>
          {/* Computer: a table. */}
          <div className="card hidden overflow-hidden p-0 md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-foreground/[0.03] text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Fiche", "Listing")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Demande", "Request")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Lieu", "Place")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Photos
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Depuis le", "Since")}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {view.items.map((listing) => (
                  <tr key={listing.id} className="hover:bg-foreground/[0.03]">
                    <td className="px-4 py-3">
                      <span className="block font-medium text-brown">
                        {listing.name}
                      </span>
                      <span className="text-muted">{listing.category}</span>
                    </td>
                    <td className="px-4 py-3">
                      <Request listing={listing} t={t} />
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {where(listing, lang) || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Photos count={listing.pendingPhotos} t={t} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {formatDate(listing.submittedAt, lang)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/fiches/${listing.id}`}
                        aria-label={t(
                          `Examiner ${listing.name}`,
                          `Review ${listing.name}`,
                        )}
                        className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 font-medium text-accent hover:bg-cream"
                      >
                        {t("Examiner", "Review")}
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
            {view.items.map((listing) => (
              <li key={listing.id}>
                <Link
                  href={`/admin/fiches/${listing.id}`}
                  className="card flex flex-col gap-2 focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-brown">
                      {listing.name}
                    </span>
                    <Icon
                      name="arrowRight"
                      size={18}
                      className="mt-0.5 shrink-0 text-accent"
                    />
                  </span>
                  <span className="flex flex-wrap gap-2">
                    <Request listing={listing} t={t} />
                    {listing.pendingPhotos > 0 && (
                      <Badge tone="warn">
                        {t(
                          `${listing.pendingPhotos} photo${listing.pendingPhotos > 1 ? "s" : ""} à vérifier`,
                          `${listing.pendingPhotos} photo${listing.pendingPhotos > 1 ? "s" : ""} to check`,
                        )}
                      </Badge>
                    )}
                  </span>
                  <span className="text-sm text-muted">
                    {[listing.category, where(listing, lang)]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className="text-sm text-muted">
                    {t("Depuis le", "Since")}{" "}
                    {formatDate(listing.submittedAt, lang)}
                  </span>
                </Link>
              </li>
            ))}
          </ol>

          <Pagination
            {...view}
            hrefFor={(page) => `/admin/moderation?page=${page}`}
            lang={lang}
          />
        </>
      )}
    </AdminPage>
  );
}
