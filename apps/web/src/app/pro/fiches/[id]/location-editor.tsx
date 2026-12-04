"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useT } from "@/components/lang-provider";
import {
  LOCATION_LABELS,
  LOCATION_LABELS_EN,
  type Commune,
  type LocationType,
  type OwnListing,
} from "@/lib/listings";
import {
  PositionCapture,
  type LocatedPosition,
} from "../nouvelle/position-capture";

const field = "field";
const TYPES: LocationType[] = ["FIXED", "HOME_BASED", "MOBILE"];

type Location = NonNullable<OwnListing["location"]>;

/** The saved point, as if just checked: it was confirmed when it was saved. */
function savedPosition(location: Location): LocatedPosition | null {
  if (!location.point) return null;
  return {
    ...location.point,
    source: location.source === "DEVICE_GPS" ? "DEVICE_GPS" : "MANUAL_PIN",
    accuracyM: location.accuracyM,
    capturedAt: location.capturedAt,
    proposedCommuneId: location.commune.id,
    confirmed: true,
  };
}

/**
 * Corrects where a draft, or a rejected listing, takes place: a pin moved, a
 * wrong commune, a fixed place that is in fact mobile (S4). Saving a rejected
 * listing makes it a draft again, to send once corrected.
 */
export function LocationEditor({
  listingId,
  location,
  communes,
  published = false,
}: {
  listingId: string;
  location: Location;
  communes: Commune[];
  /** A published listing: the change waits for the administrator. */
  published?: boolean;
}) {
  const router = useRouter();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<LocationType>(location.type);
  const [position, setPosition] = useState(() => savedPosition(location));
  const [communeId, setCommuneId] = useState(location.commune.id);
  const [served, setServed] = useState(
    location.servedCommunes.map((commune) => commune.id),
  );
  const [addressHint, setAddressHint] = useState(location.addressHint ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function reset() {
    setType(location.type);
    setPosition(savedPosition(location));
    setCommuneId(location.commune.id);
    setServed(location.servedCommunes.map((commune) => commune.id));
    setAddressHint(location.addressHint ?? "");
    setErrors({});
    setMessage(null);
  }

  function chooseType(next: LocationType) {
    setType(next);
    // A mobile activity has no point; a point taken elsewhere is not reused.
    if (next === "MOBILE") setPosition(null);
    setErrors({});
  }

  function positionChanged(located: LocatedPosition) {
    setPosition(located);
    // Proposed, never imposed (ADR-044).
    if (
      located.proposedCommuneId &&
      located.proposedCommuneId !== position?.proposedCommuneId
    ) {
      setCommuneId(located.proposedCommuneId);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Choosing "mobile" already cleared the point.
    const point = position;
    if (point && !point.confirmed) {
      setMessage(t("Vérifiez les champs indiqués.", "Check the fields shown."));
      setErrors({
        "location.point": t(
          "Vérifiez l'épingle sur la carte, puis touchez « Oui, c'est ici ».",
          "Check the pin on the map, then tap “Yes, it's here”.",
        ),
      });
      return;
    }
    setPending(true);
    setErrors({});
    setMessage(null);
    try {
      const response = await fetch(
        `/api/v1/pro/listings/${listingId}/location`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: {
              type,
              communeId,
              point: point ? { lat: point.lat, lng: point.lng } : null,
              source: point?.source ?? null,
              accuracyM: point?.accuracyM ?? null,
              capturedAt: point?.capturedAt ?? null,
              addressHint: type === "FIXED" ? addressHint : "",
              servedCommuneIds: type === "MOBILE" ? served : [],
            },
          }),
        },
      );
      if (response.ok) {
        setOpen(false);
        router.refresh();
      } else {
        const body = (await response.json().catch(() => ({}))) as {
          message?: string;
          fields?: Record<string, string>;
        };
        setMessage(
          body.message ??
            t(
              "Une erreur est survenue. Réessayez.",
              "Something went wrong. Try again.",
            ),
        );
        setErrors(body.fields ?? {});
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

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          reset();
          setOpen(true);
        }}
        className="self-start text-accent underline"
      >
        {t("Modifier le lieu", "Change the place")}
      </button>
    );
  }

  const error = (name: string) =>
    errors[name] ? (
      <span className="text-sm text-danger">{errors[name]}</span>
    ) : null;

  return (
    <form
      method="post"
      onSubmit={save}
      className="flex flex-col gap-4 card"
      noValidate
    >
      <h2 className="text-lg font-semibold">
        {t("Modifier le lieu", "Change the place")}
      </h2>
      {published && (
        <p className="text-sm text-muted">
          {t(
            "Le nouveau lieu sera vérifié par l'équipe CornerGood avant d'être public.",
            "The new place will be checked by the CornerGood team before it is public.",
          )}
        </p>
      )}
      <fieldset className="flex flex-col gap-1">
        <legend className="font-medium">
          {t("Type de lieu", "Kind of place")}
        </legend>
        {TYPES.map((choice) => (
          <label key={choice} className="flex items-center gap-2">
            <input
              type="radio"
              name="type"
              checked={type === choice}
              onChange={() => chooseType(choice)}
            />
            {t(LOCATION_LABELS, LOCATION_LABELS_EN)[choice]}
          </label>
        ))}
        {error("location.type")}
      </fieldset>

      {type !== "MOBILE" && (
        <section className="flex flex-col gap-2">
          {type === "HOME_BASED" && (
            <p className="text-sm text-muted">
              {t(
                "Facultatif. Le public ne verra qu'un secteur d'environ 500 m.",
                "Optional. The public will only see an area of about 500 m.",
              )}
            </p>
          )}
          <PositionCapture
            position={position}
            onChange={positionChanged}
            withMap={type === "FIXED"}
            communes={communes}
            buttonLabel={
              type === "FIXED"
                ? t("Relever ma position ici", "Take my position here")
                : t(
                    "Relever la position de mon domicile",
                    "Take the position of my home",
                  )
            }
          />
          {error("location.point")}
        </section>
      )}

      <label className="flex flex-col gap-1">
        <span className="font-medium">
          {type === "MOBILE"
            ? t("Commune où vous êtes basé", "Commune where you are based")
            : t("Commune", "Commune")}
        </span>
        <select
          value={communeId}
          onChange={(event) => setCommuneId(event.target.value)}
          className={field}
        >
          <option value="">{t("Choisissez…", "Choose…")}</option>
          {communes.map((commune) => (
            <option key={commune.id} value={commune.id}>
              {commune.name}
            </option>
          ))}
        </select>
        {error("location.communeId")}
      </label>

      {type === "MOBILE" && (
        <fieldset className="flex flex-col gap-1">
          <legend className="font-medium">
            {t("Communes où vous intervenez", "Communes where you work")}
          </legend>
          <div className="grid grid-cols-2 gap-1">
            {communes.map((commune) => (
              <label key={commune.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={served.includes(commune.id)}
                  onChange={(event) =>
                    setServed((current) =>
                      event.target.checked
                        ? [...current, commune.id]
                        : current.filter((id) => id !== commune.id),
                    )
                  }
                />
                {commune.name}
              </label>
            ))}
          </div>
          {error("location.servedCommuneIds")}
        </fieldset>
      )}

      {type === "FIXED" && (
        <label className="flex flex-col gap-1">
          <span className="font-medium">
            {t("Repère (facultatif)", "Landmark (optional)")}
          </span>
          <input
            value={addressHint}
            onChange={(event) => setAddressHint(event.target.value)}
            placeholder={t(
              "Ex. : en face de la pharmacie, portail bleu",
              "E.g. opposite the pharmacy, blue gate",
            )}
            maxLength={200}
            className={field}
          />
          {error("location.addressHint")}
        </label>
      )}

      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending
          ? t("Envoi…", "Sending…")
          : published
            ? t(
                "Envoyer le lieu pour validation",
                "Send the place for approval",
              )
            : t("Enregistrer le lieu", "Save the place")}
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        disabled={pending}
        className="text-accent underline"
      >
        {t("Annuler", "Cancel")}
      </button>
    </form>
  );
}
