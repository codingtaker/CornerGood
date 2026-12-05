"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import { postAction } from "@/lib/admin-actions";
import { MAX_REASON_LENGTH } from "@/lib/listings";

/**
 * Suspends a published listing, with a reason its professional reads, or
 * puts a suspended one back online (ADR-010, ADR-071). Only the administrator
 * sees it; the API checks it again.
 */
export function SuspensionControl({
  listingId,
  suspended,
}: {
  listingId: string;
  suspended: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act() {
    if (!suspended && reason.trim() === "") {
      setError(
        t(
          "Écrivez le motif de la suspension : le professionnel le lira.",
          "Write the reason for the suspension: the professional will read it.",
        ),
      );
      return;
    }
    const question = suspended
      ? t(
          "Remettre cette fiche en ligne ? Elle redeviendra visible de tous.",
          "Put this listing back online? It will be visible to everyone again.",
        )
      : t(
          "Suspendre cette fiche ? Elle disparaîtra tout de suite de la recherche, de la carte et de sa page publique.",
          "Suspend this listing? It will disappear at once from search, the map and its public page.",
        );
    if (!window.confirm(question)) return;
    setPending(true);
    setError(null);
    const refused = await postAction(
      `/api/v1/admin/listings/${listingId}/${suspended ? "reinstate" : "suspend"}`,
      suspended ? {} : { reason },
      t,
    );
    setPending(false);
    if (refused) setError(refused);
    else setReason("");
    // Even refused: someone else may have decided in the meantime.
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      {suspended ? (
        <button
          type="button"
          onClick={() => void act()}
          disabled={pending}
          className="btn-primary w-full"
        >
          <Icon name="check" size={18} />
          {pending
            ? t("Remise en ligne…", "Putting back online…")
            : t("Remettre en ligne", "Put back online")}
        </button>
      ) : (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">
              {t("Motif de la suspension", "Reason for the suspension")}
            </span>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              maxLength={MAX_REASON_LENGTH}
              placeholder={t(
                "Ce qui ne va pas, en mots simples.",
                "What is wrong, in simple words.",
              )}
              className="field"
            />
          </label>
          <button
            type="button"
            onClick={() => void act()}
            disabled={pending}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-danger px-4 text-[0.9375rem] font-medium text-danger disabled:opacity-60"
          >
            <Icon name="close" size={18} />
            {pending
              ? t("Suspension…", "Suspending…")
              : t("Suspendre la fiche", "Suspend the listing")}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}
    </div>
  );
}
