"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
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
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parts = changedParts(revision.proposed);
  const what = parts.length > 0 ? parts.join(", ") : "votre fiche";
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
        setError(body.message ?? "Une erreur est survenue. Réessayez.");
      }
    } catch {
      setError("Connexion impossible. Vérifiez votre réseau et réessayez.");
    }
    setPending(false);
  }

  if (deletion && revision.status === "PENDING") {
    return (
      <div
        role="status"
        className="flex flex-col gap-2 rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger"
      >
        <p className="font-semibold">Demande de suppression en attente</p>
        <p>
          L&apos;équipe CornerGood va vérifier votre demande. En attendant,
          votre fiche reste visible par le public.
        </p>
        <p className="text-xs">Demandée le {formatDate(revision.createdAt)}</p>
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
          {pending ? "Annulation…" : "Annuler ma demande, garder ma fiche"}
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
          Votre demande de suppression n&apos;a pas été acceptée. Motif :
        </p>
        <p className="whitespace-pre-line">{revision.rejectionReason}</p>
        <p>Votre fiche reste publiée.</p>
      </div>
    );
  }

  if (revision.status === "PENDING") {
    return (
      <div
        role="status"
        className="flex flex-col gap-2 rounded-xl bg-warn-bg px-3 py-2 text-sm text-warn"
      >
        <p className="font-semibold">Modifications en attente de validation</p>
        <p>
          Vous avez modifié {what}. L&apos;équipe CornerGood va vérifier ; en
          attendant, le public voit votre fiche telle qu&apos;elle était.
        </p>
        <p className="text-xs">Envoyé le {formatDate(revision.createdAt)}</p>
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
          {pending ? "Annulation…" : "Annuler mes modifications"}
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
          Vos dernières modifications n&apos;ont pas été acceptées. Motif :
        </p>
        <p className="whitespace-pre-line">{revision.rejectionReason}</p>
        <p>Votre fiche reste publiée telle qu&apos;elle était.</p>
      </div>
    );
  }

  if (!showApproved) return null;
  return (
    <p role="status" className="notice-success">
      Vos dernières modifications ont été validées
      {revision.decidedAt ? ` le ${formatDate(revision.decidedAt)}` : ""} :
      elles sont visibles par le public.
    </p>
  );
}
