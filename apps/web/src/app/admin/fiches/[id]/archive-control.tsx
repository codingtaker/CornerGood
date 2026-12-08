"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import { postAction } from "@/lib/admin-actions";
import { MAX_REASON_LENGTH } from "@/lib/listings";

/**
 * Archives a published, suspended or refused listing for good, with a
 * reason kept in the history (ADR-087). Only the administrator sees it; the
 * API checks it again.
 */
export function ArchiveControl({ listingId }: { listingId: string }) {
  const t = useT();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function archive() {
    if (reason.trim() === "") {
      setError(
        t(
          "Écrivez le motif de l'archivage : il reste dans l'historique.",
          "Write the reason for archiving: it stays in the history.",
        ),
      );
      return;
    }
    const question = t(
      "Archiver cette fiche pour de bon ? Elle disparaîtra du site et de la liste de son professionnel, et ses photos seront supprimées. Ce n'est pas réversible.",
      "Archive this listing for good? It will disappear from the site and from its professional's list, and its photos will be deleted. This cannot be undone.",
    );
    if (!window.confirm(question)) return;
    setPending(true);
    setError(null);
    const refused = await postAction(
      `/api/v1/admin/listings/${listingId}/archive`,
      { reason },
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
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">
          {t("Motif de l'archivage", "Reason for archiving")}
        </span>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          maxLength={MAX_REASON_LENGTH}
          placeholder={t(
            "Ex. : activité fermée pour de bon, confirmé par téléphone.",
            "E.g. the activity closed for good, confirmed by phone.",
          )}
          className="field"
        />
      </label>
      <button
        type="button"
        onClick={() => void archive()}
        disabled={pending}
        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-danger px-4 text-[0.9375rem] font-medium text-danger disabled:opacity-60"
      >
        <Icon name="close" size={18} />
        {pending
          ? t("Archivage…", "Archiving…")
          : t("Archiver la fiche", "Archive the listing")}
      </button>
      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}
    </div>
  );
}
