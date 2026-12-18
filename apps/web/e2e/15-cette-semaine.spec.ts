import { expect, test } from "@playwright/test";
import { accounts, signIn } from "./helpers";

/*
 * Journey 15 (ADR-106): the administrator writes « Cette semaine » — a
 * listing to discover and a news item with its source — and publishes it;
 * a visitor finds it from the home page. Taken off the page, it is gone.
 */
test("l'administrateur publie la semaine, un visiteur la lit", async ({
  page,
  browser,
}) => {
  await signIn(page, accounts.admin);
  await page.goto("/admin/semaine");
  // A run stopped halfway may have left the week published or filled in.
  const unpublish = page.getByRole("button", { name: "Retirer de la page" });
  if (await unpublish.isVisible()) await unpublish.click();
  await expect(page.getByText("Pas publiée")).toBeVisible();
  for (const remove of [/^Retirer$/, "Retirer cette actualité"]) {
    const button = page.getByRole("button", { name: remove });
    while ((await button.count()) > 0) await button.first().click();
  }

  await page.getByLabel("Chercher une fiche publiée").fill("Kodjo");
  await page.getByRole("button", { name: "Chercher" }).click();
  await page
    .getByRole("listitem")
    .filter({ hasText: "Atelier Navigateur Kodjo" })
    .getByRole("button", { name: "Ajouter" })
    .click();
  await page
    .getByLabel("Un mot pour la présenter (facultatif)")
    .fill("Répare les téléphones en une heure.");

  await page.getByRole("button", { name: "Ajouter une actualité" }).click();
  await page.getByLabel("Titre").fill("Marché de Noël à Bè");
  await page.getByLabel("Nom de la source").fill("Mairie Golfe 1");
  await page.getByLabel("Adresse de la source").fill("http://exemple.tg/x");
  await page.getByRole("button", { name: "Publier la semaine" }).click();
  await expect(page.getByText("La semaine est publiée.")).toBeVisible();
  await expect(page.getByText("Publiée", { exact: true })).toBeVisible();

  const visitor = await browser.newPage();
  await visitor.goto("/");
  await visitor.getByRole("button", { name: "Passer" }).click();
  // At the top of the home page, picture cards (ADR-107, ADR-109): the news
  // item, then the listing to discover.
  const block = visitor.getByRole("region", { name: /^Cette semaine/ });
  const slides = block.getByRole("list", { name: "Cette semaine" });
  await expect(
    slides.getByRole("link", { name: /Marché de Noël à Bè/ }),
  ).toBeVisible();
  await expect(
    slides.getByRole("link", { name: /1 activité choisie pour vous/ }),
  ).toContainText("Atelier Navigateur Kodjo");
  await block.getByRole("link", { name: "Tout voir" }).click();
  await expect(visitor).toHaveURL(/\/cette-semaine$/);

  // The cover: a pill per part, with its count (ADR-112).
  const cover = visitor.getByRole("region", { name: "Cette semaine à Lomé" });
  await expect(cover.getByRole("link", { name: "1 actualité" })).toBeVisible();
  await expect(
    cover.getByRole("link", { name: "1 à découvrir" }),
  ).toBeVisible();
  await expect(
    visitor.getByRole("heading", { name: "À découvrir cette semaine" }),
  ).toBeVisible();
  await expect(
    visitor.getByText("Répare les téléphones en une heure."),
  ).toBeVisible();
  await expect(
    visitor.getByRole("link", { name: "Partager la semaine sur WhatsApp" }),
  ).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=.*src%3Dpartage/);

  // The news item has its own page, with its source.
  await visitor
    .getByRole("link", { name: /Marché de Noël à Bè/ })
    .first()
    .click();
  await expect(visitor).toHaveURL(/\/cette-semaine\/actualites\/1$/);
  await expect(
    visitor.getByRole("link", { name: /Lire l'article sur Mairie Golfe 1/ }),
  ).toHaveAttribute("href", "http://exemple.tg/x");
  await visitor.goto("/cette-semaine");

  // The pages the visitor opened were compiled meanwhile, and the
  // development server's Fast Refresh may have touched the admin page while
  // it sat open: a click there was once lost. A fresh page first.
  await page.reload();
  await expect(page.getByText("Publiée", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Retirer de la page" }).click();
  await expect(page.getByText("Pas publiée")).toBeVisible();
  await visitor.reload();
  await expect(
    visitor.getByRole("heading", { name: "À découvrir cette semaine" }),
  ).toHaveCount(0);
  await visitor.close();
});
