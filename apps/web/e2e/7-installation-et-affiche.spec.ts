import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { accounts, signIn } from "./helpers";

/*
 * Journey 7 (ADR-091): the poster of the team leads to the install page; a
 * professional finds the poster of a published listing, whose address
 * answers. The QR code itself is read back in src/lib/qr.test.ts.
 */
test("un visiteur trouve comment installer l'application", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Passer" }).click();
  // Offered once on the page: by the card.
  const card = page.getByRole("region", { name: "Installer l'application" });
  await card.getByRole("link", { name: "Voir comment l'installer" }).click();
  await expect(page).toHaveURL(/\/installer$/);
  await expect(
    page.getByRole("heading", { name: "CornerGood sur votre téléphone" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Continuer sans installer" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(card).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Installer l'application" }),
  ).toHaveCount(0);
});

test("un professionnel imprime l'affiche de sa fiche", async ({ page }) => {
  await signIn(page, accounts.professional);
  await page.goto("/pro");
  await page
    .getByRole("link", { name: /Atelier Navigateur Kodjo/ })
    .first()
    .click();
  await page.getByRole("link", { name: "Mon affiche avec QR code" }).click();
  await expect(page).toHaveURL(/\/affiche$/);
  await expect(
    page.getByRole("img", {
      // ?src=qr: a visit from the poster (ADR-105).
      name: /QR code vers .*\/fiches\/atelier-navigateur-kodjo\?src=qr$/,
    }),
  ).toBeVisible();
  // Under the code, the plain address to type by hand.
  await expect(
    page.getByText(/\/fiches\/atelier-navigateur-kodjo$/),
  ).toBeVisible();

  // On paper: the poster alone.
  await page.emulateMedia({ media: "print" });
  await expect(
    page.getByRole("heading", { name: "Atelier Navigateur Kodjo" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Imprimer l'affiche" }),
  ).toBeHidden();
  await expect(
    page.getByRole("navigation", { name: "Navigation" }),
  ).toBeHidden();
});

test("l'affiche de l'équipe est réservée au back-office", async ({ page }) => {
  await page.goto("/admin/affiche");
  await expect(page).toHaveURL(/\/connexion/);

  await signIn(page, accounts.moderator);
  await page.goto("/admin/affiche");
  const preview = page.getByRole("img", {
    name: /QR code vers cornergoodtg\.com\/installer$/,
  });
  await expect(preview).toBeVisible();
  // The picture is really there, not only its text.
  await expect
    .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(794);

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Télécharger le PDF" }).click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe("cornergood-installer-a5.pdf");
  const content = readFileSync(await saved.path());
  expect(content.subarray(0, 5).toString()).toBe("%PDF-");
});
