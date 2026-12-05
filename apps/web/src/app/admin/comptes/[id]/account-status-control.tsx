"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import { postAction } from "@/lib/admin-actions";

const MAX_REASON_LENGTH = 500;

/**
 * Deactivates a professional account, with a reason kept in its history, or
 * reactivates it (ADR-078). The administrator alone sees it; the API checks
 * it again.
 */
export function AccountStatusControl({
  accountId,
  active,
  publishedListings,
}: {
  accountId: string;
  active: boolean;
  /** Published listings that a deactivation suspends. */
  publishedListings: number;
}) {
  const t = useT();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act() {
    if (active && reason.trim() === "") {
      setError(
        t(
          "Écrivez le motif de la désactivation : il reste dans l'historique du compte.",
          "Write the reason for the deactivation: it stays in the account's history.",
        ),
      );
      return;
    }
    const question = active
      ? t(
          `Désactiver ce compte ? La personne ne pourra plus se connecter et ${publishedListings} fiche(s) publiée(s) seront suspendues.`,
          `Deactivate this account? The person will no longer be able to sign in and ${publishedListings} published listing(s) will be suspended.`,
        )
      : t(
          "Réactiver ce compte ? La personne pourra de nouveau se connecter. Ses fiches suspendues le restent.",
          "Reactivate this account? The person will be able to sign in again. Their suspended listings stay suspended.",
        );
    if (!window.confirm(question)) return;
    setPending(true);
    setError(null);
    const refused = await postAction(
      `/api/v1/admin/accounts/${accountId}/${active ? "deactivate" : "reactivate"}`,
      reason.trim() ? { reason } : {},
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
      <p className="text-sm text-muted">
        {active
          ? t(
              `La personne ne pourra plus se connecter, ses sessions se ferment tout de suite et ses ${publishedListings} fiche(s) publiée(s) seront suspendues.`,
              `The person will no longer be able to sign in, their sessions close at once and their ${publishedListings} published listing(s) will be suspended.`,
            )
          : t(
              "La personne pourra de nouveau se connecter. Ses fiches suspendues le restent : remettez-les en ligne une par une si elles sont correctes.",
              "The person will be able to sign in again. Their suspended listings stay suspended: put them back online one by one if they are correct.",
            )}
      </p>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">
          {active
            ? t("Motif de la désactivation", "Reason for the deactivation")
            : t("Motif (facultatif)", "Reason (optional)")}
        </span>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          maxLength={MAX_REASON_LENGTH}
          placeholder={t(
            "Ce qui justifie la décision, en mots simples.",
            "What justifies the decision, in simple words.",
          )}
          className="field"
        />
      </label>
      {active ? (
        <button
          type="button"
          onClick={() => void act()}
          disabled={pending}
          className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-danger px-4 text-[0.9375rem] font-medium text-danger disabled:opacity-60"
        >
          <Icon name="close" size={18} />
          {pending
            ? t("Désactivation…", "Deactivating…")
            : t("Désactiver le compte", "Deactivate the account")}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void act()}
          disabled={pending}
          className="btn-primary w-full"
        >
          <Icon name="check" size={18} />
          {pending
            ? t("Réactivation…", "Reactivating…")
            : t("Réactiver le compte", "Reactivate the account")}
        </button>
      )}
      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}
    </div>
  );
}
