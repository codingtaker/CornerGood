import { expect, test } from "@playwright/test";
import { acceptDialogs, accounts, signIn } from "./helpers";

/*
 * Journey 5 (ADR-087), last because it removes a seeded listing: the
 * administrator archives a listing for good, with a reason kept in the
 * history. (Its public page is kept 60 s by the site: not read here.)
 */
const NAME = "Garage Navigateur Mensah";

test("l'administrateur archive une fiche fermée pour de bon", async ({
  page,
}) => {
  acceptDialogs(page);
  await signIn(page, accounts.admin);
  await page.goto(`/admin/fiches?q=${encodeURIComponent("Mensah")}`);
  await page
    .getByRole("link", { name: new RegExp(NAME) })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: NAME })).toBeVisible();

  const panel = page
    .getByRole("heading", { name: "Archiver la fiche" })
    .locator("xpath=ancestor::section[1]");
  await panel
    .getByRole("textbox", { name: "Motif de l'archivage" })
    .fill("Garage fermé pour de bon, confirmé par téléphone.");
  await panel.getByRole("button", { name: "Archiver la fiche" }).click();

  const archived = page
    .getByRole("heading", { name: "Fiche archivée" })
    .locator("xpath=ancestor::section[1]");
  await expect(archived).toBeVisible();
  await expect(
    archived.getByText("Garage fermé pour de bon, confirmé par téléphone."),
  ).toBeVisible();
});
