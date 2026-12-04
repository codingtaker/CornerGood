"use client";

import { useRouter } from "next/navigation";
import { useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import type { Translate } from "@/lib/ui-text";
import {
  MAX_REASON_LENGTH,
  PHOTO_STATUS_LABELS,
  PHOTO_STATUS_LABELS_EN,
  type OwnPhoto,
} from "@/lib/listings";
import { postAction } from "@/lib/admin-actions";

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-warn-bg text-warn",
  APPROVED: "bg-ok-bg text-ok",
  REJECTED: "bg-danger-bg text-danger",
};

const DOTS: Record<string, string> = {
  PENDING: "bg-warn",
  APPROVED: "bg-ok",
  REJECTED: "bg-danger",
};

function label(photo: OwnPhoto, index: number, t: Translate): string {
  return photo.kind === "ICON"
    ? t("Image de l'icône de la fiche", "Image of the listing's icon")
    : t(`Photo ${index + 1} de la fiche`, `Photo ${index + 1} of the listing`);
}

/**
 * Photos of a listing in a carousel: one photo at a time, of a reasonable
 * size, the others as thumbnails beneath. Each is validated or refused on its
 * own by a moderator or the administrator (ADR-039); the buttons only appear
 * on a photo awaiting a decision, on a listing sent for validation or
 * published. The carousel opens on the first photo awaiting a decision.
 */
