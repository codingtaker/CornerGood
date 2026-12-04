"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/components/lang-provider";
import type { CatalogueService, ListedService } from "@/lib/listings";

/** Same limit as the API. */
const MAX_DETAILS = 300;

/**
 * The services of a draft, ticked in the catalogue of its category, each with
 * what the listing adds ("écrans Tecno et Infinix", ADR-006). A service
 * missing from the catalogue goes in the description; the team adds it to the
 * catalogue if it comes back often (ADR-024).
 */
export function ServicesEditor({
  listingId,
  catalogue,
  initial,
  published = false,
}: {
  listingId: string;
  catalogue: CatalogueService[];
  initial: ListedService[];
  /** A published listing: the change waits for the administrator. */
  published?: boolean;
}) {
  const router = useRouter();
  const t = useT();
  const [ticked, setTicked] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.map((s) => [s.id, s.details ?? ""])),
  );
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save() {
    setPending(true);
    setMessage(null);
    setSaved(false);
    try {
      const response = await fetch(
        `/api/v1/pro/listings/${listingId}/services`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            services: catalogue
              .filter((service) => service.id in ticked)
              .map((service) => ({
                serviceId: service.id,
                details: ticked[service.id],
              })),
          }),
        },
      );
      if (response.ok) {
        setSaved(true);
        router.refresh();
      } else {
        const body = (await response.json().catch(() => ({}))) as {
          message?: string;
          fields?: Record<string, string>;
        };
        setMessage(
          Object.values(body.fields ?? {})[0] ??
            body.message ??
            t(
              "Une erreur est survenue. Réessayez.",
              "Something went wrong. Try again.",
            ),
        );
      }
    } catch {
      setMessage(
        t(
          "Connexion impossible. Vérifiez votre réseau et réessayez.",
          "Cannot connect. Check your network and try again.",
        ),
      );
    }
    setPending(false);
  }

  if (catalogue.length === 0) {
    return (
      <p className="text-sm text-muted">
        {t(
          "Pas encore de services proposés pour cette catégorie : décrivez-les dans la description.",
          "No services offered yet for this category: describe them in the description.",
        )}
      </p>
    );
  }
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">
        {t("Services proposés", "Services offered")}
      </h2>
      <ul className="flex flex-col gap-2">
        {catalogue.map((service) => {
          const on = service.id in ticked;
          return (
            <li key={service.id} className="flex flex-col gap-1">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(event) => {
                    setSaved(false);
                    setTicked((current) => {
                      const next = { ...current };
                      if (event.target.checked) next[service.id] = "";
                      else delete next[service.id];
                      return next;
                    });
                  }}
                />
                {service.name}
              </label>
              {on && (
                <input
                  value={ticked[service.id]}
                  onChange={(event) => {
                    setSaved(false);
                    setTicked((current) => ({
                      ...current,
                      [service.id]: event.target.value,
                    }));
                  }}
                  maxLength={MAX_DETAILS}
                  placeholder={t(
                    "Précision (facultatif)",
                    "Details (optional)",
                  )}
                  aria-label={t(
                    `${service.name} : précision`,
                    `${service.name}: details`,
                  )}
                  className="ml-6 field"
                />
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted">
        {t(
          "Un service manque ? Décrivez-le dans la description de la fiche.",
          "A service is missing? Describe it in the listing's description.",
        )}
      </p>
      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
      {saved && (
        <p role="status" className="notice-success">
          {published
            ? t(
                "Envoyé pour validation. Le public voit vos anciens services en attendant.",
                "Sent for approval. Meanwhile the public sees your former services.",
              )
            : t("Services enregistrés.", "Services saved.")}
        </p>
      )}
      <button
        type="button"
        onClick={() => void save()}
        disabled={pending}
        className="btn-secondary"
      >
        {pending
          ? t("Envoi…", "Sending…")
          : published
            ? t(
                "Envoyer les services pour validation",
                "Send the services for approval",
              )
            : t("Enregistrer les services", "Save the services")}
      </button>
    </section>
  );
}
