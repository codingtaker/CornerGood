import { expect, test } from "@playwright/test";
import { acceptDialogs, accounts, signIn } from "./helpers";

/*
 * Journey 2 (ADR-081), the heart of the platform, in three steps that follow
 * each other: a professional signs up and sends a listing for validation; the
 * administrator publishes it; a visitor then finds it in search.
 */
test.describe.configure({ mode: "serial" });

const NAME = "Plomberie Navigateur Afi";

test("un professionnel s'inscrit et envoie sa fiche en validation", async ({
  page,
}) => {
  await page.goto("/inscription");
  await page.getByLabel("Nom complet").fill("Afi Navigateur");
  await page.getByLabel("Numéro de téléphone").fill("90 00 02 01");
  await page
    .getByRole("textbox", { name: /^Mot de passe/ })
    .fill("afi plombiere 2026");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL(/\/pro/);

  await page.goto("/pro/fiches/nouvelle");
  // Goes to the customers: no position to take, communes served instead.
  await page
    .getByRole("button", { name: /Je me déplace chez mes clients/ })
    .click();
  await page
    .getByLabel("Commune où vous êtes basé")
    .selectOption({ label: "Golfe 1" });
  await page
    .getByRole("group", { name: "Communes où vous intervenez" })
    .getByText("Golfe 1")
    .click();
  await page.getByRole("button", { name: /Catégorie/ }).click();
  const sheet = page.getByRole("dialog", { name: "Choisir une catégorie" });
  await sheet.getByRole("button", { name: /^Réparation \d+ choix$/ }).click();
  // The sheet now lists the subcategories, under the title of the category.
  const sub = page.getByRole("dialog", { name: "Réparation" });
  await sub.getByRole("button", { name: "Plomberie", exact: true }).click();
  await expect(sub).toBeHidden();
  await page.getByLabel("Nom", { exact: true }).fill(NAME);
  await page.getByLabel("Téléphone", { exact: true }).fill("90 00 02 01");
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await expect(page).toHaveURL(/\/pro\/fiches\/[0-9a-f-]{36}$/);

  await page
    .getByLabel("Description")
    .fill("Réparation de fuites et pose de robinets, à domicile.");
  await page.getByRole("button", { name: "Envoyer pour validation" }).click();
  await expect(
    page.getByText("En attente de validation").first(),
  ).toBeVisible();
});

test("l'administrateur publie la fiche", async ({ page }) => {
  acceptDialogs(page);
  await signIn(page, accounts.admin);

  await page.goto("/admin/moderation");
  await page.getByRole("link", { name: new RegExp(NAME) }).click();
  await expect(page.getByRole("heading", { name: NAME })).toBeVisible();
  await page.getByRole("button", { name: "Publier" }).click();
  await expect(page.getByText("Publiée").first()).toBeVisible();
});

test("un visiteur trouve la fiche publiée", async ({ page }) => {
  await page.goto("/recherche?q=Plomberie");
  await page.getByRole("link", { name: new RegExp(NAME) }).click();
  await expect(page.getByRole("heading", { name: NAME })).toBeVisible();
  await expect(page.getByText(/fuites et pose de robinets/)).toBeVisible();
});
