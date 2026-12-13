import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * The privacy page says what the code does (ADR-031): read both sources, as
 * src/lib/legal.test.ts does for the version of the conditions.
 */
const page = readFileSync(join(__dirname, "page.tsx"), "utf8");
const sessions = readFileSync(
  join(__dirname, "../../../../api/src/auth/session.service.ts"),
  "utf8",
);

const usage = readFileSync(
  join(__dirname, "../../../../api/src/usage/usage-input.ts"),
  "utf8",
);

describe("the privacy page", () => {
  it("keeps the words searched as long as the API does (ADR-104)", () => {
    const days = /QUERY_TEXT_DAYS = (\d+);/.exec(usage)?.[1];
    expect(days).toBeDefined();
    expect(page).toContain(`Mots cherchés : ${days} jours`);
    expect(page).toContain(`Words searched: ${days} days`);
  });

  it("gives the team's session the length the API keeps (ADR-101)", () => {
    const hours = /STAFF_SESSION_HOURS = (\d+);/.exec(sessions)?.[1];
    expect(hours).toBeDefined();
    expect(page).toContain(
      `Connexion d'un membre de l'équipe : ${hours} heures au plus.`,
    );
    expect(page).toContain(
      `A team member staying signed in: ${hours} hours at most.`,
    );
  });

  it("never gives the address of the team sign-in (ADR-101)", () => {
    expect(page).not.toMatch(/\/equipe/);
  });
});
