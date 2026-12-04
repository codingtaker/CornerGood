"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { useT, useUi } from "@/components/lang-provider";
import { postAction } from "@/lib/admin-actions";
import { MAX_REASON_LENGTH } from "@/lib/listings";

const WORDING_EN: typeof WORDING = {
  listing: {
    approve: "Publish",
    approving: "Publishing…",
    confirm: "Publish this listing? It will be visible to everyone.",
    reject: "Refuse with a reason",
  },
  revision: {
    approve: "Approve the changes",
    approving: "Approving…",
    confirm: "Approve these changes? They will replace the public listing.",
    reject: "Refuse the changes",
  },
  deletion: {
    approve: "Delete the listing",
    approving: "Deleting…",
    confirm:
      "Delete this listing? It will disappear from the site with its photos, for good.",
    reject: "Refuse the deletion",
  },
};

const WORDING = {
  listing: {
    approve: "Publier",
    approving: "Publication…",
    confirm: "Publier cette fiche ? Elle sera visible de tous.",
    reject: "Rejeter avec motif",
  },
  revision: {
    approve: "Valider les modifications",
    approving: "Validation…",
    confirm:
      "Valider ces modifications ? Elles remplaceront la fiche publique.",
    reject: "Refuser les modifications",
  },
  deletion: {
    approve: "Supprimer la fiche",
    approving: "Suppression…",
    confirm:
      "Supprimer cette fiche ? Elle disparaîtra du site avec ses photos, définitivement.",
    reject: "Refuser la suppression",
  },
};

/**
 * "Publier" or "Rejeter avec motif" for a listing under review, or for the
 * change proposed for a published one (ADR-008), or for the request to
 * delete it (both answered on the revision route). Only the administrator
 * decides (ADR-010); the API checks it again.
 */
export function ListingDecision({
  listingId,
  kind = "listing",
}: {
  listingId: string;
  kind?: "listing" | "revision" | "deletion";
}) {
  const t = useT();
  const { lang } = useUi();
  const words = (lang === "en" ? WORDING_EN : WORDING)[kind];
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/v1/admin/listings/${listingId}${kind === "listing" ? "" : "/revision"}`;

  async function decide(action: "approve" | "reject") {
    if (action === "reject" && reason.trim() === "") {
      setError(
        t(
          "Écrivez le motif du refus : le professionnel le lira.",
          "Write the reason for the refusal: the professional will read it.",
        ),
      );
      return;
    }
    if (action === "approve" && !window.confirm(words.confirm)) {
      return;
    }
    setPending(action);
    setError(null);
    const refused = await postAction(
      `${url}/${action}`,
      action === "reject" ? { reason } : {},
      t,
    );
    setPending(null);
    if (refused) setError(refused);
    // Even refused: someone else may have decided in the meantime.
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={() => void decide("approve")}
        disabled={pending !== null}
        className="btn-primary w-full"
      >
        <Icon name="check" size={18} />
        {pending === "approve" ? words.approving : words.approve}
      </button>
      <div
        className="flex items-center gap-3 text-xs text-muted"
        aria-hidden="true"
      >
        <span className="h-px flex-1 bg-line" />
        {t("ou", "or")}
        <span className="h-px flex-1 bg-line" />
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">
          {t("Motif du refus", "Reason for the refusal")}
        </span>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          maxLength={MAX_REASON_LENGTH}
          placeholder={t(
            "Ce qu'il faut corriger, en mots simples.",
            "What needs correcting, in simple words.",
          )}
          className="field"
        />
      </label>
      <button
        type="button"
        onClick={() => void decide("reject")}
        disabled={pending !== null}
        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-danger px-4 text-[0.9375rem] font-medium text-danger disabled:opacity-60"
      >
        <Icon name="close" size={18} />
        {pending === "reject" ? t("Refus…", "Refusing…") : words.reject}
      </button>
      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}
    </div>
  );
}
