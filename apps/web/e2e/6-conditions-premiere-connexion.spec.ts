import { expect, test } from "@playwright/test";
import { accounts, lastCode, outboxSize } from "./helpers";

/*
 * Journey 6 (ADR-089): a professional whose account the team created (as
 * from the field survey) signs in, is asked to accept the conditions before
 * anything else, accepts them, and reaches the professional space.
 */
test("un compte créé par l'équipe accepte les conditions à sa première connexion", async ({
  page,
}) => {
  const account = accounts.invited;
  await page.goto("/connexion?suivant=/pro");
  await page.getByLabel("Numéro de téléphone").fill(account.phone);
  await page
    .getByRole("textbox", { name: /^Mot de passe/ })
    .fill(account.password);
  const before = outboxSize();
  await page.getByRole("button", { name: "Se connecter" }).click();

  // A new browser: a code by WhatsApp first (ADR-121).
  await page.getByRole("button", { name: /^Par WhatsApp/ }).click();
  await expect(page.getByText(/envoyé sur WhatsApp/)).toBeVisible();
  const code = await lastCode(
    `+228${account.phone.replace(/\D/g, "")}`,
    before,
  );
  await page.getByLabel("Code reçu sur WhatsApp").fill(code);
  await page.getByRole("button", { name: "Se connecter" }).click();

  await expect(page).toHaveURL(/\/accepter-les-conditions$/);
  await expect(
    page.getByRole("heading", { name: "Bienvenue sur CornerGood" }),
  ).toBeVisible();

  // The professional space stays closed until then.
  await page.goto("/pro");
  await expect(page).toHaveURL(/\/accepter-les-conditions$/);

  await page
    .getByRole("checkbox", { name: /J'accepte les conditions d'utilisation/ })
    .check();
  await page.getByRole("button", { name: "Accepter et continuer" }).click();
  await expect(page).toHaveURL(/\/pro$/);
});
