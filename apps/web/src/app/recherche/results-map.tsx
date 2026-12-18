"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import {
  ART_KEYS,
  avatarArt,
  artSvg,
  type ArtKey,
} from "@/components/category-art";
import { useUi } from "@/components/lang-provider";
import { ACCENT, BRAND_ORANGE, BROWN } from "@/lib/brand";
import { categoryName, type UiText } from "@/lib/ui-text";
import { MAP_ATTRIBUTION, TILES_URL } from "@/lib/map-tiles";
import { setWorkerUrl } from "@/lib/maplibre-worker";
import {
  loadOsmPlaces,
  OSM_MIN_ZOOM,
  osmFeatures,
  type OsmPlace,
} from "@/lib/osm-places";
import {
  AROUND_ME_ZOOM,
  GRAND_LOME_CENTER,
  GRAND_LOME_ZOOM,
  mapQuery,
  mapStatus,
  toFeatures,
} from "@/lib/results-map";
import { Icon } from "@/components/icon";
import {
  followPosition,
  positionAllowed,
  positionMessage,
  type CapturedPosition,
} from "@/lib/geolocation";
import { circle, metresApart, type MapPoint } from "@/lib/map-shapes";
import { awayLine, osmCard } from "./osm-card";
import {
  roundCoordinate,
  type SearchCriteria,
  type SearchPage,
  type SearchResult,
} from "@/lib/search";

/** Wait for the map to stop before asking: one search per move, not per frame. */
const SETTLE_MS = 400;
/** Around the finger: a dot is smaller than it. */
const TOUCH_PX = 14;
/** Room kept under a card, for the credits of the map. */
const EDGE_PX = 28;
/** The blue every map uses for "you are here"; nothing else here is blue. */
const ME_BLUE = "#1a73e8";
/** Close enough to recognise one's street. */
const ME_ZOOM = 15;

/** Where the visitor is: not asked, looked for, found, or why not. */
type Me =
  | { kind: "off" }
  | { kind: "locating" }
  | { kind: "on"; accuracyM: number }
  | { kind: "error"; text: string };

type Status =
  | { kind: "loading" }
  | { kind: "done"; text: string }
  | { kind: "error"; text: string };

