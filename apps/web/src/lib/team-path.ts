/*
 * The team signs in at a secret address set on the server (ADR-103): the code
 * is public, so the folder of the page (/equipe/connexion) can be read by
 * anyone. With TEAM_SIGN_IN_PATH set, the proxy shows the page there only,
 * and that folder answers like any unknown address.
 */

/** The folder of the page, in the public code. */
export const TEAM_PAGE = "/equipe/connexion";

/** Long enough not to be guessed: 16 characters or more. */
export const MIN_TEAM_PATH_LENGTH = 16;

/**
 * First parts that already lead somewhere: every folder of src/app (checked
 * by team-path.test.ts), the API and Next's own files.
 */
export const TAKEN = new Set([
  ".well-known",
  "_next",
  "accepter-les-conditions",
  "admin",
  "api",
  "compte-supprime",
  "cette-semaine",
  "conditions",
  "confidentialite",
  "connexion",
  "equipe",
  "fiches",
  "hors-ligne",
  "inscription",
  "installer",
  "mentions-legales",
  "mot-de-passe-oublie",
  "notifications",
  "pharmacies-de-garde",
  "phrase-secrete",
  "pro",
  "recherche",
]);

export type TeamPath = { path: string } | { path: null; problem?: string };

/**
 * The secret address from TEAM_SIGN_IN_PATH, or null when it is not set.
 * Letters, digits, - and _, in one or more parts: no dot, so that it never
 * looks like a file.
 */
export function readTeamPath(value: string | undefined): TeamPath {
  const raw = value?.trim() ?? "";
  if (raw === "") return { path: null };
  const path = raw.replace(/\/+$/, "");
  if (!/^(\/[A-Za-z0-9_-]+)+$/.test(path)) {
    return {
      path: null,
      problem: "TEAM_SIGN_IN_PATH: letters, digits, - and _ after a /",
    };
  }
  if (path.length < MIN_TEAM_PATH_LENGTH) {
    return {
      path: null,
      problem: `TEAM_SIGN_IN_PATH: ${MIN_TEAM_PATH_LENGTH} characters or more`,
    };
  }
  if (TAKEN.has(path.split("/")[1].toLowerCase())) {
    return {
      path: null,
      problem: "TEAM_SIGN_IN_PATH: starts like a page of the site",
    };
  }
  return { path };
}
