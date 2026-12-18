import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PasswordResetForm } from "./password-reset-form";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn() }),
}));

describe("PasswordResetForm", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    replace.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    render(<PasswordResetForm />);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("uses a code given by the team, without asking for an SMS", async () => {
    fireEvent.change(screen.getByLabelText("Numéro de téléphone"), {
      target: { value: "97 80 00 01" },
    });
    fireEvent.click(screen.getByRole("button", { name: "J'ai déjà un code" }));
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ user: {} }), { status: 200 }),
    );
    fireEvent.change(screen.getByLabelText(/Code reçu/), {
      target: { value: "042137" },
    });
    fireEvent.change(screen.getByLabelText(/Nouveau mot de passe/), {
      target: { value: "mot de passe tout neuf" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Changer mon mot de passe" }),
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/pro"));
    // One call only: the reset, no SMS requested.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/auth/password-reset");
    expect(JSON.parse(init.body as string)).toEqual({
      phone: "97 80 00 01",
      code: "042137",
      password: "mot de passe tout neuf",
    });
  });

  it("says nothing of the team, nor where it signs in (ADR-101)", async () => {
    fireEvent.change(screen.getByLabelText("Numéro de téléphone"), {
      target: { value: "97 80 00 02" },
    });
    fireEvent.click(screen.getByRole("button", { name: "J'ai déjà un code" }));
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ done: true }), { status: 200 }),
    );
    fireEvent.change(screen.getByLabelText(/Code reçu/), {
      target: { value: "042137" },
    });
    fireEvent.change(screen.getByLabelText(/Nouveau mot de passe/), {
      target: { value: "mot de passe tout neuf" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Changer mon mot de passe" }),
    );
    expect(
      await screen.findByText(
        "Votre mot de passe est changé. Vous pouvez vous connecter.",
      ),
    ).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(document.body.innerHTML).not.toContain("equipe");
  });

  it("asks for the number first", () => {
    fireEvent.click(screen.getByRole("button", { name: "J'ai déjà un code" }));
    expect(screen.getByRole("alert").textContent).toMatch(/numéro/);
    expect(screen.queryByLabelText(/Code reçu/)).toBeNull();
  });

  const toStep2 = (number = "90 12 34 56") => {
    fireEvent.change(screen.getByLabelText("Numéro de téléphone"), {
      target: { value: number },
    });
    fireEvent.click(screen.getByRole("button", { name: "J'ai déjà un code" }));
  };

  it("says which of the two steps one is at (ADR-118)", () => {
    expect(screen.getByText(/Étape 1 sur 2/).textContent).toContain(
      "Votre numéro",
    );
    toStep2();
    expect(screen.queryByText(/Étape 1 sur 2/)).toBeNull();
    expect(screen.getByText(/Étape 2 sur 2/)).toBeTruthy();
  });

  it("shows +228 before the number, then the number in a box to change (ADR-118)", () => {
    const phone = screen.getByLabelText("Numéro de téléphone");
    expect(phone.parentElement!.textContent).toContain("+228");
    toStep2();
    expect(screen.getByText("+228 90 12 34 56")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Changer" }));
    expect(
      (screen.getByLabelText("Numéro de téléphone") as HTMLInputElement).value,
    ).toBe("90 12 34 56");
  });

  it("does not add +228 to a number typed with its country code", () => {
    toStep2("+228 90 12 34 56");
    expect(screen.getByText("+228 90 12 34 56")).toBeTruthy();
  });

  it("writes the code large and spaced (ADR-118)", () => {
    toStep2();
    const code = screen.getByLabelText(/Code reçu/);
    expect(code.className).toContain("text-2xl");
    expect(code.className).toContain("text-center");
  });

  it("counts the 8 characters of the new password (ADR-118)", () => {
    toStep2();
    const password = screen.getByLabelText("Nouveau mot de passe");
    const hint = () => document.getElementById("reset-password-length")!;
    expect(password.parentElement!.querySelector("svg")).not.toBeNull();
    fireEvent.change(password, { target: { value: "abcdef" } });
    expect(hint().textContent).toContain("6 / 8");
    fireEvent.change(password, { target: { value: "abcdefgh" } });
    expect(hint().textContent).not.toContain("/ 8");
    expect(hint().className).toContain("text-ok");
  });
});
