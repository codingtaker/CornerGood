import { expect, test } from "@playwright/test";
import { accounts, signIn } from "./helpers";

/*
 * Journey 11 (ADR-100): a new team member chooses the secret phrase that
 * opens every security message, before the back-office opens. The phrase is
 * never shown again, only the date it was saved.
 */
const PHRASE = "Bonjour, recrue du navigateur";

test("une recrue choisit sa phrase secrète avant le back-office", async ({
  page,
}) => {
  await signIn(page, accounts.newcomer);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/phrase-secrete$/);
  await expect(
    page.getByRole("heading", { name: "Choisissez votre phrase secrète" }),
  ).toBeVisible();

  await page.getByLabel("Votre phrase secrète").fill(PHRASE);
  await page.getByLabel("Votre mot de passe").fill("pas le bon");
  await page.getByRole("button", { name: "Enregistrer la phrase" }).click();
  await expect(page.getByText("Mot de passe incorrect.")).toBeVisible();

  await page.getByLabel("Votre mot de passe").fill(accounts.newcomer.password);
  await page.getByRole("button", { name: "Enregistrer la phrase" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole("link", { name: "Fiches à examiner" }).first(),
  ).toBeVisible();

  // On the account page, a row of « Sécurité », closed once the phrase is
  // set (ADR-115); opened, it gives the date, never the phrase.
  await page.goto("/pro/compte");
  const section = page.locator("details#phrase");
  const row = section.locator("summary");
  await expect(row).toContainText("Phrase secrète");
  await expect(row).toContainText("Définie");
  await row.click();
  await expect(section.getByText(/Phrase enregistrée le /)).toBeVisible();
  await expect(page.getByText(PHRASE)).toHaveCount(0);
  await expect(section.getByLabel("Nouvelle phrase secrète")).toHaveValue("");
});
