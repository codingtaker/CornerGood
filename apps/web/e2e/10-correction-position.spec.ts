import { expect, test } from "@playwright/test";
import { accounts, signIn } from "./helpers";

/*
 * Journey 10 (ADR-098): a listing is at the wrong place. The administrator
 * pastes the coordinates noted on the spot, sees the pin move on the map, and
 * publishes. The listing then shows the new place, its commune and the note.
 */
const NAME = "Garage Navigateur Mensah";

test("l'administrateur corrige la position d'une fiche publiée", async ({
  page,
}) => {
  await signIn(page, accounts.admin);
  await page.goto(`/admin/fiches?q=${encodeURIComponent("Mensah")}`);
  await page
    .getByRole("link", { name: new RegExp(NAME) })
    .first()
    .click();
  await page.getByRole("link", { name: "Corriger la position" }).click();
  await expect(page).toHaveURL(/\/corriger#position$/);

  const form = page.locator("#position");
  const map = form.getByLabel("Carte pour placer l'épingle");
  await expect(map.locator("canvas")).toBeVisible();
  await expect(form.getByText("Position actuelle.")).toBeVisible();

  // The wrong way round: refused, nothing moves.
  await form.getByLabel("Coordonnées").fill("1.233431, 6.157323");
  await form
    .getByLabel("Pourquoi la position est corrigée")
    .fill("Position relevée sur place.");
  await form.getByRole("button", { name: "Publier la position" }).click();
  await expect(form.getByText(/hors du Grand Lomé/)).toBeVisible();

  await form.getByLabel("Coordonnées").fill("6.157323/1.233431");
  await expect(form.getByText(/^Déplacée de /)).toBeVisible();
  await expect(map.locator(".maplibregl-marker")).toBeInViewport();
  await form.getByRole("button", { name: "Publier la position" }).click();

  await expect(page).toHaveURL(/\/admin\/fiches\/[0-9a-f-]+$/);
  await expect(page.getByText("6.15732, 1.23343")).toBeVisible();
  await expect(page.getByText("Golfe 2").first()).toBeVisible();
  await expect(page.getByText("Position relevée sur place.")).toBeVisible();
});
