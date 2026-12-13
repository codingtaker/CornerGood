import { expect, test } from "@playwright/test";
import { accounts, lastCode, outboxSize } from "./helpers";
import { TEAM_PATH } from "./team-path";

/*
 * Journey 12 (ADR-101): the administrator signs in with four elements. The
 * password alone is not enough any more: e-mail, phone and password, then a
 * code received by e-mail.
 */
const admin = accounts.admin;

test("l'administrateur se connecte avec un code reçu par e-mail", async ({
  page,
}) => {
  // The professionals' page opens nothing for the team, and says nothing
  // more than for a wrong password: no link, no address of the team page.
  await page.goto("/connexion?suivant=/admin");
  await page.getByLabel("Numéro de téléphone").fill(admin.phone);
  await page
    .getByRole("textbox", { name: /^Mot de passe/ })
    .fill(admin.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(
    page.getByText("Numéro ou mot de passe incorrect."),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/connexion\?suivant=/);
  await expect(page.locator('a[href*="equipe"]')).toHaveCount(0);

  // The folder of the page, readable in the public code, leads nowhere
  // (ADR-103).
  const folder = await page.goto("/equipe/connexion");
  expect(folder?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "Connexion de l'équipe" }),
  ).toHaveCount(0);

  // The administrator knows the secret address of the team page.
  await page.goto(TEAM_PATH);
  await expect(
    page.getByRole("heading", { name: "Connexion de l'équipe" }),
  ).toBeVisible();

  // One wrong element: the same answer, nothing said of which.
  await page.getByLabel("E-mail").fill("pas.le.bon@example.org");
  await page.getByLabel("Numéro de téléphone").fill(admin.phone);
  await page
    .getByRole("textbox", { name: /^Mot de passe/ })
    .fill(admin.password);
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(
    page.getByText("Ces informations ne permettent pas de vous connecter."),
  ).toBeVisible();

  await page.getByLabel("E-mail").fill(admin.email ?? "");
  await page.getByRole("button", { name: "Continuer" }).click();
  const byMail = page.getByRole("button", { name: /^Par e-mail/ });
  await expect(byMail).toContainText("a•••@example.org");
  await expect(page.getByRole("button", { name: /^Par SMS/ })).toContainText(
    "+228 90 •• •• 01",
  );
  const before = outboxSize();
  await byMail.click();
  await expect(page.getByText(/Un code vient d’être envoyé à/)).toBeVisible();

  await page.getByLabel("Code reçu par e-mail").fill("000 000");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Code incorrect ou expiré.")).toBeVisible();

  const code = await lastCode(admin.email ?? "", before);
  await page.getByLabel("Code reçu par e-mail").fill(code);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole("link", { name: "Fiches à examiner" }).first(),
  ).toBeVisible();
});
