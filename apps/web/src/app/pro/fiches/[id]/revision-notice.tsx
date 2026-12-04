"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT, useUi } from "@/components/lang-provider";
import { changedParts, formatDate, type OwnRevision } from "@/lib/listings";

/**
 * Where the last change of a published listing stands (ADR-008): waiting,
 * with a way to withdraw it; refused, with the reason; or approved. The same
 * for a request to delete it (approved, the listing is gone).
 */
export function RevisionNotice({
  listingId,
  revision,
  showApproved = true,
}: {
  listingId: string;
  revision: OwnRevision;
  /** An approval is told for a while, then forgotten. */
  showApproved?: boolean;
}) {
  const router = useRouter();
  const t = useT();
  const { lang } = useUi();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parts = changedParts(revision.proposed, lang);
  const what =
    parts.length > 0 ? parts.join(", ") : t("votre fiche", "your listing");
  const date = (iso: string) => formatDate(iso, lang);
  const deletion = revision.proposed.deletion === true;

  async function cancel() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/pro/listings/${listingId}/revision/cancel`,
        { method: "POST" },
      );
      if (response.ok || response.status === 404) {
        router.refresh();
      } else {
        const body = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        setError(
          body.message ??
            t(
              "Une erreur est survenue. Réessayez.",
              "Something went wrong. Try again.",
            ),
        );
      }
    } catch {
      setError(
        t(
          "Connexion impossible. Vérifiez votre réseau et réessayez.",
          "Cannot connect. Check your network and try again.",
        ),
      );
    }
    setPending(false);
  }

  if (deletion && revision.status === "PENDING") {
    return (
      <div
        role="status"
        className="flex flex-col gap-2 rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger"
      >
        <p className="font-semibold">
          {t("Demande de suppression en attente", "Deletion request pending")}
        </p>
        <p>
          {t(
            "L'équipe CornerGood va vérifier votre demande. En attendant, votre fiche reste visible par le public.",
            "The CornerGood team will check your request. Meanwhile, your listing stays visible to the public.",
          )}
        </p>
        <p className="text-xs">
          {t("Demandée le", "Requested on")} {date(revision.createdAt)}
        </p>
        {error && (
          <p role="alert" className="notice-error">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={() => void cancel()}
          disabled={pending}
          className="self-start underline"
        >
          {pending
            ? t("Annulation…", "Cancelling…")
            : t(
                "Annuler ma demande, garder ma fiche",
                "Cancel my request, keep my listing",
              )}
        </button>
      </div>
    );
  }

  if (deletion) {
    if (revision.status !== "REJECTED") return null;
    return (
      <div
        role="status"
        className="flex flex-col gap-1 rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger"
      >
        <p className="font-semibold">
          {t(
            "Votre demande de suppression n'a pas été acceptée. Motif :",
            "Your deletion request was not accepted. Reason:",
          )}
        </p>
        <p className="whitespace-pre-line">{revision.rejectionReason}</p>
        <p>
          {t("Votre fiche reste publiée.", "Your listing stays published.")}
        </p>
      </div>
    );
  }

  if (revision.status === "PENDING") {
    return (
      <div
        role="status"
        className="flex flex-col gap-2 rounded-xl bg-warn-bg px-3 py-2 text-sm text-warn"
      >
        <p className="font-semibold">
          {t(
            "Modifications en attente de validation",
            "Changes awaiting approval",
          )}
        </p>
        <p>
          {t(
            `Vous avez modifié ${what}. L'équipe CornerGood va vérifier ; en attendant, le public voit votre fiche telle qu'elle était.`,
            `You changed ${what}. The CornerGood team will check; meanwhile, the public sees your listing as it was.`,
          )}
        </p>
        <p className="text-xs">
          {t("Envoyé le", "Sent on")} {date(revision.createdAt)}
        </p>
        {error && (
          <p role="alert" className="notice-error">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={() => void cancel()}
          disabled={pending}
          className="self-start underline"
        >
          {pending
            ? t("Annulation…", "Cancelling…")
            : t("Annuler mes modifications", "Cancel my changes")}
        </button>
      </div>
    );
  }

  if (revision.status === "REJECTED") {
    return (
      <div
        role="status"
        className="flex flex-col gap-1 rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger"
      >
        <p className="font-semibold">
          {t(
            "Vos dernières modifications n'ont pas été acceptées. Motif :",
            "Your latest changes were not accepted. Reason:",
          )}
        </p>
        <p className="whitespace-pre-line">{revision.rejectionReason}</p>
        <p>
          {t(
            "Votre fiche reste publiée telle qu'elle était.",
            "Your listing stays published as it was.",
          )}
        </p>
      </div>
    );
  }

  if (!showApproved) return null;
  return (
    <p role="status" className="notice-success">
      {t(
        "Vos dernières modifications ont été validées",
        "Your latest changes were approved",
      )}
      {revision.decidedAt ? t(" le ", " on ") + date(revision.decidedAt) : ""}
      {t(
        " : elles sont visibles par le public.",
        ": they are visible to the public.",
      )}
    </p>
  );
}
