import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

/*
 * Journey 9 (ADR-096): the map shows where the visitor is, and how far each
 * place is from them. The exact position stays in the phone.
 */
const { places } = JSON.parse(
  readFileSync("public/data/osm-places.json", "utf8"),
) as { places: [string, number, number, number][] };
// Alone within about 100 m: no doubt about which one is touched.
const [name, lng, lat] = places.find(
  ([, x, y]) =>
    places.filter((p) => Math.hypot(p[1] - x, p[2] - y) < 0.001).length === 1,
)!;
/** About 440 m east of it. */
const me = { latitude: lat + 0.00004, longitude: lng + 0.00397, accuracy: 15 };

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    window.localStorage.setItem("cornergood-welcome-seen", "1"),
  );
});

test("un visiteur se situe sur la carte et voit à quelle distance est un lieu", async ({
  page,
  context,
}) => {
  await context.setGeolocation(me);
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  await page.goto("/recherche?vue=carte");
  const map = page.getByRole("region", { name: "Carte des résultats" });
  await expect(map.locator("canvas")).toBeVisible();
  // A round button on the full-screen map (ADR-114); nothing shown yet.
  await expect(page.getByRole("button", { name: "Me situer" })).toBeVisible();
  await expect(page.getByText("Vous êtes au point bleu")).toHaveCount(0);

  await context.grantPermissions(["geolocation"]);
  const copy = page.waitForResponse(/\/data\/osm-places\.json$/);
  await expect(async () => {
    await page.getByRole("button", { name: "Me situer" }).click();
    await expect(page.getByText("Vous êtes au point bleu")).toBeVisible({
      timeout: 2000,
    });
  }).toPass();
  // The map came to the visitor, close enough for the known places.
  await copy;

  await expect
    .poll(() => asked.filter((url) => url.includes("bbox=")).length)
    .toBeGreaterThan(1);

  // No address carries the exact position, nor an area centred on it.
  const areas = asked.filter((url) => url.includes("bbox="));
  for (const url of areas) {
    const [west, south, east, north] = new URL(url).searchParams
      .get("bbox")!
      .split(",")
      .map(Number);
    const off = Math.hypot(
      (west + east) / 2 - me.longitude,
      (south + north) / 2 - me.latitude,
    );
    expect(off).toBeGreaterThan(0.0001);
  }
  expect(asked.join(" ")).not.toContain(String(me.latitude));

  // Already allowed: the next map shows it by itself, where it opens.
  await page.goto(`/recherche?vue=carte&lat=${lat}&lng=${lng}`);
  await expect(page.getByText("Vous êtes au point bleu")).toBeVisible();
  const again = page.waitForResponse(/\/data\/osm-places\.json$/);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await again;
  // The card of the place touched, at the bottom of the map (ADR-114).
  const card = page
    .getByRole("button", { name: "Fermer la carte" })
    .locator("..");
  await expect(async () => {
    const box = (await map.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(card).toBeVisible({ timeout: 2000 });
  }).toPass();
  await expect(card).toContainText(name);
  await expect(card).toContainText("À 440 m de vous, à vol d'oiseau");
});

test("un visiteur qui refuse sa position garde la carte", async ({ page }) => {
  await page.goto("/recherche?vue=carte");
  await expect(
    page.getByRole("region", { name: "Carte des résultats" }).locator("canvas"),
  ).toBeVisible();
  await expect(async () => {
    await page.getByRole("button", { name: "Me situer" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "position" }),
    ).toBeVisible({ timeout: 2000 });
  }).toPass();
});

test("toucher « Me situer » pendant la recherche de la position amène la carte", async ({
  page,
  context,
}) => {
  // Allowed already: the map looks for the position by itself. The phone
  // answers only once the button has been touched.
  await context.grantPermissions(["geolocation"]);
  await page.addInitScript((coords) => {
    navigator.geolocation.watchPosition = (success) => {
      window.addEventListener("found", () =>
        success({ coords, timestamp: Date.now() } as GeolocationPosition),
      );
      return 1;
    };
  }, me);
  await page.goto("/recherche?vue=carte");
  // The round button says so in its name only, and pulses (ADR-114).
  const button = page.getByRole("button", {
    name: "Recherche de votre position",
  });
  await expect(button).toBeVisible();
  await button.click();
  // The map comes close enough to ask for the known places.
  const copy = page.waitForResponse(/\/data\/osm-places\.json$/);
  await page.evaluate(() => window.dispatchEvent(new Event("found")));
  await copy;
});
