import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountForm } from "./account-form";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn() }),
}));

function answer(status: number, body: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

describe("AccountForm, sign-in", () => {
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

  const fill = () => {
    fireEvent.change(screen.getByPlaceholderText("90 12 34 56"), {
      target: { value: "90 12 34 56" },
    });
    fireEvent.change(screen.getByLabelText("Mot de passe"), {
      target: { value: "mon mot de passe" },
    });
  };

  it("posts JSON to the API and opens the next page", async () => {
    fetchMock.mockReturnValue(answer(200, { user: {} }));
    render(<AccountForm mode="login" next="/pro" />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pro"));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/auth/login");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body as string)).toEqual({
      phone: "90 12 34 56",
      password: "mon mot de passe",
    });
  });

  it("offers a code by SMS when the number is blocked, then sends it with the sign-in", async () => {
    fetchMock
      .mockReturnValueOnce(
        answer(429, {
          message: "Trop de tentatives. Réessayez dans 4 minutes.",
          unlockBySms: true,
        }),
      )
      .mockReturnValueOnce(
        answer(202, { message: "Si ce numéro a un compte, un code vient…" }),
      )
      .mockReturnValueOnce(answer(200, { user: {} }));
    render(<AccountForm mode="login" next="/pro" />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));

    const offer = await screen.findByRole("button", {
      name: "Recevoir un code par SMS pour me connecter",
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "Trop de tentatives",
    );
    fireEvent.click(offer);

    const code = await screen.findByLabelText("Code reçu par SMS");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/v1/auth/otp");
    expect(
      JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string),
    ).toEqual({ phone: "90 12 34 56", purpose: "LOGIN_UNLOCK" });

    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pro"));
    expect(
      JSON.parse((fetchMock.mock.calls[2][1] as RequestInit).body as string),
    ).toMatchObject({ code: "123456" });
  });

  it("shows the API's message, without the SMS offer, for a wrong password", async () => {
    fetchMock.mockReturnValue(
      answer(401, { message: "Numéro ou mot de passe incorrect." }),
    );
    render(<AccountForm mode="login" next="/pro" />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Numéro ou mot de passe incorrect.",
    );
    expect(
      screen.queryByRole("button", { name: /Recevoir un code/ }),
    ).toBeNull();
  });
});

describe("AccountForm, sign-up", () => {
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

  const sentBody = () =>
    JSON.parse(
      (fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string,
    ) as Record<string, unknown>;

  it("sends the consent as true once the box is ticked, with links to read", async () => {
    fetchMock.mockReturnValue(answer(201, { user: {} }));
    render(<AccountForm mode="register" next="/pro" />);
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

    fireEvent.click(screen.getByRole("checkbox", { name: /J'accepte/ }));
    fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pro"));
    expect(sentBody().acceptTerms).toBe(true);
  });

  it("sends false when the box is left empty, and shows the API's reason", async () => {
    fetchMock.mockReturnValue(
      answer(400, {
        message: "Vérifiez les champs indiqués.",
        fields: { acceptTerms: "Acceptez les conditions." },
      }),
    );
    render(<AccountForm mode="register" next="/pro" />);
    fireEvent.click(screen.getByRole("button", { name: "Créer mon compte" }));

    expect(await screen.findByText("Acceptez les conditions.")).toBeTruthy();
    expect(sentBody().acceptTerms).toBe(false);
    expect(
      screen
        .getByRole("checkbox", { name: /J'accepte/ })
        .getAttribute("aria-invalid"),
    ).toBe("true");
  });

  it("asks no consent to sign in", () => {
    render(<AccountForm mode="login" next="/pro" />);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("shows +228 before the number, and sends only what is typed (ADR-116)", async () => {
    fetchMock.mockReturnValue(answer(200, { user: { role: "PROFESSIONAL" } }));
    render(<AccountForm mode="login" next="/pro" />);
    const phone = screen.getByLabelText("Numéro de téléphone");
    // « +228 » shown beside it, not read as part of its name.
    expect(phone.parentElement!.textContent).toContain("+228");
    fireEvent.change(phone, { target: { value: "90 12 34 56" } });
    fireEvent.change(screen.getByLabelText("Mot de passe"), {
      target: { value: "secret-123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string) as {
      phone: string;
    };
    expect(body.phone).toBe("90 12 34 56");
  });

  it("puts « Mot de passe oublié ? » beside the label, above the button (ADR-116)", () => {
    render(<AccountForm mode="login" next="/pro" />);
    const forgotten = screen.getByRole("link", {
      name: "Mot de passe oublié ?",
    });
    expect(forgotten.getAttribute("href")).toBe("/mot-de-passe-oublie");
    const submit = screen.getByRole("button", { name: "Se connecter" });
    expect(
      forgotten.compareDocumentPosition(submit) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("gives every sign-up field its icon, and +228 before the number (ADR-117)", () => {
    render(<AccountForm mode="register" next="/pro" />);
    for (const label of [
      "Nom complet",
      "Numéro de téléphone",
      "E-mail (facultatif)",
      "Mot de passe",
    ]) {
      const field = screen.getByLabelText(label);
      // The icon sits in the box around the field, not in its name.
      expect(field.parentElement!.querySelector("svg")).not.toBeNull();
    }
    expect(
      screen.getByLabelText("Numéro de téléphone").parentElement!.textContent,
    ).toContain("+228");
    expect(
      screen.queryByRole("link", { name: "Mot de passe oublié ?" }),
    ).toBeNull();
  });

  it("counts the 8 characters while the password is typed (ADR-117)", () => {
    render(<AccountForm mode="register" next="/pro" />);
    const password = screen.getByLabelText("Mot de passe");
    const hint = () => document.getElementById("account-password-length")!;
    expect(password.getAttribute("aria-describedby")).toBe(
      "account-password-length",
    );
    expect(hint().textContent).toContain("0 / 8");
    fireEvent.change(password, { target: { value: "abcdef" } });
    expect(hint().textContent).toContain("6 / 8");
    expect(hint().className).not.toContain("text-ok");
    fireEvent.change(password, { target: { value: "abcdefgh" } });
    expect(hint().textContent).not.toContain("/ 8");
    expect(hint().className).toContain("text-ok");
    expect(hint().querySelector("svg")).not.toBeNull();
  });
});
