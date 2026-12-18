import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnnouncementsEditor } from "./announcements-editor";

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

describe("the administrator's messages (ADR-108)", () => {
  it("sends a message to everyone, then empties the form", async () => {
    fetchMock.mockReturnValueOnce(json(201, { announcement: {} }));
    render(<AnnouncementsEditor announcements={[]} lang="fr" />);
    fireEvent.change(screen.getByLabelText("Titre"), {
      target: { value: "Maintenance ce soir" },
    });
    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "De 22 h à 23 h." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(await screen.findByText("Le message est envoyé.")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/admin/announcements",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          title: "Maintenance ce soir",
          body: "De 22 h à 23 h.",
          linkUrl: "",
        }),
      }),
    );
    expect((screen.getByLabelText("Titre") as HTMLInputElement).value).toBe("");
    expect(refresh).toHaveBeenCalled();
  });

  it("shows what the API refuses beside its field", async () => {
    fetchMock.mockReturnValueOnce(
      json(400, {
        message: "Vérifiez les champs indiqués.",
        fields: { linkUrl: "Un lien complet, qui commence par https://." },
      }),
    );
    render(<AnnouncementsEditor announcements={[]} lang="fr" />);
    fireEvent.submit(screen.getByRole("button", { name: "Envoyer" }));
    expect(
      await screen.findByText("Un lien complet, qui commence par https://."),
    ).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("takes a message back after asking", async () => {
    vi.stubGlobal("confirm", () => true);
    fetchMock.mockReturnValueOnce(
      Promise.resolve(new Response(null, { status: 204 })),
    );
    render(
      <AnnouncementsEditor
        lang="fr"
        announcements={[
          {
            id: "a1",
            title: "Maintenance ce soir",
            body: "De 22 h à 23 h.",
            linkUrl: null,
            publishedAt: "2026-12-18T10:00:00Z",
          },
        ]}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Retirer « Maintenance ce soir »" }),
    );
    expect(await screen.findByText("Le message est retiré.")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/admin/announcements/a1", {
      method: "DELETE",
    });
  });
});
