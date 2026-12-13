import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeamSignInForm } from "./team-sign-in-form";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn() }),
}));

const CHANNELS = { EMAIL: "c•••@example.org", SMS: "+228 97 •• •• 01" };
const json = (status: number, body: unknown) =>
  Promise.resolve(Response.json(body, { status }));

describe("the team sign-in (ADR-101)", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    replace.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const sent = (call: number) => {
    const [url, init] = fetchMock.mock.calls[call] as [string, RequestInit];
    return { url, body: JSON.parse(init.body as string) as unknown };
  };
  const fillElements = () => {
    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "chef@example.org" },
    });
    fireEvent.change(screen.getByLabelText("Numéro de téléphone"), {
      target: { value: "97 50 00 01" },
    });
    fireEvent.change(screen.getByLabelText("Mot de passe"), {
      target: { value: "mot de passe" },
    });
    fireEvent.click(screen.getByText("Continuer"));
  };

  it("asks the three elements, then a way, then the code", async () => {
    fetchMock
      .mockReturnValueOnce(json(200, { channels: CHANNELS }))
      .mockReturnValueOnce(
        json(202, {
          message: "Un code vient d’être envoyé par SMS au +228 97 •• •• 01.",
        }),
      )
      .mockReturnValueOnce(json(200, { ok: true }));
    render(<TeamSignInForm next="/admin" />);
    fillElements();
    expect(sent(0)).toEqual({
      url: "/api/v1/auth/team/login",
      body: {
        email: "chef@example.org",
        phone: "97 50 00 01",
        password: "mot de passe",
      },
    });

    // Both ways, half hidden; the golden rule beside them.
    expect(await screen.findByText("c•••@example.org")).toBeTruthy();
    expect(screen.getByText(/ne vous demandera jamais ce code/)).toBeTruthy();
    fireEvent.click(screen.getByText("Par SMS"));
    expect(
      await screen.findByText(/envoyé par SMS au \+228 97 •• •• 01/),
    ).toBeTruthy();
    expect(sent(1)).toEqual({
      url: "/api/v1/auth/team/code",
      body: { channel: "SMS" },
    });

    fireEvent.change(screen.getByLabelText("Code reçu par SMS"), {
      target: { value: "482 913" },
    });
    fireEvent.click(screen.getByText("Se connecter"));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin"));
    expect(sent(2)).toEqual({
      url: "/api/v1/auth/team/verify",
      body: { code: "482913" },
    });
  });

  it("says the same thing whatever element is wrong", async () => {
    fetchMock.mockReturnValueOnce(
      json(401, {
        message: "Ces informations ne permettent pas de vous connecter.",
      }),
    );
    render(<TeamSignInForm next="/admin" />);
    fillElements();
    expect(
      await screen.findByText(
        "Ces informations ne permettent pas de vous connecter.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Par SMS")).toBeNull();
  });

  it("starts again when the 10 minutes are over", async () => {
    fetchMock
      .mockReturnValueOnce(json(200, { channels: { EMAIL: null, SMS: "x" } }))
      .mockReturnValueOnce(
        json(401, {
          code: "TEAM_STEP_EXPIRED",
          message:
            "Cette étape a expiré. Recommencez la connexion depuis le début.",
        }),
      );
    render(<TeamSignInForm next="/admin" />);
    fillElements();
    // Only the way that is offered.
    fireEvent.click(await screen.findByText("Par SMS"));
    expect(screen.queryByText("Par e-mail")).toBeNull();
    expect(await screen.findByText(/Cette étape a expiré/)).toBeTruthy();
    expect(screen.getByLabelText("E-mail")).toBeTruthy();
  });
});
