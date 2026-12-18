import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// Here, inside apps/web: the Docker image of the site copies nothing else.
import accounts from "./accounts.json";
import { TEAM_PATH } from "./team-path";

export { accounts };
export type Account = {
  name: string;
  phone: string;
  password: string;
  /** Team accounts only: they sign in with a code (ADR-101). */
  email?: string;
};

/** Written by apps/api/test/browser/run-api.ts: what the API "sent". */
const OUTBOX = join(tmpdir(), "cornergood-e2e-outbox.jsonl");

/** How many messages the API has "sent" so far. */
export function outboxSize(): number {
  return readFileSync(OUTBOX, "utf8").split("\n").filter(Boolean).length;
}

/**
 * The code of the last message to this number or address, once it came;
 * only among the messages after the first `after` ones, so an older code
 * already used is never read.
 */
export async function lastCode(to: string, after = 0): Promise<string> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const lines = readFileSync(OUTBOX, "utf8")
      .split("\n")
      .filter(Boolean)
      .slice(after);
    for (const line of lines.reverse()) {
      if (!line) continue;
      const message = JSON.parse(line) as { to: string; text: string };
      if (message.to !== to) continue;
      const found = /(\d{3}) ?(\d{3})/.exec(message.text);
      if (found) return `${found[1]}${found[2]}`;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`No code sent to ${to}`);
}

/** The team sign-in: three elements, a code by SMS, the code (ADR-101). */
export async function signInTeam(page: Page, account: Account): Promise<void> {
  await page.goto(TEAM_PATH);
  await page.getByLabel("E-mail").fill(account.email ?? "");
  await page.getByLabel("Numéro de téléphone").fill(account.phone);
  await page
    .getByRole("textbox", { name: /^Mot de passe/ })
    .fill(account.password);
  await page.getByRole("button", { name: "Continuer" }).click();
  const before = outboxSize();
  await page.getByRole("button", { name: /^Par SMS/ }).click();
  await expect(page.getByText(/Un code vient d’être envoyé/)).toBeVisible();
  const code = await lastCode(
    `+228${account.phone.replace(/\D/g, "")}`,
    before,
  );
  await page.getByLabel("Code reçu par SMS").fill(code);
  await page.getByRole("button", { name: "Se connecter" }).click();
  // The secret address holds no "/connexion": wait to have left it.
  await page.waitForURL((url) => url.pathname !== TEAM_PATH);
}

/** Signs in with a test account of accounts.json (cornergood_test only). */
export async function signIn(page: Page, account: Account): Promise<void> {
  if (account.email) return signInTeam(page, account);
  await page.goto("/connexion");
  await page.getByLabel("Numéro de téléphone").fill(account.phone);
  await page
    .getByRole("textbox", { name: /^Mot de passe/ })
    .fill(account.password);
  const before = outboxSize();
  await page.getByRole("button", { name: "Se connecter" }).click();
  // A new browser asks for a code by WhatsApp or SMS (ADR-121).
  const step = page.getByRole("heading", { name: "Recevoir un code" });
  const asked = await Promise.race([
    step.waitFor().then(() => true),
    page
      .waitForURL((url) => !url.pathname.startsWith("/connexion"))
      .then(() => false),
  ]);
  if (asked) {
    await page.getByRole("button", { name: /^Par SMS/ }).click();
    const code = await lastCode(
      `+228${account.phone.replace(/\D/g, "")}`,
      before,
    );
    await page.getByLabel("Code reçu par SMS").fill(code);
    await page.getByRole("button", { name: "Se connecter" }).click();
  }
  await expect(page).not.toHaveURL(/\/connexion/);
}

/** Every confirmation (window.confirm) of the page is accepted. */
export function acceptDialogs(page: Page): void {
  page.on("dialog", (dialog) => void dialog.accept());
}
