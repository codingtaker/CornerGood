"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import { postAction } from "@/lib/admin-actions";
import { MAX_REASON_LENGTH } from "@/lib/listings";

/**
 * A moderator hands what waits to the administrator, who alone decides
 * (UC24, ADR-083), with a note on what to look at. The administrator is told
 * by e-mail and SMS. The API checks the role again.
 */
export function EscalateControl({ listingId }: { listingId: string }) {
  const t = useT();
  const router = useRouter();
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (note.trim() === "") {
      setError(
        t(
          "Écrivez ce que l'administrateur doit regarder.",
          "Write what the administrator should look at.",
        ),
      );
      return;
    }
    setPending(true);
    setError(null);
    const refused = await postAction(
      `/api/v1/admin/listings/${listingId}/escalate`,
      { note },
      t,
    );
    setPending(false);
    if (refused) setError(refused);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">
          {t("Note pour l'administrateur", "Note for the administrator")}
        </span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
          maxLength={MAX_REASON_LENGTH}
          placeholder={t(
            "Par exemple : les photos montrent un autre atelier que celui de l'adresse.",
            "For example: the photos show a different workshop from the one at the address.",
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
        <Icon name="arrowRight" size={18} />
        {pending
          ? t("Envoi…", "Sending…")
          : t("Transmettre à l'administrateur", "Hand to the administrator")}
      </button>
      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}
    </div>
  );
}
