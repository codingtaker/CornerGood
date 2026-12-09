import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/.well-known/assetlinks.json/route";
import manifest from "@/app/manifest";
import { ANDROID_PACKAGE, assetLinks, certFingerprints } from "./android";

// Two made-up fingerprints: 32 bytes each, as keytool prints them.
const UPLOAD_KEY = Array(32).fill("A1").join(":");
const PLAY_KEY = Array(32).fill("0F").join(":");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("certFingerprints", () => {
  it("is empty while no key exists", () => {
    expect(certFingerprints(undefined)).toEqual([]);
    expect(certFingerprints(" , ")).toEqual([]);
  });

  it("reads a comma-separated list, spaces and lower case allowed", () => {
    expect(
      certFingerprints(` ${UPLOAD_KEY} , ${PLAY_KEY.toLowerCase()},`),
    ).toEqual([UPLOAD_KEY, PLAY_KEY]);
  });

  it("drops a value that is not a SHA-256 fingerprint, and says so", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const sha1 = Array(20).fill("A1").join(":");
    expect(certFingerprints(`${sha1},${PLAY_KEY}`)).toEqual([PLAY_KEY]);
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe("assetLinks", () => {
  it("is an empty list without a fingerprint", () => {
    expect(assetLinks([])).toEqual([]);
  });

  it("lets the Android app, signed with either key, open the whole site", () => {
    expect(assetLinks([UPLOAD_KEY, PLAY_KEY])).toEqual([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.cornergoodtg.app",
          sha256_cert_fingerprints: [UPLOAD_KEY, PLAY_KEY],
        },
      },
    ]);
  });
});

describe("GET /.well-known/assetlinks.json", () => {
  it("answers [] as JSON while ANDROID_CERT_SHA256 is missing", async () => {
    vi.stubEnv("ANDROID_CERT_SHA256", "");
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.json()).toEqual([]);
  });

  it("reads ANDROID_CERT_SHA256 on each request, without a rebuild", async () => {
    vi.stubEnv("ANDROID_CERT_SHA256", PLAY_KEY);
    expect(await GET().json()).toEqual(assetLinks([PLAY_KEY]));
  });
});

describe("apps/android/twa-manifest.json", () => {
  const twa = JSON.parse(readFileSync("../android/twa-manifest.json", "utf8"));

  it("builds the package that assetlinks.json names", () => {
    expect(twa.packageId).toBe(ANDROID_PACKAGE);
  });

  it("agrees with the web app manifest", () => {
    const web = manifest();
    expect(twa.name).toBe(web.name);
    expect(twa.launcherName).toBe(web.short_name);
    expect(twa.startUrl).toBe(web.start_url);
    expect(twa.display).toBe(web.display);
    expect(twa.themeColor.toLowerCase()).toBe(web.theme_color);
    expect(twa.backgroundColor.toLowerCase()).toBe(web.background_color);
    const paths = web.icons?.map((icon) => icon.src);
    expect(paths).toContain(new URL(twa.iconUrl).pathname);
    expect(paths).toContain(new URL(twa.maskableIconUrl).pathname);
  });
});
