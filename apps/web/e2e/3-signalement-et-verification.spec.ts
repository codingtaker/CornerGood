import { expect, test, type Page } from "@playwright/test";
import { accounts, signIn } from "./helpers";

/*
 * Journey 3 (ADR-081): trust in a listing. A moderator checks the seeded
 * listing by phone (ADR-080). A visitor sees the date, then reports that it
 * has closed: it is to be verified again. The moderator takes the report on,
 * visits the place, confirms the listing and closes the report. (The public
 * page is kept 60 s, so it is read once, after the check.)
 */
test.describe.configure({ mode: "serial" });

const NAME = "Garage Navigateur Mensah";
const PUBLIC_PAGE = "/fiches/garage-navigateur-mensah";

async function openInBackOffice(page: Page) {
  await page.goto(`/admin/fiches?q=${encodeURIComponent("Mensah")}`);
  await page
    .getByRole("link", { name: new RegExp(NAME) })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: NAME })).toBeVisible();
}

async function check(page: Page, method: string, note: string) {
  const panel = page
    .getByRole("heading", { name: "Vérification" })
    .locator("xpath=ancestor::section[1]");
  await panel.getByText(method, { exact: true }).click();
  await panel.getByRole("textbox").fill(note);
  await panel.getByRole("button", { name: "Marquer vérifiée" }).click();
  await expect(panel.getByText("Vérifiée", { exact: true })).toBeVisible();
}

test("un modérateur vérifie la fiche par téléphone", async ({ page }) => {
  await signIn(page, accounts.moderator);
  await openInBackOffice(page);
  await check(page, "Appel téléphonique", "Joint au 90 00 01 98 : ouvert.");
});

test("un visiteur signale que l'activité a fermé", async ({ page }) => {
  await page.goto(PUBLIC_PAGE);
  await expect(
    page.getByText(/Informations vérifiées par CornerGood le /),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Signaler une erreur sur cette fiche" })
    .click();
  await page.getByLabel("L'activité a fermé").check();
  await page
    .getByLabel("Expliquez en quelques mots")
    .fill("Le rideau est baissé depuis une semaine.");
  await page.getByRole("button", { name: "Envoyer le signalement" }).click();
  await expect(
    page.getByText("Merci. L'équipe CornerGood va vérifier cette fiche."),
  ).toBeVisible();
});

test("le modérateur traite le signalement et revérifie la fiche", async ({
  page,
}) => {
  await signIn(page, accounts.moderator);
  await page.goto("/admin/signalements");
  await page
    // On a phone, one card per report (the table is for computers).
    .getByRole("link", { name: new RegExp(`À traiter .*${NAME}`) })
    .first()
    .click();
  await expect(page.getByText("Vérification à refaire")).toBeVisible();
  await page.getByRole("button", { name: "Prendre en charge" }).click();
  await expect(page.getByRole("button", { name: "Résolu" })).toBeVisible();

  await openInBackOffice(page);
  await check(
    page,
    "Visite sur place",
    "Passé ce matin : ouvert, horaires réduits.",
  );

  await page.goBack();
  await page.goBack();
  await page
    .getByLabel("Note de traitement")
    .fill("Visite faite : le garage est ouvert, fiche revérifiée.");
  await page.getByRole("button", { name: "Résolu" }).click();
  await expect(page.getByText("Résolu").first()).toBeVisible();
});
