import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PhotoGallery, SWIPE_DISTANCE } from "./photo-gallery";

const PHOTOS = [
  { id: "a", src: "/p/a" },
  { id: "b", src: "/p/b" },
  { id: "c", src: "/p/c" },
];

afterEach(cleanup);

/** The thumbnail marked as the photo in view, by its number. */
function current(scope: HTMLElement = document.body): string | undefined {
  return within(scope)
    .getAllByRole("button", { name: /^Voir la photo/ })
    .find((b) => b.getAttribute("aria-current") === "true")
    ?.getAttribute("aria-label")
    ?.replace("Voir la photo ", "");
}

describe("photo gallery", () => {
  it("shows one photo alone, without arrows, and says it can be enlarged", () => {
    render(<PhotoGallery name="Chez Ama" photos={PHOTOS.slice(0, 1)} />);
    expect(screen.getByAltText("Photo : Chez Ama")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Photo suivante" })).toBeNull();
    expect(screen.getByText("Touchez pour agrandir")).toBeTruthy();
  });

  it("moves between photos with the arrows, the thumbnails and the keys", () => {
    render(<PhotoGallery name="Chez Ama" photos={PHOTOS} />);
    expect(screen.getByText("1 / 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Photo suivante" }));
    expect(current()).toBe("2");
    expect(screen.getByText("2 / 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Photo précédente" }));
    fireEvent.click(screen.getByRole("button", { name: "Photo précédente" }));
    expect(current()).toBe("3"); // around, from the first to the last
    fireEvent.click(screen.getByRole("button", { name: "Voir la photo 2" }));
    expect(current()).toBe("2");
    fireEvent.keyDown(screen.getByRole("group"), { key: "ArrowRight" });
    expect(current()).toBe("3");
  });

  it("opens the photo whole, changes photo inside, and closes on Escape", () => {
    render(<PhotoGallery name="Chez Ama" photos={PHOTOS} />);
    const opener = screen.getByRole("button", {
      name: "Agrandir la photo 1 sur 3",
    });
    opener.focus();
    fireEvent.click(opener);

    const viewer = screen.getByRole("dialog", { name: "Photos de Chez Ama" });
    expect(document.body.style.overflow).toBe("hidden");
    const close = within(viewer).getByRole("button", {
      name: "Fermer les photos",
    });
    expect(document.activeElement).toBe(close);
    expect(within(viewer).getByText(/photo 1 sur 3/)).toBeTruthy();

    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(viewer).getByText(/photo 2 sur 3/)).toBeTruthy();
    fireEvent.click(
      within(viewer).getByRole("button", { name: "Photo suivante" }),
    );
    expect(within(viewer).getByAltText("Photo 3 : Chez Ama")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
    // The page now shows the last photo seen.
    expect(current()).toBe("3");
  });

  it("changes photo with a slide of the finger, not with a small move", () => {
    render(<PhotoGallery name="Chez Ama" photos={PHOTOS} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Agrandir la photo 1 sur 3" }),
    );
    const viewer = screen.getByRole("dialog");
    const slide = (from: number, to: number) => {
      fireEvent.touchStart(viewer, { touches: [{ clientX: from }] });
      fireEvent.touchEnd(viewer, { changedTouches: [{ clientX: to }] });
    };
    slide(200, 200 - SWIPE_DISTANCE + 10);
    expect(within(viewer).getByText(/photo 1 sur 3/)).toBeTruthy();
    slide(200, 200 - SWIPE_DISTANCE - 10);
    expect(within(viewer).getByText(/photo 2 sur 3/)).toBeTruthy();
    slide(100, 100 + SWIPE_DISTANCE + 10);
    expect(within(viewer).getByText(/photo 1 sur 3/)).toBeTruthy();
  });

  it("keeps the focus inside the viewer and closes with its button", () => {
    render(<PhotoGallery name="Chez Ama" photos={PHOTOS} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Agrandir la photo 1 sur 3" }),
    );
    const viewer = screen.getByRole("dialog");
    const buttons = within(viewer).getAllByRole("button");
    buttons[buttons.length - 1].focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);
    fireEvent.click(buttons[0]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("at the top of the page: edge to edge, without the small photos (ADR-111)", () => {
    render(<PhotoGallery hero name="Chez Ama" photos={PHOTOS} />);
    expect(screen.getByRole("group").className).not.toContain("rounded");
    expect(screen.queryByRole("button", { name: /^Voir la photo/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Photo suivante" }));
    expect(screen.getByText("2 / 3")).toBeTruthy();
  });
});
