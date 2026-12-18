import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EmailForm } from "./email-form";

describe("EmailForm (ADR-082)", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const field = () => screen.getByLabelText("Adresse e-mail");
  const save = () =>
    screen.getByRole("button", { name: "Enregistrer l'adresse" });

  it("tells the team its alerts arrive there", () => {
    render(<EmailForm initial={null} team />);
    expect(
      screen.getByText(/Les alertes de l'équipe arrivent ici/),
    ).toBeTruthy();
    expect((save() as HTMLButtonElement).disabled).toBe(true); // Nothing changed yet.
  });

  it("saves the address and says so", async () => {
    fetchMock.mockResolvedValue(
      new Response('{"email":"ama@example.org"}', { status: 200 }),
    );
    render(<EmailForm initial={null} team />);
    fireEvent.change(field(), { target: { value: " Ama@Example.org " } });
    fireEvent.click(save());

    expect((await screen.findByRole("status")).textContent).toContain(
      "Adresse enregistrée.",
    );
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/auth/me/email", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "Ama@Example.org" }),
    });
    expect((field() as HTMLInputElement).value).toBe("ama@example.org");
  });

  it("shows the API's refusal on the field", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        '{"message":"Vérifiez les champs indiqués.","fields":{"email":"Adresse e-mail invalide."}}',
        { status: 400 },
      ),
    );
    render(<EmailForm initial="old@example.org" team={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Modifier" }));
    fireEvent.change(field(), { target: { value: "pas-une-adresse" } });
    fireEvent.click(save());

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Adresse e-mail invalide.",
    );
    expect(field().getAttribute("aria-invalid")).toBe("true");
  });

  it("removes the address when emptied", async () => {
    fetchMock.mockResolvedValue(
      new Response('{"email":null}', { status: 200 }),
    );
    render(<EmailForm initial="old@example.org" team={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Modifier" }));
    fireEvent.change(field(), { target: { value: "" } });
    fireEvent.click(save());

    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toContain(
        "Adresse retirée.",
      ),
    );
  });

  it("is a row with the address in use, opened by « Modifier » (ADR-115)", () => {
    render(<EmailForm initial="old@example.org" team={false} />);
    expect(screen.getByText("old@example.org")).toBeTruthy();
    const edit = screen.getByRole("button", { name: "Modifier" });
    expect(edit.getAttribute("aria-expanded")).toBe("false");
    // Folded: the form is there, not shown.
    expect(
      screen.queryByRole("button", { name: "Enregistrer l'adresse" }),
    ).toBeNull();
    fireEvent.click(edit);
    expect(save()).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Fermer" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
  });

  it("is open from the start without an address", () => {
    render(<EmailForm initial={null} team={false} />);
    expect(screen.getByText("Aucune adresse")).toBeTruthy();
    expect(save()).toBeTruthy();
  });
});
