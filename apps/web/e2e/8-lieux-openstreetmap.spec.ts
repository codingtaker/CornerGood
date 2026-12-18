import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

/*
 * Journey 8 (ADR-094): on the map, a place known by OpenStreetMap only can
 * be tapped. The map opens on that very place, so it is under the middle.
 */
interface File {
  kinds: string[][];
  places: [string, number, number, number][];
}

test("un visiteur touche un lieu OpenStreetMap et obtient l'itinéraire", async ({
  page,
}) => {
  const { kinds, places } = JSON.parse(
    readFileSync("public/data/osm-places.json", "utf8"),
  ) as File;
  // Alone within about 100 m: no doubt about which one is touched.
  const index = places.findIndex(
    ([, lng, lat, kind]) =>
      kinds[kind].length === 2 &&
      places.filter((p) => Math.hypot(p[1] - lng, p[2] - lat) < 0.001)
        .length === 1,
  );
  const [name, lng, lat, kind] = places[index];

  await page.addInitScript(() =>
    window.localStorage.setItem("cornergood-welcome-seen", "1"),
  );
  const copy = page.waitForResponse(/\/data\/osm-places\.json$/);
  await page.goto(`/recherche?vue=carte&lat=${lat}&lng=${lng}`);
  const map = page.getByRole("region", { name: "Carte des résultats" });
  await expect(map.locator("canvas")).toBeVisible();

  // Zoomed out, the copy is not asked for; one step closer, it is.
  await page.getByRole("button", { name: "Zoom in" }).click();
  await copy;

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
  await expect(card).toContainText(kinds[kind][0]);
  await expect(card).toContainText("non vérifié par CornerGood");
  await expect(card.getByRole("link", { name: "Itinéraire" })).toHaveAttribute(
    "href",
    new RegExp(`destination=${lat},${lng}$`),
  );

  // The whole card is inside the map.
  await expect(async () => {
    const inner = (await card.boundingBox())!;
    const outer = (await map.boundingBox())!;
    expect(inner.y).toBeGreaterThanOrEqual(outer.y);
    expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height);
  }).toPass();
});
