import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import {
  formatDate,
  LOCATION_LABELS,
  type QueuedListing,
} from "@/lib/listings";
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

export const metadata: Metadata = { title: "File de modération · CornerGood" };

const PAGE_SIZE = 15;

function Request({ listing }: { listing: QueuedListing }) {
  if (listing.pendingDeletion)
    return <Badge tone="danger">Suppression demandée</Badge>;
  if (listing.pendingRevision)
    return <Badge tone="warn">Modification proposée</Badge>;
  return <Badge tone="accent">Nouvelle fiche</Badge>;
}

function where(listing: QueuedListing): string {
  return [
    listing.commune,
    listing.locationType && LOCATION_LABELS[listing.locationType],
  ]
    .filter(Boolean)
    .join(" · ");
}

function Photos({ count }: { count: number }) {
  return count > 0 ? (
    <span className="text-warn">{count} à vérifier</span>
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
  if (!user) redirect("/connexion?suivant=/admin/moderation");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;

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
        title="Fiches à examiner"
        subtitle="Les plus anciennes en premier : nouvelles fiches, modifications et demandes de suppression."
      />

      {listings === null && (
        <Unavailable>La file est indisponible pour le moment.</Unavailable>
      )}
      {listings?.length === 0 && (
        <EmptyState title="Aucune fiche n'attend de décision.">
          Les nouvelles demandes apparaîtront ici.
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
                    Fiche
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Demande
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Lieu
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Photos
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Depuis le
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
                      <Request listing={listing} />
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {where(listing) || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Photos count={listing.pendingPhotos} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {formatDate(listing.submittedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/fiches/${listing.id}`}
                        aria-label={`Examiner ${listing.name}`}
                        className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 font-medium text-accent hover:bg-cream"
                      >
                        Examiner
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
                    <Request listing={listing} />
                    {listing.pendingPhotos > 0 && (
                      <Badge tone="warn">
                        {listing.pendingPhotos} photo
                        {listing.pendingPhotos > 1 ? "s" : ""} à vérifier
                      </Badge>
                    )}
                  </span>
                  <span className="text-sm text-muted">
                    {[listing.category, where(listing)]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className="text-sm text-muted">
                    Depuis le {formatDate(listing.submittedAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ol>

          <Pagination
            {...view}
            hrefFor={(page) => `/admin/moderation?page=${page}`}
          />
        </>
      )}
    </AdminPage>
  );
}
