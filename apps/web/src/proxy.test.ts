// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { config, proxy } from "./proxy";

const request = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie } : {},
  });

describe("proxy", () => {
  it("sends a visitor without a session to the sign-in page, keeping where they were going", () => {
    const response = proxy(request("/pro/fiches?onglet=1"));
    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location") as string);
    expect(location.pathname).toBe("/connexion");
    expect(location.searchParams.get("suivant")).toBe("/pro/fiches?onglet=1");
  });

  it("never shows the address of the team sign-in (ADR-101)", () => {
    const response = proxy(request("/admin?onglet=fiches"));
    const location = new URL(response.headers.get("location") as string);
    expect(location.pathname).toBe("/connexion");
    expect(location.searchParams.get("suivant")).toBe("/admin?onglet=fiches");
  });

  it("lets a visitor with a session cookie through: the page and the API check it", () => {
    const response = proxy(request("/pro", "cg_session=abc"));
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("only guards /pro and /admin", () => {
    for (const path of ["/", "/recherche", "/connexion", "/equipe/connexion"]) {
      expect(proxy(request(path)).headers.get("x-middleware-next")).toBe("1");
    }
    expect(
      proxy(request("/administration")).headers.get("location"),
    ).toBeNull();
  });

  it("runs on pages, never on files, _next or the API", () => {
    const [matcher] = config.matcher;
    const pattern = new RegExp("^" + matcher + "$");
    for (const page of ["/", "/admin", "/k7-porte-du-chef-2026", "/a/b"]) {
      expect(pattern.test(page)).toBe(true);
    }
    for (const file of [
      "/_next/static/x.js",
      "/api/v1/health",
      "/sw.js",
      "/manifest.webmanifest",
      "/robots.txt",
    ]) {
      expect(pattern.test(file)).toBe(false);
    }
  });
});

describe("the secret address of the team sign-in (ADR-103)", () => {
  const secret = "/k7-porte-du-chef-2026";
  afterEach(() => vi.unstubAllEnvs());

  it("shows the team page at the secret address only", () => {
    vi.stubEnv("TEAM_SIGN_IN_PATH", secret);
    const shown = proxy(request(secret + "?suivant=/admin"));
    const rewritten = new URL(
      shown.headers.get("x-middleware-rewrite") as string,
    );
    expect(rewritten.pathname).toBe("/equipe/connexion");
    expect(rewritten.searchParams.get("suivant")).toBe("/admin");
    expect(shown.headers.get("location")).toBeNull();
  });

  it("answers the folder of the page like any unknown address", () => {
    vi.stubEnv("TEAM_SIGN_IN_PATH", secret);
    for (const path of ["/equipe/connexion", "/equipe/connexion/"]) {
      const hidden = proxy(request(path));
      const rewritten = new URL(
        hidden.headers.get("x-middleware-rewrite") as string,
      );
      expect(rewritten.pathname).toBe("/_introuvable");
    }
  });

  it("keeps the page at its folder when the address is wrong, and says so", () => {
    vi.stubEnv("TEAM_SIGN_IN_PATH", "/court");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = proxy(request("/equipe/connexion"));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(
      proxy(request("/court")).headers.get("x-middleware-rewrite"),
    ).toBeNull();
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining("TEAM_SIGN_IN_PATH"),
    );
    error.mockRestore();
  });
});
