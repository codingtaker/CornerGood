import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { getUi } from "@/lib/lang";
import { linkLabel, presentLinks } from "@/lib/links";
import { categoryName, translator, type Lang } from "@/lib/ui-text";
import {
  ACTION_LABELS,
  ACTION_LABELS_EN,
  changedParts,
  formatDate,
  LOCATION_LABELS,
  LOCATION_LABELS_EN,
  SOURCE_LABELS,
  SOURCE_LABELS_EN,
  REVISION_ACTION_LABELS,
  REVISION_ACTION_LABELS_EN,
  DELETION_ACTION_LABELS,
  DELETION_ACTION_LABELS_EN,
  STATUS_LABELS,
  STATUS_LABELS_EN,
  VERIFICATION_LABELS,
  VERIFICATION_METHOD_LABELS,
  VERIFICATION_TONES,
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
import { EscalateControl } from "./escalate-control";
import { ListingDecision } from "./listing-decision";
import { PhotoReview } from "./photo-review";
import { RequestChanges } from "./request-changes";
import { RevisionComparison } from "./revision-comparison";
import { SuspensionControl } from "./suspension-control";
import { ArchiveControl } from "./archive-control";
import { VerificationControl } from "./verification-control";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return {
    title: t("Examen d'une fiche · CornerGood", "Listing review · CornerGood"),
  };
}

/** The creation of an assisted listing, with the actor's consent (ADR-012). */
function isAssistedCreation(entry: LogEntry): boolean {
  return entry.action === "EDIT" && entry.fromStatus === null;
}

function logLabel(entry: LogEntry, lang: Lang): string {
  const en = lang === "en";
  if (isAssistedCreation(entry)) {
    return en
      ? "Created for an actor without an account, with their consent"
      : "Créée pour un acteur sans compte, avec son accord";
  }
  return (
    (entry.deletion
      ? (en ? DELETION_ACTION_LABELS_EN : DELETION_ACTION_LABELS)[entry.action]
      : entry.revisionId
        ? (en ? REVISION_ACTION_LABELS_EN : REVISION_ACTION_LABELS)[
            entry.action
          ]
        : (en ? ACTION_LABELS_EN : ACTION_LABELS)[entry.action]) ?? entry.action
  );
}

