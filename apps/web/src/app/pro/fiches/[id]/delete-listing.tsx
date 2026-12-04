"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";

/**
 * "Supprimer cette fiche", with a plain confirmation first. A draft or a
 * refused listing goes at once; a published one waits for the
 * administrator's agreement and stays public meanwhile.
 */
export function DeleteListing({
  listingId,
  published,
  hasPendingChange = false,
}: {
  listingId: string;
  published: boolean;
  /** Changes waiting for validation, which the request replaces. */
  hasPendingChange?: boolean;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/pro/listings/${listingId}/deletion`,
        { method: "POST" },
      );
      if (response.ok) {
        const body = (await response.json()) as { listing: unknown };
        if (body.listing === null) {
          router.replace("/pro?supprimee=1");
        } else {
          setAsking(false);
        }
        router.refresh();
        setPending(false);
        return;
      }
      const body = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      setError(body.message ?? "Une erreur est survenue. Réessayez.");
    } catch {
      setError("Connexion impossible. Vérifiez votre réseau et réessayez.");
    }
    setPending(false);
  }

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="flex items-center justify-center gap-2 self-center py-2 text-sm font-medium text-danger underline"
      >
        <Icon name="trash" size={16} />
        Supprimer cette fiche
      </button>
    );
  }

  return (
    <section
      aria-labelledby="delete-listing-title"
      className="flex flex-col gap-3 rounded-xl border-2 border-danger bg-danger-bg p-3 text-sm text-danger"
    >
      <h2 id="delete-listing-title" className="font-semibold">
        Supprimer cette fiche ?
      </h2>
      {published ? (
        <>
          <p>
            L&apos;équipe CornerGood va vérifier votre demande. En attendant,
            votre fiche reste visible par le public.
          </p>
          <p>
            Une fois la suppression validée, la fiche et ses photos
            disparaissent définitivement.
          </p>
          {hasPendingChange && (
            <p>Vos modifications en attente seront annulées.</p>
          )}
        </>
      ) : (
        <p>
          La fiche et ses photos seront supprimées définitivement. Personne ne
          l&apos;a encore vue.
        </p>
      )}
      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => void confirm()}
        disabled={pending}
        className="min-h-11 rounded-xl bg-danger px-4 py-2 font-semibold text-on-danger disabled:opacity-60"
      >
        {pending
          ? "Patientez…"
          : published
            ? "Oui, demander la suppression"
            : "Oui, supprimer"}
      </button>
      <button
        type="button"
        onClick={() => setAsking(false)}
        disabled={pending}
        className="btn-secondary"
      >
        Non, garder ma fiche
      </button>
    </section>
  );
}
