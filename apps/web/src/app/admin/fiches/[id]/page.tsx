import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { LINK_FIELDS, presentLinks } from "@/lib/links";
import {
  ACTION_LABELS,
  changedParts,
  formatDate,
  LOCATION_LABELS,
  SOURCE_LABELS,
  REVISION_ACTION_LABELS,
  DELETION_ACTION_LABELS,
  STATUS_LABELS,
  type LogEntry,
  type ModerationListing,
} from "@/lib/listings";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { AccessDenied } from "../../access-denied";
import {
  AdminPage,
  Badge,
  Facts,
  LISTING_STATUS_TONES,
  PageHeading,
  Panel,
  Unavailable,
} from "../../admin-ui";
import { ListingDecision } from "./listing-decision";
import { PhotoReview } from "./photo-review";
import { RevisionComparison } from "./revision-comparison";

export const metadata: Metadata = { title: "Examen d'une fiche · CornerGood" };

const BACK = { href: "/admin/moderation", label: "Fiches à examiner" };

function logLabel(entry: LogEntry): string {
  return (
    (entry.deletion
      ? DELETION_ACTION_LABELS[entry.action]
      : entry.revisionId
        ? REVISION_ACTION_LABELS[entry.action]
        : ACTION_LABELS[entry.action]) ?? entry.action
  );
}

const LOG_DOTS: Record<string, string> = {
  APPROVE: "bg-ok",
  APPROVE_MEDIA: "bg-ok",
  REJECT: "bg-danger",
  REJECT_MEDIA: "bg-danger",
  ARCHIVE: "bg-muted",
};

/** A note for a moderator, where the administrator has buttons. */
function AdminOnly({ children }: { children: string }) {
  return (
    <p
      role="status"
      className="flex gap-2 rounded-xl bg-foreground/5 px-3 py-2.5 text-sm"
    >
      <Icon name="user" size={18} className="mt-0.5 shrink-0 text-muted" />
      {children}
    </p>
  );
}

/**
 * Everything needed to decide on one listing (S4). On a computer: the
 * listing on the left, the decision and the history on the right, always in
 * view. On a phone: the same, one under the other, the decision after the
 * listing, once it has been read.
 */
