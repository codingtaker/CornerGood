import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { preparePhoto } from "@/lib/photo";
import { AvatarPicker } from "./avatar-picker";

vi.mock("@/lib/photo", () => ({ preparePhoto: vi.fn() }));

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const fetchMock = vi.fn();
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  fetchMock.mockReset();
  refresh.mockReset();
  vi.mocked(preparePhoto).mockReset();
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
        image={null}
      />,
    );
    expect(container.querySelector("svg")?.dataset.art).toBe("shop");
    open();
    const dialog = screen.getByRole("dialog", { name: "Icône de la fiche" });
    expect(
      within(dialog).getByRole("button", { name: /Automatique/ }),
    ).toHaveProperty("ariaCurrent", "true");
    // No photo yet: no cover to offer, but an image may be imported.
    expect(within(dialog).queryByText(/Ma photo de couverture/)).toBeNull();
    expect(within(dialog).getByText("Importer une image")).toBeTruthy();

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
        image={null}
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
        image={null}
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

  it("imports an image from the phone, which becomes the icon", async () => {
    const prepared = new Blob(["webp"], { type: "image/webp" });
    vi.mocked(preparePhoto).mockResolvedValue(prepared);
    fetchMock.mockReturnValueOnce(
      json(200, { icon: { id: "i1", status: "PENDING" } }),
    );
    const { container } = render(
      <AvatarPicker
        listingId="l1"
        avatar={null}
        category={category}
        photoUrl={null}
        image={null}
      />,
    );
    open();
    const file = new File(["jpeg"], "Moi devant chez moi.jpg", {
      type: "image/jpeg",
    });
    fireEvent.change(screen.getByLabelText("Importer une image pour l'icône"), {
      target: { files: [file] },
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(preparePhoto).toHaveBeenCalledWith(file, expect.any(Function));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/pro/listings/l1/media/icon");
    expect(init.method).toBe("POST");
    const sent = (init.body as FormData).get("file") as File;
    // The cleaned image, without its original name.
    expect(sent.name).toBe("icon");
    expect(sent.size).toBe(prepared.size);
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "/api/v1/pro/listings/l1/media/i1",
    );
    expect(refresh).toHaveBeenCalled();

    // Offered again, with where it stands.
    open();
    expect(
      screen.getByRole("button", { name: /Mon image.*En attente/ }),
    ).toHaveProperty("ariaCurrent", "true");
  });

  it("does not offer a refused image again", () => {
    render(
      <AvatarPicker
        listingId="l1"
        avatar="image"
        category={category}
        photoUrl={null}
        image={{ url: "/i.webp", status: "REJECTED", rejectionReason: "Flou" }}
      />,
    );
    open();
    expect(screen.queryByRole("button", { name: /Mon image/ })).toBeNull();
    expect(screen.getByText("Importer une image")).toBeTruthy();
  });
});
