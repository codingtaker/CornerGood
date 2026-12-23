import { expect, test } from "@playwright/test";

/*
 * Journey 16: a visitor finds the on-duty pharmacies from the home page, and
 * the nearest one first. The list is the made-up one of run-api.ts:
 * Kondjigbale is never called.
 */
test("un visiteur trouve la pharmacie de garde la plus proche", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 6.13, longitude: 1.21 });
  await page.goto("/");
  await page.getByRole("button", { name: "Passer" }).click();
  await page.getByRole("link", { name: /Pharmacies de garde/ }).click();
  await expect(page).toHaveURL(/\/pharmacies-de-garde$/);

  const list = page.getByRole("list", { name: "Pharmacies de garde" });
  await expect(list.getByRole("heading").first()).toHaveText(
    "PHARMACIE ESSAI AGOE",
  );
  await expect(async () => {
    await page.getByRole("button", { name: "Les plus proches de moi" }).click();
    await expect(list.getByRole("heading").first()).toHaveText(
      "PHARMACIE ESSAI CENTRE",
      { timeout: 5_000 },
    );
  }).toPass();
  await expect(
    page.getByRole("link", {
      name: "Appeler PHARMACIE ESSAI CENTRE au 22 00 00 02",
    }),
  ).toHaveAttribute("href", "tel:+22822000002");
  await expect(page.getByRole("link", { name: "Kondjigbale" })).toBeVisible();
});
