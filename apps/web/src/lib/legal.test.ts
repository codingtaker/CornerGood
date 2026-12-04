import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_PUBLISHER_NAME,
  LEGAL_VERSION,
  legalVersionLabel,
  readPublisher,
} from "./legal";

describe("readPublisher", () => {
  it("invents nothing when the settings are empty", () => {
    expect(readPublisher({ LEGAL_CONTACT_EMAIL: "  " })).toEqual({
      name: DEFAULT_PUBLISHER_NAME,
      address: null,
      email: null,
      phone: null,
      hosting: null,
    });
  });

  it("reads and trims what the server sets", () => {
    expect(
      readPublisher({
        LEGAL_PUBLISHER_NAME: " Équipe Exemple ",
        LEGAL_PUBLISHER_ADDRESS: "Lomé, Togo",
        LEGAL_CONTACT_EMAIL: "contact@example.org",
        LEGAL_CONTACT_PHONE: "+228 90 00 00 00",
        LEGAL_HOSTING: "Hébergeur Exemple, 1 rue Exemple",
      }),
    ).toEqual({
      name: "Équipe Exemple",
      address: "Lomé, Togo",
      email: "contact@example.org",
      phone: "+228 90 00 00 00",
      hosting: "Hébergeur Exemple, 1 rue Exemple",
    });
  });
});

describe("the version of the conditions", () => {
  it("is written as a date in French", () => {
    expect(legalVersionLabel("2026-12-04")).toBe("4 décembre 2026");
    expect(legalVersionLabel("2026-12-04", "en")).toBe("4 December 2026");
  });

  // The API records, for each account, the version accepted at sign-up.
  it("is the one the API records at sign-up", () => {
    const api = readFileSync(
      join(__dirname, "../../../api/src/auth/account-input.ts"),
      "utf8",
    );
    expect(api).toContain(`export const TERMS_VERSION = '${LEGAL_VERSION}';`);
  });
});
