/*
 * Who publishes CornerGood, for the legal pages (ADR-031). The repository is
 * public: names, addresses and contacts are never written here, but read on
 * the server from its environment (deploy/.env in production, .env.local in
 * development). Missing values give neutral wording, never invented details.
 */

/**
 * Date of the conditions of use and privacy policy in force. Change it, with
 * TERMS_VERSION in apps/api/src/auth/account-input.ts, whenever their text
 * changes in substance: each account keeps the version it accepted.
 */
export const LEGAL_VERSION = "2026-12-04";

/** "4 décembre 2026", or "4 December 2026" in English. */
export function legalVersionLabel(
  version: string = LEGAL_VERSION,
  lang: "fr" | "en" = "fr",
): string {
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${version}T00:00:00Z`));
}

export interface Publisher {
  /** Person or organisation that publishes the site. */
  name: string;
  /** Postal address or at least the city; null when not given. */
  address: string | null;
  email: string | null;
  phone: string | null;
  /** Hosting provider: name and address. */
  hosting: string | null;
}

export const DEFAULT_PUBLISHER_NAME =
  "CornerGood, projet de mémoire de fin d'études";
/** The same default, for an English visitor. */
export const DEFAULT_PUBLISHER_NAME_EN =
  "CornerGood, a final-year dissertation project";

type Env = Record<string, string | undefined>;

function value(env: Env, key: string): string | null {
  const raw = env[key]?.trim();
  return raw ? raw : null;
}

export function readPublisher(env: Env = process.env): Publisher {
  return {
    name: value(env, "LEGAL_PUBLISHER_NAME") ?? DEFAULT_PUBLISHER_NAME,
    address: value(env, "LEGAL_PUBLISHER_ADDRESS"),
    email: value(env, "LEGAL_CONTACT_EMAIL"),
    phone: value(env, "LEGAL_CONTACT_PHONE"),
    hosting: value(env, "LEGAL_HOSTING"),
  };
}

/** The three legal pages, in the order they are listed. */
export const LEGAL_PAGES = [
  { href: "/mentions-legales", key: "notice" },
  { href: "/confidentialite", key: "privacy" },
  { href: "/conditions", key: "terms" },
] as const;
