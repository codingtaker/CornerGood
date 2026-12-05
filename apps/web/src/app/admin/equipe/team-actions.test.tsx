import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PromoteForm, RemoveModerator } from "./team-actions";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  refresh.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PromoteForm", () => {
  const promote = (phone: string, moderatorIds = ["u1"]) => {
    render(<PromoteForm moderatorIds={moderatorIds} />);
    fireEvent.change(screen.getByLabelText("Numéro de la personne"), {
      target: { value: phone },
    });
    fireEvent.click(screen.getByRole("button", { name: "Nommer modérateur" }));
  };

  it("names the moderator and reloads the list", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          member: { id: "u1", fullName: "Yawa Recrue", role: "MODERATOR" },
        }),
        { status: 201 },
      ),
    );
    promote("97 76 00 01");
    expect((await screen.findByRole("status")).textContent).toMatch(
      /Yawa Recrue est maintenant modérateur/,
    );
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/admin/team/moderators");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ phone: "97 76 00 01" });
    expect(refresh).toHaveBeenCalled();
  });

  it("drops the confirmation once the person leaves the team", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ member: { id: "u1", fullName: "Yawa Recrue" } }),
        { status: 201 },
      ),
    );
    promote("97 76 00 01", []);
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("says the person must sign up first", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          message:
            "Aucun compte actif ne porte ce numéro : la personne doit d'abord s'inscrire sur CornerGood.",
        }),
        { status: 404 },
      ),
    );
    promote("97 76 00 99");
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /doit d'abord s'inscrire/,
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("RemoveModerator", () => {
  it("asks for a confirmation before taking the role back", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    render(<RemoveModerator id="u1" name="Yawa Recrue" />);
    fireEvent.click(screen.getByRole("button", { name: "Retirer" }));
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Retirer le rôle à Yawa Recrue" }),
    );
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/admin/team/moderators/u1");
    expect(init.method).toBe("DELETE");
  });

  it("can be cancelled", () => {
    render(<RemoveModerator id="u1" name="Yawa Recrue" />);
    fireEvent.click(screen.getByRole("button", { name: "Retirer" }));
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.getByRole("button", { name: "Retirer" })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
