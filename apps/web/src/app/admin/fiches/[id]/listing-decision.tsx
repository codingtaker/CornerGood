"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { postAction } from "@/lib/admin-actions";
import { MAX_REASON_LENGTH } from "@/lib/listings";

/**
 * "Publier" or "Rejeter avec motif" for a listing under review. Only the
 * administrator decides (ADR-010); the API checks it again.
 */
export function ListingDecision({ listingId }: { listingId: string }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/v1/admin/listings/${listingId}`;

  async function decide(action: "approve" | "reject") {
    if (action === "reject" && reason.trim() === "") {
      setError("Écrivez le motif du refus : le professionnel le lira.");
      return;
    }
    if (
      action === "approve" &&
      !window.confirm("Publier cette fiche ? Elle sera visible de tous.")
    ) {
      return;
    }
    setPending(action);
    setError(null);
    const refused = await postAction(
      `${url}/${action}`,
      action === "reject" ? { reason } : {},
    );
    setPending(null);
    if (refused) setError(refused);
    // Even refused: someone else may have decided in the meantime.
    router.refresh();
  }

  return (
    <section className="card flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Décision</h2>
      <button
        type="button"
        onClick={() => void decide("approve")}
        disabled={pending !== null}
        className="btn-primary"
      >
        {pending === "approve" ? "Publication…" : "Publier"}
      </button>
      <label className="flex flex-col gap-1">
        <span className="font-medium">Motif du refus</span>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          maxLength={MAX_REASON_LENGTH}
          placeholder="Ce qu'il faut corriger, en mots simples."
          className="field"
        />
      </label>
      <button
        type="button"
        onClick={() => void decide("reject")}
        disabled={pending !== null}
        className="rounded-2xl border border-red-700 px-4 py-3 font-semibold text-red-700 disabled:opacity-60"
      >
        {pending === "reject" ? "Refus…" : "Rejeter avec motif"}
      </button>
      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}
    </section>
  );
}
