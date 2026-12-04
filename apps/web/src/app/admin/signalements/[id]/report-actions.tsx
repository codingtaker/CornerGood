"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/components/lang-provider";
import { MAX_NOTE_LENGTH } from "@/lib/reports";
import { postAction } from "@/lib/admin-actions";

/**
 * t("Prendre en charge", "Take it on"), then "Résolu" or "Classé" with a note. Closing a
 * report never changes the listing: correct or suspend it on its own page.
 */
export function ReportActions({
  reportId,
  status,
}: {
  reportId: string;
  status: string;
}) {
  const router = useRouter();
  const t = useT();
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/v1/admin/reports/${reportId}`;

  async function act(action: "take" | "resolve" | "dismiss") {
    if (action !== "take" && note.trim() === "") {
      setError(
        t(
          "Notez ce qui a été constaté ou fait avant de clore.",
          "Note what was found or done before closing.",
        ),
      );
      return;
    }
    setPending(action);
    setError(null);
    const refused = await postAction(
      `${url}/${action}`,
      action === "take" ? {} : { note },
      t,
    );
    setPending(null);
    if (refused) setError(refused);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      {status === "OPEN" && (
        <button
          type="button"
          onClick={() => void act("take")}
          disabled={pending !== null}
          className="btn-secondary"
        >
          {pending === "take"
            ? t("Patientez…", "Please wait…")
            : t("Prendre en charge", "Take it on")}
        </button>
      )}
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">
          {t("Note de traitement", "Handling note")}
        </span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
          maxLength={MAX_NOTE_LENGTH}
          placeholder={t(
            "Ce qui a été vérifié, ce qui a été fait.",
            "What was checked, what was done.",
          )}
          className="field"
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => void act("resolve")}
          disabled={pending !== null}
          className="btn-primary"
        >
          {pending === "resolve"
            ? t("Patientez…", "Please wait…")
            : t("Résolu", "Resolved")}
        </button>
        <button
          type="button"
          onClick={() => void act("dismiss")}
          disabled={pending !== null}
          className="btn-secondary"
        >
          {pending === "dismiss"
            ? t("Patientez…", "Please wait…")
            : t("Classé", "Dismissed")}
        </button>
      </div>
      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}
    </div>
  );
}
