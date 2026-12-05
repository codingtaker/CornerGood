"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";

/**
 * "Supprimer cette fiche", with a plain confirmation first. A draft or a
 * refused listing goes at once, and so does a suspended one (ADR-071); a
 * published one waits for the administrator's agreement and stays public
 * meanwhile.
 */
export function DeleteListing({
  listingId,
  published,
  suspended = false,
  hasPendingChange = false,
}: {
  listingId: string;
  published: boolean;
  /** Off the site already: it goes at once, like a draft. */
  suspended?: boolean;
  /** Changes waiting for validation, which the request replaces. */
  hasPendingChange?: boolean;
}) {
  const router = useRouter();
  const t = useT();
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
      setError(
        body.message ??
          t(
            "Une erreur est survenue. Réessayez.",
            "Something went wrong. Try again.",
          ),
      );
    } catch {
      setError(
        t(
          "Connexion impossible. Vérifiez votre réseau et réessayez.",
          "Cannot connect. Check your network and try again.",
        ),
      );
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
        {t("Supprimer cette fiche", "Delete this listing")}
      </button>
    );
  }

  return (
    <section
      aria-labelledby="delete-listing-title"
      className="flex flex-col gap-3 rounded-xl border-2 border-danger bg-danger-bg p-3 text-sm text-danger"
    >
      <h2 id="delete-listing-title" className="font-semibold">
        {t("Supprimer cette fiche ?", "Delete this listing?")}
      </h2>
      {published ? (
        <>
          <p>
            {t(
              "L'équipe CornerGood va vérifier votre demande. En attendant, votre fiche reste visible par le public.",
              "The CornerGood team will check your request. Meanwhile, your listing stays visible to the public.",
            )}
          </p>
          <p>
            {t(
              "Une fois la suppression validée, la fiche et ses photos disparaissent définitivement.",
              "Once the deletion is approved, the listing and its photos disappear for good.",
            )}
          </p>
          {hasPendingChange && (
            <p>
              {t(
                "Vos modifications en attente seront annulées.",
                "Your pending changes will be cancelled.",
              )}
            </p>
          )}
        </>
      ) : (
        <p>
          {suspended
            ? t(
                "La fiche et ses photos seront supprimées définitivement.",
                "The listing and its photos will be deleted for good.",
              )
            : t(
                "La fiche et ses photos seront supprimées définitivement. Personne ne l'a encore vue.",
                "The listing and its photos will be deleted for good. Nobody has seen it yet.",
              )}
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
          ? t("Patientez…", "Please wait…")
          : published
            ? t("Oui, demander la suppression", "Yes, ask for deletion")
            : t("Oui, supprimer", "Yes, delete")}
      </button>
      <button
        type="button"
        onClick={() => setAsking(false)}
        disabled={pending}
        className="btn-secondary"
      >
        {t("Non, garder ma fiche", "No, keep my listing")}
      </button>
    </section>
  );
}
