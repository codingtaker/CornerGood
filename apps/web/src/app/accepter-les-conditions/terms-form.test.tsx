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

  it("links to the full conditions and privacy policy, as rows opening aside (ADR-120)", () => {
    render(<TermsForm />);
    const terms = screen.getByRole("link", {
      name: /^Conditions d'utilisation/,
    });
    const privacy = screen.getByRole("link", {
      name: /^Politique de confidentialité/,
    });
    expect(terms.getAttribute("href")).toBe("/conditions");
    expect(privacy.getAttribute("href")).toBe("/confidentialite");
    for (const link of [terms, privacy]) {
      expect(link.getAttribute("target")).toBe("_blank");
      // Said aloud, not only drawn.
      expect(link.textContent).toContain("(s'ouvre dans un nouvel onglet)");
      expect(link.className).toContain("min-h-12");
    }
  });

  it("sums the terms up in four points before the box (ADR-120)", () => {
    render(<TermsForm />);
    const brief = screen.getByRole("region", { name: "En bref" });
    const points = brief.querySelectorAll("li");
    expect(points).toHaveLength(4);
    expect(brief.textContent).toContain("gratuit");
    expect(brief.textContent).toContain("L'équipe vérifie chaque fiche");
    expect(brief.textContent).toContain("supprimer votre compte");
    expect(
      brief.compareDocumentPosition(box()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("puts the box in a large zone tinted once ticked (ADR-120)", () => {
    render(<TermsForm />);
    const zone = box().closest("label")!;
    expect(zone.className).toContain("border-2");
    expect(zone.className).toContain("has-checked:bg-cream");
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
