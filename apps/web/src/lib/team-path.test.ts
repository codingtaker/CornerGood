import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readTeamPath, TAKEN } from "./team-path";

describe("the secret address of the team sign-in (ADR-103)", () => {
  it("is not set by default: the page stays at its folder", () => {
    expect(readTeamPath(undefined)).toEqual({ path: null });
    expect(readTeamPath("  ")).toEqual({ path: null });
  });

  it("takes a long address of letters, digits, - and _", () => {
    expect(readTeamPath("/k7-porte-du-chef-2026")).toEqual({
      path: "/k7-porte-du-chef-2026",
    });
    expect(readTeamPath(" /entree/k7_porte_du_chef/ ")).toEqual({
      path: "/entree/k7_porte_du_chef",
    });
  });

  it("refuses a short, malformed or taken address, saying why", () => {
    for (const value of [
      "/court",
      "k7-porte-du-chef-2026",
      "/k7-porte.du-chef-2026",
      "/k7 porte du chef 2026",
      "/admin/k7-porte-du-chef",
      "/Equipe/k7-porte-du-chef",
    ]) {
      const read = readTeamPath(value);
      expect(read.path).toBeNull();
      expect("problem" in read && read.problem).toMatch(/^TEAM_SIGN_IN_PATH/);
    }
  });

  it("knows every folder of the site", () => {
    const folders = readdirSync(join(__dirname, "../app"), {
      withFileTypes: true,
    })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    for (const folder of folders) expect(TAKEN).toContain(folder);
  });
});