/** A category drawing as a marker image, drawn at twice its size for sharp screens. */
async function markerImage(key: ArtKey): Promise<HTMLImageElement> {
  const image = new Image(96, 96);
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(artSvg(key, 96))}`;
  await image.decode();
  return image;
}

/**
 * The card of a tapped listing, at the bottom of the map (ADR-114): its photo
 * or drawing, then its name, what and where, how far, open or not, and the
 * way to its page. Built from nodes: names are never parsed as HTML.
 */
export function listingCard(
  result: SearchResult,
  ui: UiText,
  away: string | null,
): HTMLElement {
  const box = document.createElement("div");
  box.className = "flex items-start gap-3 pr-8 text-left";
  const thumb = document.createElement("span");
  thumb.setAttribute("aria-hidden", "true");
  thumb.className =
    "flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-cream";
  if (result.coverPhotoUrl) {
    const photo = document.createElement("img");
    photo.src = result.coverPhotoUrl;
    photo.alt = "";
    photo.className = "h-full w-full object-cover";
    thumb.append(photo);
  } else {
    // The drawing of its category: a constant of category-art.tsx.
    thumb.innerHTML = artSvg(
      avatarArt(
        result.avatar,
        result.category.slug,
        result.category.parentSlug,
      ),
      44,
    );
  }
  const text = document.createElement("div");
  text.className = "flex min-w-0 flex-1 flex-col gap-0.5";
  const name = document.createElement("strong");
  name.className = "text-base leading-snug font-semibold text-brown";
  name.textContent = result.name;
  const what = document.createElement("span");
  what.className = "text-sm text-muted";
  what.textContent = [
    categoryName(ui, result.category),
    result.commune.name,
    result.locationType === "HOME_BASED" ? ui.map.homeSector : "",
  ]
    .filter(Boolean)
    .join(" · ");
  text.append(name, what, ...awayLine(away));
  if (result.openNow !== null) {
    const open = document.createElement("span");
    open.className = `text-sm font-medium ${result.openNow ? "text-ok" : "text-muted"}`;
    open.textContent = result.openNow ? ui.card.open : ui.card.closed;
    text.append(open);
  }
  const link = document.createElement("a");
  link.href = `/fiches/${encodeURIComponent(result.slug)}`;
  link.textContent = ui.map.see;
  // A real button: the one thing to do from here.
  link.className =
    "mt-2 flex min-h-10 w-full items-center justify-center rounded-lg bg-accent px-3 text-sm font-medium text-on-accent";
  text.append(link);
  box.append(thumb, text);
  return box;
}

/**
 * The results of /recherche on a map (contract §4.1, bbox): the best 50 of
 * the visible area, asked again each time the map stops moving. A fixed place
 * is a dot, a home a sector of about 550 m (ADR-046); mobile activities have
 * no point and stay in the list. Zoomed in, the places OpenStreetMap knows
 * show as small dots under the listings (ADR-094).
 *
 * "Me situer" shows where the visitor is (ADR-096), and each card then tells
 * how far it is. The exact position stays in the phone: the distances are
 * worked out here.
 *
 * The tile server sees the area displayed: that is why the map only opens
 * when the visitor chooses it.
 */
export function ResultsMap({ criteria }: { criteria: SearchCriteria }) {
  const ui = useUi();
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "loading" });
  const [me, setMe] = useState<Me>({ kind: "off" });
  /** The card at the bottom: shown or not; its content is set by the map. */
  const sheet = useRef<HTMLDivElement>(null);
  const [card, setCard] = useState(false);
  const [legend, setLegend] = useState(false);
  const close = useRef<() => void>(() => setCard(false));
  /**
   * « Me situer » touched before the map is ready: kept, and done as soon as
   * it is, instead of being lost (a slow phone taps early).
   */
  const wantsMe = useRef(false);
  const remember = () => {
    wantsMe.current = true;
    setMe({ kind: "locating" });
  };
  const locate = useRef<() => void>(remember);

  useEffect(() => {
    let cancelled = false;
    let map: MapLibreMap | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | null = null;
    const bySlug = new Map<string, SearchResult>();
    let shown: OsmPlace[] = [];
    let asked = false;
    let here: CapturedPosition | null = null;
    let stopFollowing: (() => void) | null = null;
    // Asked while the position is still looked for: go there once found.
    let goWhenFound = false;

    import("maplibre-gl")
      .then((maplibre) => {
        if (cancelled || !container.current) return;
        setWorkerUrl(maplibre);
        const around =
          criteria.lat !== undefined && criteria.lng !== undefined
            ? { lat: criteria.lat, lng: criteria.lng }
            : null;
        const center = around ?? GRAND_LOME_CENTER;
        const empty: GeoJSON.FeatureCollection = {
          type: "FeatureCollection",
          features: [],
        };
        const current = new maplibre.Map({
          container: container.current,
          attributionControl: { compact: false },
          dragRotate: false,
          pitchWithRotate: false,
          minZoom: 10,
          maxZoom: 18,
          center: [center.lng, center.lat],
          zoom: around ? AROUND_ME_ZOOM : GRAND_LOME_ZOOM,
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
              sectors: { type: "geojson", data: empty },
              osm: { type: "geojson", data: empty },
              me: { type: "geojson", data: empty },
              "me-area": { type: "geojson", data: empty },
              points: { type: "geojson", data: empty },
              selected: { type: "geojson", data: empty },
            },
            layers: [
              { id: "tiles", type: "raster", source: "tiles" },
              {
                id: "sectors",
                type: "fill",
                source: "sectors",
                paint: {
                  "fill-color": BRAND_ORANGE,
                  "fill-opacity": 0.2,
                  "fill-outline-color": ACCENT,
                },
              },
              {
                id: "me-area",
                type: "fill",
                source: "me-area",
                paint: { "fill-color": ME_BLUE, "fill-opacity": 0.15 },
              },
              {
                id: "osm",
                type: "circle",
                source: "osm",
                minzoom: OSM_MIN_ZOOM,
                paint: {
                  "circle-color": "#ffffff",
                  "circle-radius": [
                    "interpolate",
                    ["linear"],
                    ["zoom"],
                    OSM_MIN_ZOOM,
                    3.5,
                    18,
                    7,
                  ],
                  "circle-stroke-color": BROWN,
                  "circle-stroke-width": 2,
                },
              },
              {
                // The ring of the place whose card is open (ADR-114).
                id: "selected",
                type: "circle",
                source: "selected",
                paint: {
                  "circle-color": "#ffffff",
                  "circle-opacity": 0.9,
                  "circle-radius": 30,
                  "circle-stroke-color": ACCENT,
                  "circle-stroke-width": 3,
                },
              },
            ],
          },
        });
        map = current;
        current.touchZoomRotate.disableRotation();
        current.addControl(
          new maplibre.NavigationControl({ showCompass: false }),
          "top-right",
        );

        const drawMe = () => {
          if (!here) return;
          (current.getSource("me-area") as GeoJSONSource).setData(
            circle(here, here.accuracyM),
          );
          (current.getSource("me") as GeoJSONSource).setData({
            type: "Feature",
            properties: {},
            geometry: { type: "Point", coordinates: [here.lng, here.lat] },
          });
        };
        const goToMe = () => {
          if (!here) return;
          // Near, not on: the area asked for would tell the exact position
          // to the server.
          current.flyTo({
            center: [roundCoordinate(here.lng), roundCoordinate(here.lat)],
            zoom: Math.max(current.getZoom(), ME_ZOOM),
          });
        };
        // `move`: the visitor asked; otherwise the view they chose stays.
        const follow = (move: boolean) => {
          if (move) goWhenFound = true;
          if (here && move) goToMe();
          if (here || stopFollowing) return;
          setMe({ kind: "locating" });
          stopFollowing = followPosition(
            (position) => {
              const first = !here;
              here = position;
              drawMe();
              if (first && goWhenFound) goToMe();
              setMe({ kind: "on", accuracyM: position.accuracyM });
            },
            (error) => {
              // A passing loss of signal: the last place known stays.
              if (here && error.code !== 1) return;
              stopFollowing?.();
              stopFollowing = null;
              setMe({ kind: "error", text: positionMessage(error, ui.geo) });
            },
          );
        };
        const away = (to: MapPoint | null, about = false) => {
          if (!here || !to) return null;
          const distance = ui.distance(metresApart(here, to));
          return about ? ui.map.awayAbout(distance) : ui.map.away(distance);
        };

        // Fetched and drawn once, and only for who zooms in. Without it (no
        // network), the map works as before; the next move tries again.
        const askOsm = () => {
          if (asked || current.getZoom() < OSM_MIN_ZOOM) return;
          asked = true;
          loadOsmPlaces(ui.lang)
            .then((places) => {
              if (cancelled) return;
              shown = places;
              (current.getSource("osm") as GeoJSONSource).setData(
                osmFeatures(places),
              );
            })
            .catch(() => {
              asked = false;
            });
        };

        const draw = (page: SearchPage) => {
          bySlug.clear();
          for (const result of page.data) bySlug.set(result.slug, result);
          const { points, sectors } = toFeatures(page.data);
          (current.getSource("points") as GeoJSONSource).setData(points);
          (current.getSource("sectors") as GeoJSONSource).setData(sectors);
        };

        const ask = () => {
          request?.abort();
          const controller = new AbortController();
          request = controller;
          setStatus({ kind: "loading" });
          const bounds = current.getBounds();
          const query = mapQuery(criteria, {
            west: bounds.getWest(),
            south: bounds.getSouth(),
            east: bounds.getEast(),
            north: bounds.getNorth(),
          });
          fetch(`/api/v1/search?${query}`, { signal: controller.signal })
            .then(async (response) => {
              const body: unknown = await response.json().catch(() => null);
              if (!response.ok) {
                setStatus({
                  kind: "error",
                  text:
                    (body as { message?: string } | null)?.message ??
                    ui.results.failed,
                });
                return;
              }
              const page = body as SearchPage;
              draw(page);
              setStatus({ kind: "done", text: mapStatus(page, ui) });
            })
            .catch((error: unknown) => {
              if ((error as Error).name === "AbortError") return;
              setStatus({
                kind: "error",
                text: ui.results.offline,
              });
            });
        };

        // A fixed place shows the drawing of its category (one look per
        // category, as everywhere on the site); plain dots if the drawings
        // cannot be made.
        current.on("load", () => {
          Promise.all(
            ART_KEYS.map(async (key) =>
              current.addImage(key, await markerImage(key), { pixelRatio: 2 }),
            ),
          )
            .then(() =>
              current.addLayer({
                id: "points",
                type: "symbol",
                source: "points",
                layout: {
                  "icon-image": ["get", "art"],
                  "icon-allow-overlap": true,
                },
              }),
            )
            .catch(() =>
              current.addLayer({
                id: "points",
                type: "circle",
                source: "points",
                paint: {
                  "circle-color": ACCENT,
                  "circle-radius": 8,
                  "circle-stroke-color": "#ffffff",
                  "circle-stroke-width": 2,
                },
              }),
            )
            .finally(() => {
              if (cancelled) return;
              // Above everything else: the visitor looks for it first.
              current.addLayer({
                id: "me",
                type: "circle",
                source: "me",
                paint: {
                  "circle-color": ME_BLUE,
                  "circle-radius": 8,
                  "circle-stroke-color": "#ffffff",
                  "circle-stroke-width": 3,
                },
              });
              locate.current = () => follow(true);
              if (wantsMe.current) {
                wantsMe.current = false;
                follow(true);
              }
              ask();
              askOsm();
              // Already allowed ("Autour de moi"): shown without asking.
              void positionAllowed().then((allowed) => {
                if (allowed && !cancelled) follow(false);
              });
            });
        });
        current.on("moveend", () => {
          clearTimeout(timer);
          timer = setTimeout(ask, SETTLE_MS);
          askOsm();
        });

        const ring = (where: { lng: number; lat: number } | null) =>
          (current.getSource("selected") as GeoJSONSource | undefined)?.setData(
            where
              ? {
                  type: "Feature",
                  properties: {},
                  geometry: {
                    type: "Point",
                    coordinates: [where.lng, where.lat],
                  },
                }
              : empty,
          );
        close.current = () => {
          setCard(false);
          ring(null);
        };

        // One card per tap: a listing first, then the nearest known place,
        // then the sector of a home.
        current.on("click", (event) => {
          const { x, y } = event.point;
          const at = (layer: string, margin = 0) =>
            current.getLayer(layer)
              ? current.queryRenderedFeatures(
                  [
                    [x - margin, y - margin],
                    [x + margin, y + margin],
                  ],
                  { layers: [layer] },
                )
              : [];
          const open = (content: HTMLElement, where = event.lngLat) => {
            sheet.current?.replaceChildren(content);
            setCard(true);
            ring(where);
            // Under the card, the place slides up to stay in view.
            requestAnimationFrame(() => {
              const height = sheet.current?.offsetHeight ?? 0;
              const frame = current.getContainer().clientHeight;
              const spot = current.project(where);
              const below = spot.y - (frame - height - EDGE_PX - 32);
              if (below > 0) current.panBy([0, below]);
            });
          };
          const listing = (layer: string) =>
            bySlug.get(String(at(layer)[0]?.properties.slug));

          const point = listing("points");
          if (point) {
            return void open(
              listingCard(point, ui, away(point.position)),
              point.position
                ? new maplibre.LngLat(point.position.lng, point.position.lat)
                : event.lngLat,
            );
          }
          const near = at("osm", TOUCH_PX)
            .map((feature) => shown[Number(feature.properties.place)])
            .filter(Boolean)
            .map((place) => {
              const spot = current.project([place.lng, place.lat]);
              return { place, away: Math.hypot(spot.x - x, spot.y - y) };
            })
            .sort((a, b) => a.away - b.away)[0]?.place;
          if (near) {
            return void open(
              osmCard(near, ui, away(near)),
              new maplibre.LngLat(near.lng, near.lat),
            );
          }
          const sector = listing("sectors");
          // Its sector only: the distance is not exact either.
          if (sector) {
            return void open(
              listingCard(sector, ui, away(sector.position, true)),
            );
          }
          // A tap on nothing closes the card.
          close.current();
        });

        for (const layer of ["points", "osm", "sectors"]) {
          current.on("mouseenter", layer, () => {
            current.getCanvas().style.cursor = "pointer";
          });
          current.on("mouseleave", layer, () => {
            current.getCanvas().style.cursor = "";
          });
        }
      })
      // No WebGL, or the library could not be downloaded.
      .catch(() => !cancelled && setFailed(true));

    return () => {
      cancelled = true;
      clearTimeout(timer);
      request?.abort();
      stopFollowing?.();
      locate.current = remember;
      map?.remove();
    };
  }, [criteria, ui]);

  if (failed) {
    return <p role="alert">{ui.map.failed}</p>;
  }

  const located = me.kind === "on" || me.kind === "error";
  return (
    // The whole screen between the filters and the bottom bar (ADR-114).
    // What is left of the screen under the filters (ADR-114).
    <section className="relative -mx-4 flex min-h-72 flex-1 flex-col">
      <div
        ref={container}
        role="region"
        aria-label={ui.map.label}
        // Grows with flex: MapLibre makes its container position: relative.
        className="min-h-0 w-full flex-1 overflow-hidden"
      />
      {/* What the map shows, and where the visitor is, floating on top. */}
      <div className="pointer-events-none absolute inset-x-14 top-3 flex flex-col items-center gap-2">
        <p
          aria-live="polite"
          role={status.kind === "error" ? "alert" : undefined}
          className={`rounded-full bg-surface px-3 py-1.5 text-center text-sm font-medium shadow-soft ${
            status.kind === "error" ? "text-danger" : "text-brown"
          }`}
        >
          {status.kind === "loading" ? ui.map.loading : status.text}
        </p>
        {located && (
          <p
            role={me.kind === "error" ? "alert" : undefined}
            className={`rounded-xl bg-surface px-3 py-1.5 text-center text-xs shadow-soft ${
              me.kind === "error" ? "text-danger" : "text-brown"
            }`}
          >
            {me.kind === "error"
              ? me.text
              : ui.map.hereYouAre(ui.distance(me.accuracyM))}
          </p>
        )}
      </div>
      {/* Round buttons, under the zoom ones, as in every map app. */}
      <div className="absolute top-24 right-2.5 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => locate.current()}
          aria-label={me.kind === "locating" ? ui.home.locating : ui.map.locate}
          title={ui.map.locate}
          className={`flex h-11 w-11 items-center justify-center rounded-full bg-surface text-accent shadow-soft ${
            me.kind === "locating" ? "animate-pulse" : ""
          }`}
        >
          <Icon name="locate" size={22} />
        </button>
        <button
          type="button"
          onClick={() => setLegend((open) => !open)}
          aria-label={ui.map.legendTitle}
          aria-expanded={legend}
          aria-controls="legende-carte"
          title={ui.map.legendTitle}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-brown shadow-soft"
        >
          <Icon name="info" size={22} />
        </button>
      </div>
      <div
        id="legende-carte"
        hidden={!legend}
        className="absolute top-24 right-16 left-3 rounded-2xl bg-surface p-3 text-xs text-brown shadow-soft"
      >
        <p className="mb-1 font-semibold">{ui.map.legendTitle}</p>
        <p>{ui.map.legend}</p>
        <p className="mt-1">{ui.map.osmLegend}</p>
      </div>
      {/* The card of the place touched, above the credits of the map. */}
      <div
        hidden={!card}
        className="absolute inset-x-3 bottom-8 rounded-2xl bg-surface p-3 shadow-soft"
      >
        <div ref={sheet} />
        <button
          type="button"
          onClick={() => close.current()}
          aria-label={ui.map.closeCard}
          className="absolute top-2 right-2 flex h-9 w-9 items-center justify-center rounded-full text-muted"
        >
          <Icon name="close" size={18} />
        </button>
      </div>
    </section>
  );
}
