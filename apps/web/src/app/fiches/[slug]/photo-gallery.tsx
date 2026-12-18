"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type TouchEvent,
} from "react";
import { Icon } from "@/components/icon";
import { useUi } from "@/components/lang-provider";

/** How far a finger must slide, in pixels, to change photo in the viewer. */
export const SWIPE_DISTANCE = 50;

type Photo = { id: string; src: string };

/**
 * The photos of a listing, at the top of its page: one at a time in a frame
 * of fixed shape, slid with a finger (scroll snap, no script needed to move)
 * or with the arrows, the others as thumbnails beneath. A tap on the photo
 * opens it whole, on a black screen, to look at it closely.
 */
export function PhotoGallery({
  photos,
  name,
  hero = false,
}: {
  photos: Photo[];
  name: string;
  /**
   * The top of the listing page (ADR-111): edge to edge, without corners
   * nor the row of small photos, the count clear of the card below.
   */
  hero?: boolean;
}) {
  const ui = useUi();
  const trackRef = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const [viewing, setViewing] = useState<number | null>(null);
  const many = photos.length > 1;
  const altOf = (i: number) =>
    i === 0 ? ui.listing.photo(name) : ui.listing.photoN(i + 1, name);

  function show(next: number) {
    const at = (next + photos.length) % photos.length;
    setIndex(at);
    const track = trackRef.current;
    track?.scrollTo?.({ left: at * track.clientWidth, behavior: "smooth" });
  }

  // A slide with the finger: the photo in view becomes the current one.
  function onScroll() {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const at = Math.round(track.scrollLeft / track.clientWidth);
    if (at !== index && at >= 0 && at < photos.length) setIndex(at);
  }

  function onKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!many) return;
    if (event.key === "ArrowLeft") show(index - 1);
    if (event.key === "ArrowRight") show(index + 1);
  }

  return (
    <div id="photos" className="flex scroll-mt-4 flex-col gap-2">
      <div
        role="group"
        aria-roledescription={ui.listing.gallery}
        aria-label={ui.listing.galleryOf(name)}
        onKeyDown={onKey}
        className={`relative overflow-hidden bg-line ${hero ? "" : "rounded-2xl"}`}
      >
        <ul
          ref={trackRef}
          onScroll={onScroll}
          className="no-scrollbar flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto"
        >
          {photos.map((photo, i) => (
            <li
              key={photo.id}
              className="relative h-full w-full shrink-0 snap-center"
              aria-hidden={i === index ? undefined : true}
            >
              <button
                type="button"
                onClick={() => setViewing(i)}
                tabIndex={i === index ? 0 : -1}
                aria-label={ui.listing.enlarge(i + 1, photos.length)}
                className="block h-full w-full cursor-zoom-in focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-accent"
              >
                {/* Approved photos only; no next/image optimisation. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.src}
                  alt={altOf(i)}
                  loading={i === 0 ? "eager" : "lazy"}
                  className="h-full w-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>

        {/* What the photo does, said once, for those new to such screens. */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute right-3 ${hero ? "bottom-16" : "bottom-3"} flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white`}
        >
          <Icon name="photo" size={14} />
          {many ? `${index + 1} / ${photos.length}` : ui.listing.tapToEnlarge}
        </span>

        {many && (
          <>
            <button
              type="button"
              onClick={() => show(index - 1)}
              aria-label={ui.listing.previousPhoto}
              className="absolute top-1/2 left-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#3a2a1f] shadow-soft hover:bg-white"
            >
              <Icon name="arrowLeft" size={20} />
            </button>
            <button
              type="button"
              onClick={() => show(index + 1)}
              aria-label={ui.listing.nextPhoto}
              className="absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#3a2a1f] shadow-soft hover:bg-white"
            >
              <Icon name="arrowRight" size={20} />
            </button>
          </>
        )}
      </div>

      {many && !hero && (
        <ul className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {photos.map((photo, i) => (
            <li key={photo.id} className="shrink-0">
              <button
                type="button"
                onClick={() => show(i)}
                aria-label={ui.listing.showPhoto(i + 1)}
                aria-current={i === index ? "true" : undefined}
                className={`block h-14 w-14 overflow-hidden rounded-lg border-2 transition-opacity ${
                  i === index
                    ? "border-accent"
                    : "border-transparent opacity-60 hover:opacity-100"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.src}
                  alt=""
                  loading="lazy"
                  className="h-full w-full bg-line object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      {viewing !== null && (
        <PhotoViewer
          photos={photos}
          name={name}
          start={viewing}
          altOf={altOf}
          onClose={(at) => {
            setViewing(null);
            show(at);
          }}
        />
      )}
    </div>
  );
}

/**
 * One photo whole, on a black screen over the page. Arrows, the keyboard or
 * a slide of the finger change photo; Escape, the close button or a tap
 * beside the photo close it, and the page shows the last photo seen.
 */
export function PhotoViewer({
  photos,
  name,
  start,
  altOf,
  onClose,
}: {
  photos: Photo[];
  name: string;
  start: number;
  altOf: (index: number) => string;
  onClose: (index: number) => void;
}) {
  const ui = useUi();
  const [index, setIndex] = useState(start);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const many = photos.length > 1;
  const go = (next: number) => setIndex((next + photos.length) % photos.length);

  // The latest index and onClose for the listeners set once below.
  const state = useRef({ index, onClose, many, count: photos.length });
  useEffect(() => {
    state.current = { index, onClose, many, count: photos.length };
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      const { index: at, onClose: close, many: several, count } = state.current;
      if (event.key === "Escape") close(at);
      if (several && event.key === "ArrowLeft")
        setIndex((at - 1 + count) % count);
      if (several && event.key === "ArrowRight") setIndex((at + 1) % count);
      // The focus stays inside the viewer.
      if (event.key === "Tab" && dialogRef.current) {
        const buttons = dialogRef.current.querySelectorAll("button");
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  function onTouchStart(event: TouchEvent) {
    touchX.current = event.touches[0]?.clientX ?? null;
  }

  function onTouchEnd(event: TouchEvent) {
    const from = touchX.current;
    touchX.current = null;
    const to = event.changedTouches[0]?.clientX;
    if (!many || from === null || to === undefined) return;
    if (to - from > SWIPE_DISTANCE) go(index - 1);
    if (from - to > SWIPE_DISTANCE) go(index + 1);
  }

  const control =
    "flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/30 hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white";

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={ui.listing.galleryOf(name)}
      className="fixed inset-0 z-[60] flex flex-col bg-black pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-white"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className="flex items-center gap-3 px-3 py-2">
        <p className="min-w-0 flex-1 truncate text-sm" aria-live="polite">
          <span className="font-semibold">{name}</span>
          {many && (
            <span className="text-white/70">
              {" · "}
              {ui.listing.photoOf(index + 1, photos.length)}
            </span>
          )}
        </p>
        <button
          ref={closeRef}
          type="button"
          onClick={() => onClose(index)}
          aria-label={ui.listing.closePhotos}
          className={control}
        >
          <Icon name="close" size={24} />
        </button>
      </div>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-2"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose(index);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={photos[index].id}
          src={photos[index].src}
          alt={altOf(index)}
          className="max-h-full max-w-full rounded-lg object-contain select-none"
          draggable={false}
        />
        {many && (
          <>
            <button
              type="button"
              onClick={() => go(index - 1)}
              aria-label={ui.listing.previousPhoto}
              className={`absolute top-1/2 left-3 -translate-y-1/2 ${control}`}
            >
              <Icon name="arrowLeft" size={24} />
            </button>
            <button
              type="button"
              onClick={() => go(index + 1)}
              aria-label={ui.listing.nextPhoto}
              className={`absolute top-1/2 right-3 -translate-y-1/2 ${control}`}
            >
              <Icon name="arrowRight" size={24} />
            </button>
          </>
        )}
      </div>

      {many && (
        <ul className="no-scrollbar flex justify-center-safe gap-2 overflow-x-auto px-3 py-3">
          {photos.map((photo, i) => (
            <li key={photo.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={ui.listing.showPhoto(i + 1)}
                aria-current={i === index ? "true" : undefined}
                className={`block h-12 w-12 overflow-hidden rounded-md border-2 ${
                  i === index
                    ? "border-white"
                    : "border-transparent opacity-50 hover:opacity-90"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.src}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