const LOG_DOTS: Record<string, string> = {
  APPROVE: "bg-ok",
  APPROVE_MEDIA: "bg-ok",
  REJECT: "bg-danger",
  REJECT_MEDIA: "bg-danger",
  REQUEST_CHANGES: "bg-warn",
  SUSPEND: "bg-danger",
  REINSTATE: "bg-ok",
  VERIFY: "bg-ok",
  UNVERIFY: "bg-warn",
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
  const ui = await getUi();
  const lang = ui.lang;
  const t = translator(lang);
  const BACK = {
    href: "/admin/moderation",
    label: t("Fiches à examiner", "Listings to review"),
  };

  const response = await apiFetch(`/admin/listings/${encodeURIComponent(id)}`);
  if (response.status === 404) notFound();
  if (!response.ok) {
    return (
      <AdminPage>
        <PageHeading
          back={BACK}
          title={t("Examen d'une fiche", "Listing review")}
        />
        <Unavailable>
          {t(
            "La fiche est indisponible pour le moment.",
            "The listing is unavailable for now.",
          )}
        </Unavailable>
      </AdminPage>
    );
  }
  const { listing } = (await response.json()) as {
    listing: ModerationListing;
  };
  const admin = user.role === "ADMIN";
  const location = listing.location;
  const pending = listing.status === "PENDING";
  const suspended = listing.status === "SUSPENDED";
  // Published or suspended (ADR-071): its changes and photos wait for a decision.
  const live = listing.status === "PUBLISHED" || suspended;
  const photosDecidable = pending || live;
  const revision =
    live && listing.revision?.status === "PENDING" ? listing.revision : null;
  const pendingPhotos = listing.photos.filter(
    (photo) => photo.status === "PENDING",
  ).length;

  // A moderator's hand-over since the latest submission (UC24): the log
  // is newest first, so stop at the latest SUBMIT.
  const escalation = (() => {
    for (const entry of listing.log) {
      if (entry.action === "SUBMIT") return null;
      if (entry.action === "ESCALATE") return entry;
    }
    return null;
  })();
  const handOver = escalation ? (
    <div className="flex flex-col gap-1 rounded-lg bg-danger-bg/60 px-3 py-2 text-sm">
      <p className="font-medium text-danger">
        {t(
          `Transmise à l'administrateur par ${escalation.actor.name} le ${formatDate(escalation.at, lang)}`,
          `Handed to the administrator by ${escalation.actor.name} on ${formatDate(escalation.at, lang)}`,
        )}
      </p>
      {escalation.reason && (
        <p className="whitespace-pre-line">{escalation.reason}</p>
      )}
    </div>
  ) : admin ? null : (
    <>
      <p className="text-sm text-muted">
        {t(
          "Un doute ? Transmettez à l'administrateur avec une note : il est prévenu par e-mail et SMS.",
          "In doubt? Hand it to the administrator with a note: they are told by e-mail and SMS.",
        )}
      </p>
      <EscalateControl listingId={listing.id} />
    </>
  );

  const decision = revision?.proposed.deletion ? (
    <Panel
      title={t("Demande de suppression", "Deletion request")}
      tone="danger"
    >
      <p className="text-sm text-muted">
        {t(
          `Le professionnel demande la suppression de sa fiche depuis le ${formatDate(revision.createdAt, lang)}. Elle reste publique jusqu'à la décision. Validée, la fiche disparaît du site avec ses photos ; l'historique est conservé.`,
          `The professional has asked for the listing to be deleted since ${formatDate(revision.createdAt, lang)}. It stays public until the decision. Once approved, the listing disappears from the site with its photos; the history is kept.`,
        )}
      </p>
      {admin ? (
        <ListingDecision listingId={listing.id} kind="deletion" />
      ) : (
        <AdminOnly>
          {t(
            "Seul l'administrateur décide de la suppression.",
            "Only the administrator decides on the deletion.",
          )}
        </AdminOnly>
      )}
      {handOver}
    </Panel>
  ) : revision ? (
    <Panel title={t("Modifications proposées", "Proposed changes")} tone="warn">
      <p className="text-sm text-muted">
        {t(
          `Le professionnel a modifié ${changedParts(revision.proposed).join(", ")} le ${formatDate(revision.createdAt, lang)}. ${suspended ? "Validées, elles s'appliquent à la fiche, qui reste suspendue jusqu'à sa remise en ligne." : "La fiche publique reste inchangée jusqu'à la décision."}`,
          `The professional changed ${changedParts(revision.proposed, "en").join(", ")} on ${formatDate(revision.createdAt, lang)}. ${suspended ? "Once approved, they apply to the listing, which stays suspended until it is put back online." : "The public listing stays unchanged until the decision."}`,
        )}
      </p>
      {admin ? (
        <ListingDecision listingId={listing.id} kind="revision" />
      ) : (
        <AdminOnly>
          {t(
            "La validation ou le refus des modifications revient à l'administrateur.",
            "Approving or refusing the changes is up to the administrator.",
          )}
        </AdminOnly>
      )}
      {handOver}
    </Panel>
  ) : pending ? (
    <Panel title={t("Décision", "Decision")} tone={admin ? "warn" : undefined}>
      {admin ? (
        <ListingDecision listingId={listing.id} />
      ) : (
        <AdminOnly>
          {t(
            "Vous pouvez vérifier les photos et demander des corrections. La publication ou le refus de la fiche revient à l'administrateur.",
            "You can check the photos and ask for corrections. Publishing or refusing the listing is up to the administrator.",
          )}
        </AdminOnly>
      )}
      {handOver}
      {/* Lighter than a refusal, and the moderator's own decision (ADR-072). */}
      <div
        className="flex items-center gap-3 text-xs text-muted"
        aria-hidden="true"
      >
        <span className="h-px flex-1 bg-line" />
        {t("ou", "or")}
        <span className="h-px flex-1 bg-line" />
      </div>
      <p className="text-sm text-muted">
        {t(
          "Il manque peu de chose ? Renvoyez la fiche au professionnel avec ce qu'il faut corriger : elle redevient un brouillon qu'il renverra.",
          "Only a little is missing? Send the listing back to the professional with what to correct: it becomes a draft again, which they will send back.",
        )}
      </p>
      <RequestChanges listingId={listing.id} />
    </Panel>
  ) : null;

  // The reason of the suspension in force: the latest one in the log.
  const suspension = suspended
    ? listing.log.find((entry) => entry.action === "SUSPEND")
    : undefined;
  const suspensionPanel = live ? (
    <Panel
      title={
        suspended
          ? t("Fiche suspendue", "Listing suspended")
          : t("Suspendre la fiche", "Suspend the listing")
      }
      tone={suspended ? "danger" : undefined}
    >
      <p className="text-sm text-muted">
        {suspended
          ? t(
              `Suspendue le ${suspension ? formatDate(suspension.at, lang) : "—"} : la fiche n'apparaît plus dans la recherche, sur la carte ni sur sa page publique. Le professionnel lit le motif et peut proposer une correction.`,
              `Suspended on ${suspension ? formatDate(suspension.at, lang) : "—"}: the listing no longer appears in search, on the map or on its public page. The professional reads the reason and can propose a correction.`,
            )
          : t(
              "Une information fausse ou un abus signalé ? La suspension retire la fiche du site tout de suite, sans la supprimer.",
              "Wrong information or a reported abuse? Suspending takes the listing off the site at once, without deleting it.",
            )}
      </p>
      {suspension?.reason && (
        <p className="rounded-lg bg-foreground/5 px-3 py-2 text-sm whitespace-pre-line">
          {suspension.reason}
        </p>
      )}
      {admin ? (
        <SuspensionControl listingId={listing.id} suspended={suspended} />
      ) : (
        <AdminOnly>
          {t(
            "La suspension et la remise en ligne reviennent à l'administrateur.",
            "Suspending and putting back online are up to the administrator.",
          )}
        </AdminOnly>
      )}
    </Panel>
  ) : null;

  // Archived for good (ADR-087), by its professional or the administrator.
  const archived = listing.status === "ARCHIVED";
  const archiving = archived
    ? listing.log.find((entry) => entry.toStatus === "ARCHIVED")
    : undefined;
  const archivable = live || listing.status === "REJECTED";
  const archivePanel = archived ? (
    <Panel title={t("Fiche archivée", "Listing archived")} tone="danger">
      <p className="text-sm text-muted">
        {archiving
          ? t(
              `Archivée le ${formatDate(archiving.at, lang)} par ${archiving.actor.name} : elle n'apparaît plus sur le site ni dans la liste de son professionnel, et ses photos sont supprimées. L'historique est conservé.`,
              `Archived on ${formatDate(archiving.at, lang)} by ${archiving.actor.name}: it no longer appears on the site or in its professional's list, and its photos are deleted. The history is kept.`,
            )
          : t(
              "Elle n'apparaît plus sur le site ni dans la liste de son professionnel, et ses photos sont supprimées. L'historique est conservé.",
              "It no longer appears on the site or in its professional's list, and its photos are deleted. The history is kept.",
            )}
      </p>
      {archiving?.reason && (
        <p className="rounded-lg bg-foreground/5 px-3 py-2 text-sm whitespace-pre-line">
          {archiving.reason}
        </p>
      )}
    </Panel>
  ) : archivable ? (
    <Panel title={t("Archiver la fiche", "Archive the listing")}>
      <p className="text-sm text-muted">
        {t(
          "Activité fermée pour de bon, doublon, fiche abusive ? L'archivage est définitif : la fiche quitte le site et la liste de son professionnel, ses photos sont supprimées. Pour un retrait le temps d'une correction, suspendez plutôt.",
          "Closed for good, a duplicate, an abusive listing? Archiving is final: the listing leaves the site and its professional's list, its photos are deleted. To take it off while it is corrected, suspend it instead.",
        )}
      </p>
      {admin ? (
        <ArchiveControl listingId={listing.id} />
      ) : (
        <AdminOnly>
          {t(
            "L'archivage revient à l'administrateur.",
            "Archiving is up to the administrator.",
          )}
        </AdminOnly>
      )}
    </Panel>
  ) : null;

  // Checked by the team, apart from its publication (ADR-018, ADR-080).
  const verification = listing.verification;
  const verifiable = pending || live;
  const lastCheck = listing.log.find(
    (entry) => entry.action === "VERIFY" || entry.action === "UNVERIFY",
  );
  const verificationPanel = verifiable ? (
    <Panel
      title={t("Vérification", "Verification")}
      tone={verification.status === "VERIFICATION_PENDING" ? "warn" : undefined}
      aside={
        <Badge tone={VERIFICATION_TONES[verification.status] ?? "neutral"}>
          {VERIFICATION_LABELS[verification.status]
            ? t(...VERIFICATION_LABELS[verification.status])
            : verification.status}
        </Badge>
      }
    >
      <p className="text-sm text-muted">
        {verification.status === "VERIFIED" && verification.lastVerifiedAt
          ? t(
              `Vérifiée le ${formatDate(verification.lastVerifiedAt, lang)}. Le public voit « Informations vérifiées par CornerGood » avec cette date. Vérifiez-la de nouveau pour renouveler la date.`,
              `Verified on ${formatDate(verification.lastVerifiedAt, lang)}. The public sees “Information checked by CornerGood” with this date. Check it again to renew the date.`,
            )
          : verification.status === "VERIFICATION_PENDING"
            ? t(
                "Un signalement a été reçu depuis la dernière vérification. Appelez ou passez voir l'activité, puis dites ce que vous avez constaté.",
                "A report came in since the last check. Call or visit the activity, then say what you found.",
              )
            : t(
                "Après un appel ou une visite qui confirme les informations, marquez la fiche vérifiée : le public verra un badge avec la date.",
                "After a call or a visit that confirms the details, mark the listing verified: the public will see a badge with the date.",
              )}
      </p>
      {lastCheck && (
        <p className="text-sm">
          <span className="font-medium">
            {t("Dernier contrôle :", "Last check:")}{" "}
          </span>
          {lastCheck.verificationMethod &&
          VERIFICATION_METHOD_LABELS[lastCheck.verificationMethod]
            ? t(...VERIFICATION_METHOD_LABELS[lastCheck.verificationMethod])
            : "—"}
          , {formatDate(lastCheck.at, lang)} · {lastCheck.actor.name}
        </p>
      )}
      <VerificationControl
        listingId={listing.id}
        unverified={verification.status === "UNVERIFIED"}
      />
    </Panel>
  ) : null;

  return (
    <AdminPage>
      <PageHeading
        back={BACK}
        eyebrow={
          <>
            <Badge tone={LISTING_STATUS_TONES[listing.status] ?? "neutral"}>
              {t(STATUS_LABELS, STATUS_LABELS_EN)[listing.status] ??
                listing.status}
            </Badge>
            {revision?.proposed.deletion && (
              <Badge tone="danger">
                {t("Suppression demandée", "Deletion requested")}
              </Badge>
            )}
            {listing.assisted && (
              <Badge tone="neutral">{t("Sans compte", "No account")}</Badge>
            )}
            {verification.status !== "UNVERIFIED" && (
              <Badge
                tone={VERIFICATION_TONES[verification.status] ?? "neutral"}
              >
                {VERIFICATION_LABELS[verification.status]
                  ? t(...VERIFICATION_LABELS[verification.status])
                  : verification.status}
              </Badge>
            )}
            {revision && !revision.proposed.deletion && (
              <Badge tone="warn">
                {t("Modification proposée", "Change proposed")}
              </Badge>
            )}
            {pendingPhotos > 0 && (
              <Badge tone="warn">
                {t(
                  `${pendingPhotos} photo${pendingPhotos > 1 ? "s" : ""} à vérifier`,
                  `${pendingPhotos} photo${pendingPhotos > 1 ? "s" : ""} to check`,
                )}
              </Badge>
            )}
          </>
        }
        title={listing.name}
        subtitle={`${categoryName(ui, listing.category)} · ${
          listing.entityType === "BUSINESS"
            ? t("Activité", "Activity")
            : t("Lieu communautaire", "Community place")
        }`}
        actions={
          listing.status === "PUBLISHED" && (
            <>
              <Link
                href={`/fiches/${listing.slug}`}
                className="btn-secondary"
                target="_blank"
              >
                <Icon name="globe" size={18} />
                {t("Voir la page publique", "See the public page")}
              </Link>
              <Link
                href={`/admin/fiches/${encodeURIComponent(id)}/affiche`}
                className="btn-secondary"
              >
                {t("Autocollant à imprimer", "Sticker to print")}
              </Link>
            </>
          )
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {revision && !revision.proposed.deletion && (
            <Panel title={t("Ce qui change", "What changes")}>
              <RevisionComparison
                listing={listing}
                proposed={revision.proposed}
                lang={lang}
              />
            </Panel>
          )}

          <Panel
            title={
              revision
                ? t(
                    "Informations publiques actuelles",
                    "Current public details",
                  )
                : t("Informations", "Details")
            }
            aside={
              // Corrected at once by the administrator (ADR-073), once any
              // change of the professional has been decided.
              admin &&
              live &&
              !revision && (
                <Link
                  href={`/admin/fiches/${listing.id}/corriger`}
                  className="btn-secondary"
                >
                  <Icon name="pencil" size={18} />
                  {t("Corriger", "Correct")}
                </Link>
              )
            }
          >
            {listing.description ? (
              <p className="leading-relaxed whitespace-pre-line">
                {listing.description}
              </p>
            ) : (
              <p className="text-muted">
                {t("Pas de description.", "No description.")}
              </p>
            )}
            <Facts
              rows={[
                { label: t("Téléphone", "Phone"), value: listing.phone ?? "—" },
                { label: "WhatsApp", value: listing.whatsapp ?? "—" },
                ...(listing.email
                  ? [{ label: t("E-mail", "Email"), value: listing.email }]
                  : []),
                ...presentLinks(listing.links).map(({ kind, url }) => ({
                  label: linkLabel(kind, lang),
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
                  label: t("Compte", "Account"),
                  value: listing.owner ? (
                    <>
                      {listing.owner.name}
                      {listing.owner.phone && (
                        <span className="block text-sm text-muted">
                          {listing.owner.phone}
                        </span>
                      )}
                    </>
                  ) : listing.assisted ? (
                    <span className="text-muted">
                      {t(
                        "Sans compte : créée par l'administrateur",
                        "No account: created by the administrator",
                      )}
                    </span>
                  ) : (
                    <span className="text-muted">
                      {t("Compte supprimé", "Account deleted")}
                    </span>
                  ),
                },
              ]}
            />
          </Panel>

          {location && (
            <Panel
              title={t("Lieu", "Place")}
              aside={
                // Corrected at once by the administrator (ADR-098).
                admin &&
                live &&
                !revision &&
                location.type === "FIXED" && (
                  <Link
                    href={`/admin/fiches/${listing.id}/corriger#position`}
                    className="btn-secondary"
                  >
                    <Icon name="pin" size={18} />
                    {t("Corriger la position", "Correct the position")}
                  </Link>
                )
              }
            >
              <Facts
                rows={[
                  {
                    label: t("Type", "Kind"),
                    value: t(LOCATION_LABELS, LOCATION_LABELS_EN)[
                      location.type
                    ],
                  },
                  {
                    label: t("Commune", "Commune"),
                    value: location.commune.name,
                  },
                  ...(location.point
                    ? [
                        {
                          label: t("Position", "Position"),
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
                                  {t(SOURCE_LABELS, SOURCE_LABELS_EN)[
                                    location.source
                                  ] ?? location.source}
                                </span>
                              )}
                              {location.visibility === "APPROXIMATE" && (
                                <span className="block text-sm text-muted">
                                  {t(
                                    "Privée : le public ne verra qu'un secteur d'environ 500 m.",
                                    "Private: the public will only see an area of about 500 m.",
                                  )}
                                </span>
                              )}
                            </>
                          ),
                        },
                      ]
                    : []),
                  ...(location.addressHint
                    ? [
                        {
                          label: t("Repère", "Landmark"),
                          value: location.addressHint,
                        },
                      ]
                    : []),
                  ...(location.servedCommunes.length > 0
                    ? [
                        {
                          label: t("Intervient à", "Works in"),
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
            title={t("Photos", "Photos")}
            aside={
              <span className="text-sm text-muted">
                {t(
                  `${listing.photos.length} au total`,
                  `${listing.photos.length} in all`,
                )}
              </span>
            }
          >
            <PhotoReview photos={listing.photos} decidable={photosDecidable} />
          </Panel>
        </div>

        {/* On a phone, after the listing; on a computer, on the right. */}
        <aside className="flex flex-col gap-6 lg:sticky lg:top-24">
          {decision}
          {verificationPanel}
          {suspensionPanel}
          {archivePanel}
          <Panel title={t("Historique", "History")}>
            {listing.log.length === 0 ? (
              <p className="text-sm text-muted">
                {t("Aucune action.", "No action.")}
              </p>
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
                        {logLabel(entry, lang)}
                      </span>
                      <span className="text-muted">
                        {formatDate(entry.at, lang)} · {entry.actor.name}
                      </span>
                      {entry.verificationMethod &&
                        VERIFICATION_METHOD_LABELS[
                          entry.verificationMethod
                        ] && (
                          <span className="text-muted">
                            {t(
                              ...VERIFICATION_METHOD_LABELS[
                                entry.verificationMethod
                              ],
                            )}
                          </span>
                        )}
                      {entry.reason && !isAssistedCreation(entry) && (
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
