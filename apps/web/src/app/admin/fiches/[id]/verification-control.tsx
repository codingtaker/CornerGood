"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import { postAction } from "@/lib/admin-actions";
import { MAX_REASON_LENGTH, VERIFICATION_METHOD_LABELS } from "@/lib/listings";

/**
 * The team says how it checked a listing, by a visit or a call, then marks it
 * verified or not confirmed (ADR-080). Moderators and the administrator; a
 * note is optional to confirm, required not to (the next one must know why).
 */
export function VerificationControl({
  listingId,
  unverified,
}: {
  listingId: string;
  /** Already marked not verified: only confirming is left. */
  unverified: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [method, setMethod] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<"verify" | "unverify" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(action: "verify" | "unverify") {
    if (!method) {
      setError(
        t(
          "Choisissez comment la fiche a été vérifiée.",
          "Choose how the listing was checked.",
        ),
      );
      return;
    }
    if (action === "unverify" && note.trim() === "") {
      setError(
        t(
          "Écrivez ce qui n'a pas pu être confirmé.",
          "Write what could not be confirmed.",
        ),
      );
      return;
    }
    setPending(action);
    setError(null);
    const refused = await postAction(
      `/api/v1/admin/listings/${listingId}/${action}`,
      { method, note },
      t,
    );
    setPending(null);
    if (refused) setError(refused);
    else {
      setMethod(null);
      setNote("");
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">
          {t("Comment ?", "How?")}
        </legend>
        {Object.entries(VERIFICATION_METHOD_LABELS).map(([key, label]) => (
          <label
            key={key}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 has-[:checked]:border-accent"
          >
            <input
              type="radio"
              name={`verification-method-${listingId}`}
              value={key}
              checked={method === key}
              onChange={() => setMethod(key)}
              className="accent-accent"
            />
            <Icon
              name={key === "VISIT" ? "pin" : "phone"}
              size={18}
              className="text-muted"
            />
            <span className="text-sm">{t(...label)}</span>
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">
          {t("Note", "Note")}{" "}
          <span className="font-normal text-muted">
            {t("(obligatoire si non confirmée)", "(required if not confirmed)")}
          </span>
        </span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          maxLength={MAX_REASON_LENGTH}
          placeholder={t("Ce que vous avez constaté.", "What you found.")}
          className="field"
        />
      </label>
      <button
        type="button"
        onClick={() => void act("verify")}
        disabled={pending !== null}
        className="btn-primary w-full"
      >
        <Icon name="check" size={18} />
        {pending === "verify"
          ? t("Enregistrement…", "Saving…")
          : t("Marquer vérifiée", "Mark as verified")}
      </button>
      {!unverified && (
        <button
          type="button"
          onClick={() => void act("unverify")}
          disabled={pending !== null}
          className="btn-secondary w-full"
        >
          <Icon name="close" size={18} />
          {pending === "unverify"
            ? t("Enregistrement…", "Saving…")
            : t("Non confirmée", "Not confirmed")}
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
