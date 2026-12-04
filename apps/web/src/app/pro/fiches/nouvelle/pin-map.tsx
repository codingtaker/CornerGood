"use client";

import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/components/lang-provider";
import { ACCENT, BRAND_ORANGE } from "@/lib/brand";
import { circle, type MapPoint } from "@/lib/map-shapes";
import { MAP_ATTRIBUTION, TILES_URL } from "@/lib/map-tiles";
import { setWorkerUrl } from "@/lib/maplibre-worker";

export type { MapPoint };

interface PinMapProps {
  /** Null until a point is placed by hand. */
  point: MapPoint | null;
  /** Radius of the uncertainty circle, for a GPS position. */
  accuracyM: number | null;
  /** The pin was put down or dragged by hand. */
  onMoved: (point: MapPoint) => void;
}

/** West, south, east, north of Grand Lomé, with a little margin. */
const GRAND_LOME: [number, number, number, number] = [1.07, 6.1, 1.36, 6.33];

const EMPTY: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

/** Map to check or place the pin of a listing (ADR-001, ADR-041). */
export function PinMap({ point, accuracyM, onMoved }: PinMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const latest = useRef({ point, onMoved });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const t = useT();

  useEffect(() => {
    latest.current = { point, onMoved };
  });

  useEffect(() => {
    let cancelled = false;
    // Loaded only when a map is shown: it is the heaviest part of the page.
    import("maplibre-gl")
      .then((maplibre) => {
        if (cancelled || !container.current) return;
        setWorkerUrl(maplibre);
        const start = latest.current.point;
        const map = new maplibre.Map({
          container: container.current,
          attributionControl: { compact: false },
          dragRotate: false,
          pitchWithRotate: false,
          maxZoom: 19,
          ...(start
            ? { center: [start.lng, start.lat], zoom: 17 }
            : { bounds: GRAND_LOME }),
          style: {
            version: 8,
            sources: {
              tiles: {
                type: "raster",
                tiles: [TILES_URL],
                tileSize: 256,
                maxzoom: 19,
                attribution: MAP_ATTRIBUTION,
              },
              communes: {
                type: "geojson",
                data: new URL("/data/communes.geojson", window.location.href)
                  .href,
              },
              accuracy: { type: "geojson", data: EMPTY },
            },
            layers: [
              { id: "tiles", type: "raster", source: "tiles" },
              {
                id: "communes",
                type: "line",
                source: "communes",
                paint: { "line-color": ACCENT, "line-width": 1.5 },
              },
              {
                id: "accuracy",
                type: "fill",
                source: "accuracy",
                paint: { "fill-color": BRAND_ORANGE, "fill-opacity": 0.15 },
              },
            ],
          },
        });
        map.touchZoomRotate.disableRotation();
        map.addControl(
          new maplibre.NavigationControl({ showCompass: false }),
          "top-right",
        );
        const marker = new maplibre.Marker({
          color: ACCENT,
          draggable: true,
        });
        const moved = ({ lat, lng }: MapPoint) =>
          latest.current.onMoved({
            // Six decimals: about 10 cm.
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
          });
        marker.on("dragend", () => moved(marker.getLngLat()));
        map.on("click", (event) => moved(event.lngLat));
        map.on("load", () => !cancelled && setReady(true));
        mapRef.current = map;
        markerRef.current = marker;
      })
      // No WebGL, or the library could not be downloaded.
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  const lat = point?.lat;
  const lng = point?.lng;
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!ready || !map || !marker) return;
    const source = map.getSource<GeoJSONSource>("accuracy");
    if (lat === undefined || lng === undefined) {
      marker.remove();
      source?.setData(EMPTY);
      return;
    }
    marker.setLngLat([lng, lat]).addTo(map);
    source?.setData(accuracyM ? circle({ lat, lng }, accuracyM) : EMPTY);
    // A new GPS reading can be off screen; a pin placed by hand never is.
    if (!map.getBounds().contains([lng, lat])) {
      map.jumpTo({ center: [lng, lat], zoom: 17 });
    }
  }, [ready, lat, lng, accuracyM]);

  if (failed) {
    return (
      <p role="alert" className="notice-error">
        {t(
          "La carte ne peut pas s'afficher sur cet appareil ou sans réseau.",
          "The map cannot be shown on this device or without a network.",
        )}
      </p>
    );
  }
  return (
    <div
      ref={container}
      aria-label={t("Carte pour placer l'épingle", "Map to place the pin")}
      className="h-72 w-full overflow-hidden rounded-2xl border border-line"
    />
  );
}
