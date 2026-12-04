"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { useT, useUi } from "@/components/lang-provider";
import {
  capturePosition,
  GOOD_ACCURACY_M,
  positionMessage,
} from "@/lib/geolocation";
import type { Commune } from "@/lib/listings";
import type { MapPoint } from "./pin-map";

const PinMap = dynamic(() => import("./pin-map").then((m) => m.PinMap), {
  ssr: false,
});

export interface LocatedPosition {
  lat: number;
  lng: number;
  /** MANUAL_PIN as soon as the pin is placed or moved by hand (ADR-041). */
  source: "DEVICE_GPS" | "MANUAL_PIN";
  /** Of the GPS reading only: a pin placed by hand has none. */
  accuracyM: number | null;
  capturedAt: string | null;
  /** Commune proposed by /communes/locate; null when none was found. */
  proposedCommuneId: string | null;
  /** "Oui, c'est ici": the pin was checked on the map. */
  confirmed: boolean;
}

interface PositionCaptureProps {
  position: LocatedPosition | null;
  onChange: (position: LocatedPosition) => void;
  communes: Commune[];
  buttonLabel: string;
  /** False for a home: its area is not sent to the tile server. */
  withMap: boolean;
}

type Located = "found" | "outside" | "unknown";

async function locate(point: MapPoint): Promise<{
  communeId: string | null;
  result: Located;
}> {
  try {
    const response = await fetch(
      `/api/v1/communes/locate?lat=${point.lat}&lng=${point.lng}`,
    );
    if (response.ok) {
      const body = (await response.json()) as {
        commune: { id: string } | null;
      };
      return body.commune
        ? { communeId: body.commune.id, result: "found" }
        : { communeId: null, result: "outside" };
    }
  } catch {
    // Without the network, the commune is simply chosen from the list.
  }
  return { communeId: null, result: "unknown" };
}

/**
 * Where the activity is: the phone's position ("Je suis devant mon activité")
 * or a pin placed by hand, checked on a map (ADR-041). The API then says
 * which commune it falls in; that is only a proposal (ADR-044).
 */
export function PositionCapture({
  position,
  onChange,
  communes,
  buttonLabel,
  withMap,
}: PositionCaptureProps) {
  const ui = useUi();
  const t = useT();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [located, setLocated] = useState<Located>("unknown");
  // Only the last request may answer: the pin can move while one is running.
  const request = useRef(0);

  async function capture() {
    const current = ++request.current;
    setPending(true);
    setError(null);
    try {
      const captured = await capturePosition();
      const { communeId, result } = await locate(captured);
      if (current === request.current) {
        setLocated(result);
        setMapOpen(withMap);
        onChange({
          ...captured,
          source: "DEVICE_GPS",
          proposedCommuneId: communeId,
          confirmed: !withMap,
        });
      }
    } catch (failure) {
      if (current === request.current)
        setError(positionMessage(failure, ui.geo));
    }
    setPending(false);
  }

  async function movedByHand(point: MapPoint) {
    const current = ++request.current;
    const placed: LocatedPosition = {
      ...point,
      source: "MANUAL_PIN",
      accuracyM: null,
      capturedAt: null,
      proposedCommuneId: null,
      confirmed: false,
    };
    setError(null);
    setLocated("unknown");
    // At once, so the pin does not jump back while the commune is searched.
    onChange(placed);
    const { communeId, result } = await locate(point);
    if (current !== request.current) return;
    setLocated(result);
    onChange({ ...placed, proposedCommuneId: communeId });
  }

  const proposed = communes.find((c) => c.id === position?.proposedCommuneId);

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={capture}
        disabled={pending}
        className="btn-primary"
      >
        {pending
          ? t("Recherche de la position…", "Finding the position…")
          : position?.source === "DEVICE_GPS"
            ? t("Relever à nouveau", "Take it again")
            : buttonLabel}
      </button>

      {error && (
        <p role="alert" className="notice-error">
          {error}
        </p>
      )}

      {withMap && !mapOpen && (
        <button
          type="button"
          onClick={() => setMapOpen(true)}
          className="rounded-2xl border border-line px-4 py-3 font-semibold"
        >
          {t("Placer moi-même sur la carte", "Place it myself on the map")}
        </button>
      )}

      {withMap && mapOpen && (
        <>
          <p className="text-sm text-muted">
            {position
              ? t(
                  "Vérifiez l'épingle. Si elle n'est pas au bon endroit, faites-la glisser ou touchez le bon endroit.",
                  "Check the pin. If it is not in the right spot, drag it or tap the right spot.",
                )
              : t(
                  "Agrandissez la carte, puis touchez l'endroit exact de votre activité.",
                  "Zoom in on the map, then tap the exact spot of your activity.",
                )}
          </p>
          <PinMap
            point={position}
            accuracyM={position?.accuracyM ?? null}
            onMoved={movedByHand}
          />
        </>
      )}

      {position && (
        <div role="status" className="notice-success">
          <p>
            {position.accuracyM !== null
              ? t(
                  `Position relevée, précise à ${position.accuracyM} m près.`,
                  `Position taken, accurate to within ${position.accuracyM} m.`,
                )
              : t("Épingle placée à la main.", "Pin placed by hand.")}
          </p>
          {position.accuracyM !== null &&
            position.accuracyM > GOOD_ACCURACY_M && (
              <p className="mt-1 font-medium">
                {t(
                  "C'est peu précis : placez-vous dehors, devant l'entrée, puis relevez à nouveau",
                  "This is not very accurate: go outside, in front of the entrance, then take it again",
                )}
                {withMap && t(", ou déplacez l'épingle", ", or move the pin")}.
              </p>
            )}
          <p className="mt-1">
            {proposed
              ? t(
                  `Commune proposée : ${proposed.name}. Vérifiez-la ci-dessous.`,
                  `Suggested commune: ${proposed.name}. Check it below.`,
                )
              : located === "outside"
                ? t(
                    "Cette position semble hors du Grand Lomé : choisissez la commune ci-dessous.",
                    "This position seems to be outside Greater Lomé: choose the commune below.",
                  )
                : t(
                    "Choisissez la commune ci-dessous.",
                    "Choose the commune below.",
                  )}
          </p>
        </div>
      )}

      {withMap &&
        position &&
        (position.confirmed ? (
          <p className="font-medium text-ok">
            {t("Emplacement confirmé.", "Location confirmed.")}
          </p>
        ) : (
          <button
            type="button"
            onClick={() => onChange({ ...position, confirmed: true })}
            className="rounded-2xl border-2 border-accent px-4 py-3 font-semibold text-accent"
          >
            {t("Oui, c'est ici", "Yes, it's here")}
          </button>
        ))}
    </div>
  );
}
