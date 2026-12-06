import { expect, test } from "@playwright/test";
import { acceptDialogs, accounts, signIn } from "./helpers";

/*
 * Journey 2 (ADR-081), the heart of the platform, in three steps that follow
 * each other: a professional signs up and sends a listing for validation; the
 * administrator publishes it; a visitor then finds it in search.
 */
test.describe.configure({ mode: "serial" });

// A number and a name of their own at each attempt: a retry (a new worker,
// this file read again) runs the three steps again on the same database,
// where the first attempt may already have signed up.
const RUN = String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
const PHONE = `91 ${RUN.slice(0, 2)} ${RUN.slice(2, 4)} ${RUN.slice(4)}`;
const NAME = `Plomberie Navigateur ${RUN}`;

test("un professionnel s'inscrit et envoie sa fiche en validation", async ({
  page,
}) => {
  await page.goto("/inscription");
  await page.getByLabel("Nom complet").fill("Afi Navigateur");
  await page.getByLabel("Numéro de téléphone").fill(PHONE);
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
  await page.getByLabel("Téléphone", { exact: true }).fill(PHONE);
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
