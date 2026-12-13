import { expect, test } from "@playwright/test";
import { accounts, signInTeam } from "./helpers";

/*
 * Journey 13 (ADR-104): the anonymous measure of use. A visitor searches for
 * something nobody offers and taps a contact; the team sees the words, with
 * the digits masked, among the searches with no result.
 */
test("l'équipe voit les recherches sans résultat, sans savoir qui", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Passer" }).click();

  await page.getByLabel("Que cherchez-vous ?").fill("Soudeur introuvable 90");
  await page.getByRole("button", { name: "Chercher" }).click();
  await expect(page).toHaveURL(/\/recherche\?.*q=Soudeur/);

  // A tap on « Appeler » is counted; the call itself is not placed here.
  await page.goto("/fiches/atelier-navigateur-kodjo");
  await page.evaluate(() =>
    document.addEventListener("click", (event) => event.preventDefault(), true),
  );
  const counted = page.waitForRequest(
    (request) =>
      request.url().endsWith("/api/v1/events") &&
      request.postData()?.includes('"CONTACT_CLICK"') === true,
  );
  await page.getByRole("link", { name: "Appeler" }).click();
  expect((await counted).postDataJSON()).toEqual({
    type: "CONTACT_CLICK",
    listing: "atelier-navigateur-kodjo",
    channel: "PHONE",
  });

  await signInTeam(page, accounts.moderator);
  await page.goto("/admin/statistiques/usage?semaines=4");
  await expect(
    page.getByRole("heading", { name: "Usage du site" }),
  ).toBeVisible();
  const noResult = page.locator("section", {
    has: page.getByRole("heading", { name: "Recherches sans résultat" }),
  });
  await expect(noResult.getByText("soudeur introuvable #")).toBeVisible();
  await expect(page.getByText(/90/).filter({ hasText: "soudeur" })).toHaveCount(
    0,
  );
});
