import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvatarPicker } from "./avatar-picker";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const fetchMock = vi.fn();
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  fetchMock.mockReset();
  refresh.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const category = { slug: "commerce", parentSlug: null };
const open = () =>
  fireEvent.click(
    screen.getByRole("button", { name: "Changer l'icône de la fiche" }),
  );
const sentBody = () =>
  JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);

describe("the icon of one's listing", () => {
  it("is automatic at first, and changes to a chosen drawing", async () => {
    fetchMock.mockReturnValueOnce(json(200, { listing: {} }));
    const { container } = render(
      <AvatarPicker
        listingId="l1"
        avatar={null}
        category={category}
        photoUrl={null}
      />,
    );
    expect(container.querySelector("svg")?.dataset.art).toBe("shop");
    open();
    const dialog = screen.getByRole("dialog", { name: "Icône de la fiche" });
    expect(
      within(dialog).getByRole("button", { name: /Automatique/ }),
    ).toHaveProperty("ariaCurrent", "true");
    // No photo yet: it says how to get one.
    expect(within(dialog).getByText(/Ajoutez une photo/)).toBeTruthy();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Fruits et légumes" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/pro/listings/l1/avatar");
    expect(sentBody()).toEqual({ avatar: "art:fruit" });
    expect(container.querySelector("svg")?.dataset.art).toBe("fruit");
    expect(refresh).toHaveBeenCalled();
  });

  it("offers the cover photo, and goes back to automatic", async () => {
    fetchMock.mockReturnValueOnce(json(200, { listing: {} }));
    const { container } = render(
      <AvatarPicker
        listingId="l1"
        avatar="photo"
        category={category}
        photoUrl="/cover.webp"
      />,
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "/cover.webp",
    );
    open();
    fireEvent.click(screen.getByRole("button", { name: /Automatique/ }));
    await waitFor(() => expect(sentBody()).toEqual({ avatar: null }));
  });

  it("keeps the panel open with the API's reason when it refuses", async () => {
    fetchMock.mockReturnValueOnce(
      json(400, { fields: { avatar: "Icône inconnue." } }),
    );
    render(
      <AvatarPicker
        listingId="l1"
        avatar={null}
        category={category}
        photoUrl={null}
      />,
    );
    open();
    fireEvent.click(screen.getByRole("button", { name: "Coiffure" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Icône inconnue.",
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });
});
