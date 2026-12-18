"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Time on each card before the next one slides in. */
export const SLIDE_MS = 3000;

/**
 * A row of cards that slides by itself, one card every three seconds, back
 * to the first after the last (ADR-107). A finger on it stops the sliding for
 * good, and so does « reduce motion »; it scrolls with the finger like any
 * list. The dots under it say which card is in view.
 */
export function AutoCarousel({
  label,
  slides,
  itemWidth,
}: {
  label: string;
  slides: ReactNode[];
  /** The width of a card, as a class: small cards, two and a half in view (ADR-112). */
  itemWidth?: string;
}) {
  const track = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  const shown = useRef(0);
  const [stopped, setStopped] = useState(false);
  const count = slides.length;

  useEffect(() => {
    if (stopped || count < 2) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = window.setInterval(() => {
      const next = (shown.current + 1) % count;
      const list = track.current;
      const first = list?.children[0] as HTMLElement | undefined;
      const card = list?.children[next] as HTMLElement | undefined;
      list?.scrollTo?.({
        left: card && first ? card.offsetLeft - first.offsetLeft : 0,
        behavior: "smooth",
      });
      shown.current = next;
      setCurrent(next);
    }, SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [stopped, count]);

  /** The card most in view, once the finger has moved the list. */
  function follow() {
    if (!stopped) return;
    const list = track.current;
    if (!list) return;
    const [first, second] = Array.from(list.children) as HTMLElement[];
    const step = second ? second.offsetLeft - first.offsetLeft : 0;
    if (step > 0) {
      shown.current = Math.min(count - 1, Math.round(list.scrollLeft / step));
      setCurrent(shown.current);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <ul
        ref={track}
        aria-label={label}
        onPointerDown={() => setStopped(true)}
        onTouchStart={() => setStopped(true)}
        onScroll={follow}
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none]"
      >
        {slides.map((slide, index) => (
          <li
            key={index}
            className={`shrink-0 snap-start ${itemWidth ?? (count > 1 ? "w-[88%]" : "w-full")}`}
          >
            {slide}
          </li>
        ))}
      </ul>
      {count > 1 && (
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {slides.map((_, index) => (
            <span
              key={index}
              data-current={index === current}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                index === current ? "w-5 bg-brand" : "w-1.5 bg-line"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
