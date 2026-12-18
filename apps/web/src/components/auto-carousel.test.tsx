import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AutoCarousel, SLIDE_MS } from "./auto-carousel";

const cards = ["Un", "Deux", "Trois", "Quatre"].map((word) => (
  <span key={word}>{word}</span>
));

function shown(container: HTMLElement) {
  return Array.from(container.querySelectorAll("[data-current]")).findIndex(
    (dot) => dot.getAttribute("data-current") === "true",
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a carousel that slides by itself (ADR-107)", () => {
  it("shows the next card every three seconds, then the first again", () => {
    expect(SLIDE_MS).toBeLessThanOrEqual(3000);
    const { container } = render(<AutoCarousel label="Essai" slides={cards} />);
    expect(shown(container)).toBe(0);
    act(() => vi.advanceTimersByTime(SLIDE_MS));
    expect(shown(container)).toBe(1);
    act(() => vi.advanceTimersByTime(SLIDE_MS * 2));
    expect(shown(container)).toBe(3);
    act(() => vi.advanceTimersByTime(SLIDE_MS));
    expect(shown(container)).toBe(0);
  });

  it("stops for good under a finger", () => {
    const { container } = render(<AutoCarousel label="Essai" slides={cards} />);
    act(() => vi.advanceTimersByTime(SLIDE_MS));
    fireEvent.pointerDown(container.querySelector("ul")!);
    act(() => vi.advanceTimersByTime(SLIDE_MS * 3));
    expect(shown(container)).toBe(1);
  });

  it("does not slide when the phone asks for less motion", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { container } = render(<AutoCarousel label="Essai" slides={cards} />);
    act(() => vi.advanceTimersByTime(SLIDE_MS * 2));
    expect(shown(container)).toBe(0);
  });

  it("has neither dots nor sliding with a single card", () => {
    const { container } = render(
      <AutoCarousel label="Essai" slides={cards.slice(0, 1)} />,
    );
    expect(container.querySelectorAll("[data-current]")).toHaveLength(0);
  });
});
