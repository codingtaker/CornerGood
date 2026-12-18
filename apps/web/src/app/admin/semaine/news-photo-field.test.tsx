import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { preparePhoto } from "@/lib/photo";
import { NewsPhotoField } from "./news-photo-field";

vi.mock("@/lib/photo", () => ({ preparePhoto: vi.fn() }));

const fetchMock = vi.fn();
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  fetchMock.mockReset();
  vi.mocked(preparePhoto).mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const choose = (container: HTMLElement) => {
  const input = container.querySelector("input[type=file]") as HTMLInputElement;
  fireEvent.change(input, {
    target: { files: [new File(["x"], "IMG_Lomé_chez_moi.jpg")] },
  });
};

describe("the photo of a news item (ADR-107)", () => {
  it("is shrunk on the phone, sent without its name, and kept by its id", async () => {
    const prepared = new Blob(["webp"], { type: "image/webp" });
    vi.mocked(preparePhoto).mockResolvedValue(prepared);
    fetchMock.mockReturnValueOnce(json(201, { photo: { id: "p1" } }));
    const onChange = vi.fn();
    const { container } = render(
      <NewsPhotoField photoId={null} onChange={onChange} />,
    );
    choose(container);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("p1"));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/admin/weekly/photos");
    const sent = (init.body as FormData).get("file") as File;
    expect(sent.name).toBe("photo");
    expect(sent.type).toBe("image/webp");
  });

  it("shows the API's refusal and keeps no photo", async () => {
    vi.mocked(preparePhoto).mockResolvedValue(new Blob(["x"]));
    fetchMock.mockReturnValueOnce(
      json(415, { message: "Cette photo est illisible." }),
    );
    const onChange = vi.fn();
    const { container } = render(
      <NewsPhotoField photoId={null} onChange={onChange} />,
    );
    choose(container);
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Cette photo est illisible.",
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows the chosen photo and can take it away", () => {
    const onChange = vi.fn();
    const { container } = render(
      <NewsPhotoField photoId="p1" onChange={onChange} />,
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "/api/v1/admin/weekly/photos/p1",
    );
    fireEvent.click(screen.getByRole("button", { name: /Retirer la photo/ }));
    expect(onChange).toHaveBeenCalledWith(null);
  });
});
