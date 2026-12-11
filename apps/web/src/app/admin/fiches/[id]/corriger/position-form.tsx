"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT, useUi } from "@/components/lang-provider";
import { MAX_REASON_LENGTH } from "@/lib/listings";
import { metresApart, readCoordinates, type MapPoint } from "@/lib/map-shapes";

const PinMap = dynamic(
  () => import("../../../../pro/fiches/nouvelle/pin-map").then((m) => m.PinMap),
  { ssr: false },
);

const write = ({ lat, lng }: MapPoint) => `${lat}, ${lng}`;

/**
 * The administrator puts a fixed place where it really is (ADR-098): the
 * coordinates noted on the spot are pasted, or the pin is moved. Public at
 * once; the API checks everything again and finds the commune.
 */
export function PositionForm({
  listingId,
  point: current,
  addressHint,
}: {
  listingId: string;
  point: MapPoint;
  addressHint: string | null;
}) {
  const t = useT();
  const ui = useUi();
  const router = useRouter();
  const [text, setText] = useState(write(current));
  const [hint, setHint] = useState(addressHint ?? "");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const point = readCoordinates(text);
  const moved = point ? metresApart(current, point) : 0;

  /** A new place: what was said of the last one no longer holds. */
  function place(written: string) {
    setText(written);
    setErrors({});
    setMessage(null);
  }

  async function save() {
    setMessage(null);
    setErrors({});
    if (!point) {
      setErrors({
        point: t(
          "Écrivez la latitude puis la longitude. Exemple : 6.157323, 1.233431",
          "Write the latitude, then the longitude. Example: 6.157323, 1.233431",
        ),
      });
      return;
    }
    setPending(true);
    try {
      const response = await fetch(
        `/api/v1/admin/listings/${listingId}/position`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...point, addressHint: hint, reason }),
        },
      );
      if (response.ok) {
        // Back to the listing, where the history shows the correction.
        router.push(`/admin/fiches/${listingId}`);
        router.refresh();
        return;
      }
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

  const error = (name: string) =>
    errors[name] ? (
      <span className="text-sm text-danger">{errors[name]}</span>
    ) : null;

  return (
    <form
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t("Coordonnées", "Coordinates")}</span>
        <input
          value={text}
          onChange={(event) => place(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          className="field font-mono"
        />
        <span className="text-sm text-muted">
          {t(
            "Collez la latitude puis la longitude, ou déplacez l'épingle sur la carte.",
            "Paste the latitude then the longitude, or move the pin on the map.",
          )}
        </span>
        {error("point")}
      </label>
      <PinMap
        point={point ?? current}
        accuracyM={null}
        onMoved={(to) => place(write(to))}
      />
      <p aria-live="polite" className="text-sm">
        {point && moved >= 1
          ? t(
              `Déplacée de ${ui.distance(moved)}.`,
              `Moved by ${ui.distance(moved)}.`,
            )
          : t("Position actuelle.", "Current position.")}
      </p>
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t("Repère", "Landmark")}</span>
        <input
          value={hint}
          onChange={(event) => setHint(event.target.value)}
          maxLength={200}
          className="field"
        />
        {error("addressHint")}
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">
          {t(
            "Pourquoi la position est corrigée",
            "Why the position is corrected",
          )}
        </span>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={2}
          maxLength={MAX_REASON_LENGTH}
          placeholder={t(
            "Par exemple : position relevée sur place.",
            "For example: position taken on the spot.",
          )}
          className="field"
        />
        <span className="text-sm text-muted">
          {t(
            "Le professionnel lira cette note sur sa fiche.",
            "The professional will read this note on their listing.",
          )}
        </span>
        {error("reason")}
      </label>
      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending
          ? t("Enregistrement…", "Saving…")
          : t("Publier la position", "Publish the position")}
      </button>
    </form>
  );
}