export function PhotoReview({
  photos,
  decidable,
}: {
  photos: OwnPhoto[];
  decidable: boolean;
}) {
  const router = useRouter();
  const t = useT();
  const firstPending = photos.findIndex((photo) => photo.status === "PENDING");
  const [index, setIndex] = useState(Math.max(0, firstPending));
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (photos.length === 0) {
    return <p className="text-muted">{t("Aucune photo.", "No photo.")}</p>;
  }
  // A refresh may remove a photo: stay in range.
  const at = Math.min(index, photos.length - 1);
  const photo = photos[at];
  const many = photos.length > 1;
  const go = (next: number) => setIndex((next + photos.length) % photos.length);

  async function decide(action: "approve" | "reject") {
    const reason = reasons[photo.id] ?? "";
    if (action === "reject" && reason.trim() === "") {
      setErrors({
        [photo.id]: t(
          "Écrivez pourquoi la photo est refusée.",
          "Write why the photo is refused.",
        ),
      });
      return;
    }
    setPending(photo.id);
    setErrors({});
    const refused = await postAction(
      `/api/v1/admin/media/${photo.id}/${action}`,
      action === "reject" ? { reason } : {},
      t,
    );
    setPending(null);
    if (refused) setErrors({ [photo.id]: refused });
    router.refresh();
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!many) return;
    if (event.key === "ArrowLeft") go(at - 1);
    if (event.key === "ArrowRight") go(at + 1);
  }

  const counts = photos.reduce<Record<string, number>>((all, p) => {
    all[p.status] = (all[p.status] ?? 0) + 1;
    return all;
  }, {});

  return (
    <div className="flex flex-col gap-3">
      {(counts.PENDING ?? 0) > 0 && (
        <p className="text-sm text-warn">
          {t(
            `${counts.PENDING} photo${counts.PENDING > 1 ? "s" : ""} à vérifier`,
            `${counts.PENDING} photo${counts.PENDING > 1 ? "s" : ""} to check`,
          )}
        </p>
      )}

      <div
        role="group"
        aria-roledescription={t("carrousel", "carousel")}
        aria-label={t(
          `Photos de la fiche, ${at + 1} sur ${photos.length}`,
          `Photos of the listing, ${at + 1} of ${photos.length}`,
        )}
        tabIndex={many ? 0 : undefined}
        onKeyDown={onKey}
        className="relative overflow-hidden rounded-xl bg-[#1f1a17] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {/* Private and never cached: nothing for next/image to optimise. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={photo.id}
          src={`/api/v1/admin/media/${photo.id}`}
          alt={label(photo, at, t)}
          className="mx-auto h-64 w-full object-contain sm:h-80"
        />
        <span
          className={`absolute top-2 left-2 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[photo.status] ?? "bg-surface text-brown"}`}
        >
          {t(PHOTO_STATUS_LABELS, PHOTO_STATUS_LABELS_EN)[photo.status] ??
            photo.status}
        </span>
        <span className="absolute top-2 right-2 rounded-full bg-black/60 px-2.5 py-0.5 text-xs font-medium text-white">
          {at + 1} / {photos.length}
        </span>
        {many && (
          <>
            <button
              type="button"
              onClick={() => go(at - 1)}
              aria-label={t("Photo précédente", "Previous photo")}
              className="absolute top-1/2 left-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-brown shadow-soft"
            >
              <Icon name="arrowLeft" size={20} />
            </button>
            <button
              type="button"
              onClick={() => go(at + 1)}
              aria-label={t("Photo suivante", "Next photo")}
              className="absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-brown shadow-soft"
            >
              <Icon name="arrowRight" size={20} />
            </button>
          </>
        )}
      </div>

      {many && (
        <ul className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {photos.map((other, i) => (
            <li key={other.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={t(`Voir la photo ${i + 1}`, `See photo ${i + 1}`)}
                aria-current={i === at ? "true" : undefined}
                className={`relative block h-16 w-16 overflow-hidden rounded-lg border-2 ${
                  i === at ? "border-accent" : "border-transparent opacity-75"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/v1/admin/media/${other.id}`}
                  alt=""
                  className="h-full w-full bg-foreground/5 object-cover"
                />
                <span
                  aria-hidden="true"
                  className={`absolute right-1 bottom-1 h-2.5 w-2.5 rounded-full ring-2 ring-white ${DOTS[other.status] ?? "bg-muted"}`}
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="font-medium text-brown">
          {photo.kind === "ICON"
            ? t("Icône de la fiche", "Listing icon")
            : `Photo ${at + 1}`}
        </span>
        {photo.isCover && (
          <span className="text-muted">{t("Couverture", "Cover")}</span>
        )}
      </div>
      {photo.rejectionReason && (
        <p className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">
          {t("Refusée : ", "Refused: ")}
          {photo.rejectionReason}
        </p>
      )}

      {decidable && photo.status === "PENDING" && (
        <div className="flex flex-col gap-2 rounded-xl border border-line p-3 sm:flex-row sm:items-center">
          <input
            value={reasons[photo.id] ?? ""}
            onChange={(event) =>
              setReasons((current) => ({
                ...current,
                [photo.id]: event.target.value,
              }))
            }
            maxLength={MAX_REASON_LENGTH}
            placeholder={t("Motif, si vous refusez", "Reason, if you refuse")}
            aria-label={t(
              `Motif du refus de la photo ${at + 1}`,
              `Reason for refusing photo ${at + 1}`,
            )}
            className="field sm:flex-1"
          />
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button
              type="button"
              onClick={() => void decide("approve")}
              disabled={pending !== null}
              aria-label={t(
                `Valider la photo ${at + 1}`,
                `Approve photo ${at + 1}`,
              )}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-ok px-4 text-sm font-medium text-ok-bg disabled:opacity-60"
            >
              <Icon name="check" size={18} />
              {t("Valider", "Approve")}
            </button>
            <button
              type="button"
              onClick={() => void decide("reject")}
              disabled={pending !== null}
              aria-label={t(
                `Refuser la photo ${at + 1}`,
                `Refuse photo ${at + 1}`,
              )}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-danger px-4 text-sm font-medium text-danger disabled:opacity-60"
            >
              <Icon name="close" size={18} />
              {t("Refuser", "Refuse")}
            </button>
          </div>
        </div>
      )}
      {errors[photo.id] && (
        <p role="alert" className="notice-error">
          {errors[photo.id]}
        </p>
      )}
    </div>
  );
}
