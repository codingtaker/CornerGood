import { expect, test } from "@playwright/test";
import { accounts, signIn } from "./helpers";

/*
 * Mesure de H4 (ADR-086) : l'équipe choisit une requête de référence, la
 * même que celle de l'analyse de sensibilité, et compare les deux méthodes.
 */
test("un modérateur compare les deux méthodes sur une requête de référence", async ({
  page,
}) => {
  await signIn(page, accounts.moderator);
  await page.goto("/admin/evaluation");

  const list = page.getByRole("list").filter({ hasText: "R01" });
  await expect(list.getByRole("link")).toHaveCount(20);
  await list.getByRole("link", { name: /^R02 · plombier/ }).click();

  await expect(page).toHaveURL(/ref=R02/);
  await expect(page.getByRole("textbox", { name: "Requête" })).toHaveValue(
    "plombier",
  );
  await expect(page.getByText("Besoin à juger :")).toBeVisible();
  await expect(
    page.getByRole("link", { name: /^R02 · plombier/ }),
  ).toHaveAttribute("aria-current", "true");
  await expect(
    page.getByRole("heading", { name: "Classement multicritère" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Mot-clé seul" }),
  ).toBeVisible();
});
