"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import { postAction } from "@/lib/admin-actions";
import { MAX_REASON_LENGTH } from "@/lib/listings";

/**
 * Sends a listing under review back to its professional, with what to
 * correct (ADR-010, ADR-072). Lighter than a refusal; the moderator's own
 * decision as much as the administrator's. The API checks the role again.
 */
export function RequestChanges({ listingId }: { listingId: string }) {
  const t = useT();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (reason.trim() === "") {
      setError(
        t(
          "Écrivez ce qu'il faut corriger : le professionnel le lira.",
          "Write what needs correcting: the professional will read it.",
        ),
      );
      return;
    }
    if (
      !window.confirm(
        t(
          "Renvoyer cette fiche au professionnel ? Il la corrigera, puis la renverra pour validation.",
          "Send this listing back to the professional? They will correct it, then send it again for approval.",
        ),
      )
    ) {
      return;
    }
    setPending(true);
    setError(null);
    const refused = await postAction(
      `/api/v1/admin/listings/${listingId}/request-changes`,
      { reason },
      t,
    );
    setPending(false);
    if (refused) setError(refused);
    // Even refused: someone else may have decided in the meantime.
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">
          {t("Corrections demandées", "Corrections requested")}
        </span>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          maxLength={MAX_REASON_LENGTH}
          placeholder={t(
            "Par exemple : ajoutez une photo de l'atelier et vos horaires.",
            "For example: add a photo of the workshop and your opening hours.",
          )}
          className="field"
        />
      </label>
      <button
        type="button"
        onClick={() => void send()}
        disabled={pending}
        className="btn-secondary w-full"
      >
        <Icon name="pencil" size={18} />
        {pending
          ? t("Envoi…", "Sending…")
          : t("Demander des corrections", "Ask for corrections")}
      </button>
      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}
    </div>
  );
}