export default async function ReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/connexion?suivant=/admin/fiches/${id}`);
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;

  const response = await apiFetch(`/admin/listings/${encodeURIComponent(id)}`);
  if (response.status === 404) notFound();
  if (!response.ok) {
    return (
      <AdminPage>
        <PageHeading back={BACK} title="Examen d'une fiche" />
        <Unavailable>La fiche est indisponible pour le moment.</Unavailable>
      </AdminPage>
    );
  }
  const { listing } = (await response.json()) as {
    listing: ModerationListing;
  };
  const admin = user.role === "ADMIN";
  const location = listing.location;
  const pending = listing.status === "PENDING";
  const photosDecidable = pending || listing.status === "PUBLISHED";
  const revision =
    listing.status === "PUBLISHED" && listing.revision?.status === "PENDING"
      ? listing.revision
      : null;
  const pendingPhotos = listing.photos.filter(
    (photo) => photo.status === "PENDING",
  ).length;

  const decision = revision?.proposed.deletion ? (
    <Panel title="Demande de suppression" tone="danger">
      <p className="text-sm text-muted">
        Le professionnel demande la suppression de sa fiche depuis le{" "}
        {formatDate(revision.createdAt)}. Elle reste publique jusqu&apos;à la
        décision. Validée, la fiche disparaît du site avec ses photos ;
        l&apos;historique est conservé.
      </p>
      {admin ? (
        <ListingDecision listingId={listing.id} kind="deletion" />
      ) : (
        <AdminOnly>
          Seul l&apos;administrateur décide de la suppression.
        </AdminOnly>
      )}
    </Panel>
  ) : revision ? (
    <Panel title="Modifications proposées" tone="warn">
      <p className="text-sm text-muted">
        Le professionnel a modifié {changedParts(revision.proposed).join(", ")}{" "}
        le {formatDate(revision.createdAt)}. La fiche publique reste inchangée
        jusqu&apos;à la décision.
      </p>
      {admin ? (
        <ListingDecision listingId={listing.id} kind="revision" />
      ) : (
        <AdminOnly>
          La validation ou le refus des modifications revient à
          l&apos;administrateur.
        </AdminOnly>
      )}
    </Panel>
  ) : pending ? (
    admin ? (
      <Panel title="Décision" tone="warn">
        <ListingDecision listingId={listing.id} />
      </Panel>
    ) : (
      <Panel title="Décision">
        <AdminOnly>
          Vous pouvez vérifier les photos. La publication ou le refus de la
          fiche revient à l&apos;administrateur.
        </AdminOnly>
      </Panel>
    )
  ) : null;

  return (
    <AdminPage>
      <PageHeading
        back={BACK}
        eyebrow={
          <>
            <Badge tone={LISTING_STATUS_TONES[listing.status] ?? "neutral"}>
              {STATUS_LABELS[listing.status] ?? listing.status}
            </Badge>
            {revision?.proposed.deletion && (
              <Badge tone="danger">Suppression demandée</Badge>
            )}
            {revision && !revision.proposed.deletion && (
              <Badge tone="warn">Modification proposée</Badge>
            )}
            {pendingPhotos > 0 && (
              <Badge tone="warn">
                {pendingPhotos} photo{pendingPhotos > 1 ? "s" : ""} à vérifier
              </Badge>
            )}
          </>
        }
        title={listing.name}
        subtitle={`${listing.category.name} · ${
          listing.entityType === "BUSINESS" ? "Activité" : "Lieu communautaire"
        }`}
        actions={
          listing.status === "PUBLISHED" && (
            <Link
              href={`/fiches/${listing.slug}`}
              className="btn-secondary"
              target="_blank"
            >
              <Icon name="globe" size={18} />
              Voir la page publique
            </Link>
          )
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {revision && !revision.proposed.deletion && (
            <Panel title="Ce qui change">
              <RevisionComparison
                listing={listing}
                proposed={revision.proposed}
              />
            </Panel>
          )}

          <Panel
            title={
              revision ? "Informations publiques actuelles" : "Informations"
            }
          >
            {listing.description ? (
              <p className="leading-relaxed whitespace-pre-line">
                {listing.description}
              </p>
            ) : (
              <p className="text-muted">Pas de description.</p>
            )}
            <Facts
              rows={[
                { label: "Téléphone", value: listing.phone ?? "—" },
                { label: "WhatsApp", value: listing.whatsapp ?? "—" },
                ...(listing.email
                  ? [{ label: "E-mail", value: listing.email }]
                  : []),
                ...presentLinks(listing.links).map(({ kind, url }) => ({
                  label: LINK_FIELDS[kind].label,
                  value: (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="break-all text-accent underline"
                    >
                      {url}
                    </a>
                  ),
                })),
                {
                  label: "Compte",
                  value: listing.owner ? (
                    <>
                      {listing.owner.name}
                      {listing.owner.phone && (
                        <span className="block text-sm text-muted">
                          {listing.owner.phone}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-muted">Compte supprimé</span>
                  ),
                },
              ]}
            />
          </Panel>

          {location && (
            <Panel title="Lieu">
              <Facts
                rows={[
                  { label: "Type", value: LOCATION_LABELS[location.type] },
                  { label: "Commune", value: location.commune.name },
                  ...(location.point
                    ? [
                        {
                          label: "Position",
                          value: (
                            <>
                              <span className="font-mono text-sm">
                                {location.point.lat.toFixed(5)},{" "}
                                {location.point.lng.toFixed(5)}
                              </span>
                              {location.accuracyM !== null &&
                                ` (± ${location.accuracyM} m)`}
                              {location.source && (
                                <span className="block text-sm text-muted">
                                  {SOURCE_LABELS[location.source] ??
                                    location.source}
                                </span>
                              )}
                              {location.visibility === "APPROXIMATE" && (
                                <span className="block text-sm text-muted">
                                  Privée : le public ne verra qu&apos;un secteur
                                  d&apos;environ 500 m.
                                </span>
                              )}
                            </>
                          ),
                        },
                      ]
                    : []),
                  ...(location.addressHint
                    ? [{ label: "Repère", value: location.addressHint }]
                    : []),
                  ...(location.servedCommunes.length > 0
                    ? [
                        {
                          label: "Intervient à",
                          value: location.servedCommunes
                            .map((c) => c.name)
                            .join(", "),
                        },
                      ]
                    : []),
                ]}
              />
            </Panel>
          )}

          <Panel
            title="Photos"
            aside={
              <span className="text-sm text-muted">
                {listing.photos.length} au total
              </span>
            }
          >
            <PhotoReview photos={listing.photos} decidable={photosDecidable} />
          </Panel>
        </div>

        {/* On a phone, after the listing; on a computer, on the right. */}
        <aside className="flex flex-col gap-6 lg:sticky lg:top-24">
          {decision}
          <Panel title="Historique">
            {listing.log.length === 0 ? (
              <p className="text-sm text-muted">Aucune action.</p>
            ) : (
              <ol className="flex flex-col">
                {listing.log.map((entry, i) => (
                  <li key={entry.id} className="relative flex gap-3 pb-4">
                    {i < listing.log.length - 1 && (
                      <span
                        aria-hidden="true"
                        className="absolute top-3 bottom-0 left-[5px] w-px bg-line"
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className={`relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-surface ${LOG_DOTS[entry.action] ?? "bg-accent"}`}
                    />
                    <div className="flex min-w-0 flex-col text-sm">
                      <span className="font-medium text-brown">
                        {logLabel(entry)}
                      </span>
                      <span className="text-muted">
                        {formatDate(entry.at)} · {entry.actor.name}
                      </span>
                      {entry.reason && (
                        <span className="mt-1 rounded-lg bg-foreground/5 px-2 py-1 whitespace-pre-line">
                          {entry.reason}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </aside>
      </div>
    </AdminPage>
  );
}
