import { expect, test } from "@playwright/test";

/*
 * Journey 1 (ADR-081): a visitor on a phone, first visit. The welcome screens
 * can be skipped; a search by name finds the listing seeded by run-api.ts;
 * its page gives the number to call.
 */
test("un visiteur cherche une activité et ouvre sa fiche", async ({ page }) => {
  await page.goto("/");

  // First visit: the welcome screens, once.
  await page.getByRole("button", { name: "Passer" }).click();
  await expect(page.getByRole("button", { name: "Passer" })).toBeHidden();

  await page.getByLabel("Que cherchez-vous ?").fill("Kodjo");
  await page.getByRole("button", { name: "Chercher" }).click();
  await expect(page).toHaveURL(/\/recherche\?.*q=Kodjo/);

  const result = page.getByRole("link", { name: /Atelier Navigateur Kodjo/ });
  await expect(result).toBeVisible();
  await result.click();

  await expect(page).toHaveURL(/\/fiches\/atelier-navigateur-kodjo$/);
  await expect(
    page.getByRole("heading", { name: "Atelier Navigateur Kodjo" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Appeler" })).toHaveAttribute(
    "href",
    "tel:+22890000199",
  );

  // Back on the home page, the welcome screens do not come back.
  await page.goto("/");
  await expect(page.getByLabel("Que cherchez-vous ?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Passer" })).toBeHidden();
});
