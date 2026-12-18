import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PhraseForm } from "./phrase-form";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  replace.mockClear();
});

function answer(response: Response) {
  const fetch = vi.fn((url: string, init: RequestInit) => {
    void url;
    void init;
    return Promise.resolve(response);
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const fill = (phrase: string, password = "mon mot de passe") => {
  fireEvent.change(screen.getByLabelText(/phrase secrète/), {
    target: { value: phrase },
  });
  fireEvent.change(screen.getByLabelText("Votre mot de passe"), {
    target: { value: password },
  });
  fireEvent.click(screen.getByText("Enregistrer la phrase"));
};

describe("the secret phrase of the team (ADR-100)", () => {
  it("is sent with the password, then opens the back-office", async () => {
    const fetch = answer(Response.json({ user: {} }));
    render(<PhraseForm setAt={null} first />);
    expect(screen.getByText(/ne vous demandera jamais/)).toBeTruthy();
    fill("Hello, administrateur fainéant");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin"));
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("/api/v1/auth/me/security-phrase");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body as string)).toEqual({
      phrase: "Hello, administrateur fainéant",
      password: "mon mot de passe",
    });
  });

  it("is changed in « Mon compte », and never shown again", async () => {
    answer(Response.json({ user: {} }));
    render(<PhraseForm setAt="2026-12-12T09:00:00.000Z" />);
    expect(
      screen.getByText(/Phrase enregistrée le 12 décembre 2026/),
    ).toBeTruthy();
    fill("Bonjour, gardien du marché");
    expect(await screen.findByText("Phrase enregistrée.")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(
      (screen.getByLabelText(/phrase secrète/) as HTMLInputElement).value,
    ).toBe("");
  });

  it("sends nothing too short", () => {
    const fetch = answer(Response.json({}));
    render(<PhraseForm setAt={null} first />);
    fill("Bonjour");
    expect(screen.getByText(/de 8 à 60 caractères/)).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shows a wrong password beside its field", async () => {
    answer(
      Response.json(
        { message: "Mot de passe incorrect.", field: "password" },
        { status: 401 },
      ),
    );
    render(<PhraseForm setAt={null} first />);
    fill("Hello, administrateur fainéant", "faux");
    expect(await screen.findByText("Mot de passe incorrect.")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("the phrase form, redesigned (ADR-119)", () => {
  const type = (value: string) =>
    fireEvent.change(screen.getByLabelText(/phrase secrète/), {
      target: { value },
    });

  it("previews the security e-mail opened by the phrase while it is typed", () => {
    render(<PhraseForm setAt={null} first />);
    const preview = () => screen.getByTestId("phrase-preview");
    expect(preview().textContent).toBe("Votre phrase apparaîtra ici");
    type("  Bonjour,   gardien du marché ");
    // Shown as the API keeps it: trimmed, spaces folded.
    expect(preview().textContent).toBe("Bonjour, gardien du marché");
    expect(screen.getByText("Votre code CornerGood : 482 913")).toBeTruthy();
  });

  it("counts the characters, green from 8 to 60", () => {
    render(<PhraseForm setAt={null} first />);
    const count = () => screen.getByTestId("phrase-length");
    type("Bonjour");
    expect(count().textContent).toContain("7 / 60");
    expect(count().className).not.toContain("text-ok");
    type("Bonjour, gardien du marché");
    expect(count().textContent).toContain("26 / 60");
    expect(count().className).toContain("text-ok");
    type("x".repeat(61));
    expect(count().className).toContain("text-danger");
  });

  it("puts a lock in the password field", () => {
    render(<PhraseForm setAt={null} first />);
    const password = screen.getByLabelText("Votre mot de passe");
    // Beside the field, not the eye inside its button.
    const box = password.parentElement!.parentElement!;
    expect(box.querySelector(":scope > svg")).not.toBeNull();
  });
});
