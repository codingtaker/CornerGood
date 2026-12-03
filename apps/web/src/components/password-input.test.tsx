import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PasswordInput } from "./password-input";

describe("PasswordInput", () => {
  afterEach(cleanup);

  it("hides the password, then shows it and hides it again", () => {
    render(
      <label>
        Mot de passe
        <PasswordInput name="password" defaultValue="secret-de-test" />
      </label>,
    );
    const input = screen.getByLabelText("Mot de passe") as HTMLInputElement;
    expect(input.type).toBe("password");

    fireEvent.click(
      screen.getByRole("button", { name: "Afficher le mot de passe" }),
    );
    expect(input.type).toBe("text");
    expect(input.value).toBe("secret-de-test");

    fireEvent.click(
      screen.getByRole("button", { name: "Masquer le mot de passe" }),
    );
    expect(input.type).toBe("password");
  });

  it("never sends the form when the eye is tapped", () => {
    let sent = false;
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          sent = true;
        }}
      >
        <PasswordInput name="password" aria-label="Mot de passe" />
      </form>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Afficher le mot de passe" }),
    );
    expect(sent).toBe(false);
  });
});
