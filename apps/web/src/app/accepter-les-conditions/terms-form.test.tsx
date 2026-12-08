import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TermsForm } from "./terms-form";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn() }),
}));

describe("TermsForm (ADR-089)", () => {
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

  const box = () =>
    screen.getByRole("checkbox", {
      name: /J'accepte les conditions d'utilisation/,
    });
  const accept = () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Accepter et continuer" }),
    );

  it("links to the conditions and the privacy policy", () => {
    render(<TermsForm />);
    expect(
      screen
        .getByRole("link", { name: "Lire les conditions" })
        .getAttribute("href"),
    ).toBe("/conditions");
    expect(
      screen
        .getByRole("link", { name: "Lire la politique de confidentialité" })
        .getAttribute("href"),
    ).toBe("/confidentialite");
  });

  it("sends an explicit true once ticked, then opens the professional space", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    render(<TermsForm />);
    fireEvent.click(box());
    accept();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pro"));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/auth/me/terms");
    expect(JSON.parse(init.body as string)).toEqual({ acceptTerms: true });
  });

  it("shows the API's message when the box is not ticked", async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        {
          message: "Vérifiez les champs indiqués.",
          fields: {
            acceptTerms:
              "Acceptez les conditions d'utilisation et la politique de confidentialité pour continuer.",
          },
        },
        { status: 400 },
      ),
    );
    render(<TermsForm />);
    accept();
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /Acceptez les conditions/,
    );
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ acceptTerms: false });
    expect(replace).not.toHaveBeenCalled();
  });
});
