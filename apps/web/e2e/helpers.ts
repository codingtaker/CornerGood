import { expect, type Page } from "@playwright/test";
// Here, inside apps/web: the Docker image of the site copies nothing else.
import accounts from "./accounts.json";

export { accounts };
export type Account = { name: string; phone: string; password: string };

/** Signs in with a test account of accounts.json (cornergood_test only). */
export async function signIn(page: Page, account: Account): Promise<void> {
  await page.goto("/connexion");
  await page.getByLabel("Numéro de téléphone").fill(account.phone);
  await page
    .getByRole("textbox", { name: /^Mot de passe/ })
    .fill(account.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).not.toHaveURL(/\/connexion/);
}

/** Every confirmation (window.confirm) of the page is accepted. */
export function acceptDialogs(page: Page): void {
  page.on("dialog", (dialog) => void dialog.accept());
}
