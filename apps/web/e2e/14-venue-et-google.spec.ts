import { expect, test } from "@playwright/test";

/*
 * Journey 14 (ADR-105): a visitor scans a shop's sticker. The visit is
 * counted as coming from a QR code, then ?src= leaves the address bar; the
 * page gives Google one address and its LocalBusiness data, and shows the
 * other actors of the commune.
 */
test("un visiteur arrive par l'autocollant d'une boutique", async ({
  page,
}) => {
  const visit = page.waitForRequest(
    (request) =>
      request.url().endsWith("/api/v1/events") &&
      request.postData()?.includes('"VISIT"') === true,
  );
  await page.goto("/fiches/atelier-navigateur-kodjo?src=qr");
  expect((await visit).postDataJSON()).toEqual({
    type: "VISIT",
    returningWeekly: false,
    source: "QR",
  });
  await expect(page).toHaveURL(/\/fiches\/atelier-navigateur-kodjo$/);

  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/fiches\/atelier-navigateur-kodjo$/,
  );
  const data = JSON.parse(
    (await page
      .locator('script[type="application/ld+json"]')
      .textContent()) as string,
  ) as { "@type": string; name: string };
  expect(data).toMatchObject({
    "@type": "LocalBusiness",
    name: "Atelier Navigateur Kodjo",
  });

  // « Près d'ici »: the small cards of « À découvrir » (ADR-111). Couture
  // Navigateur Ama stays in Golfe 1; Mensah is moved by journey 10.
  const nearby = page.getByRole("region", { name: "Près d'ici", exact: true });
  await expect(
    nearby.getByRole("link", { name: /Couture Navigateur Ama/ }),
  ).toBeVisible();
  await expect(
    nearby.getByRole("link", { name: /Atelier Navigateur Kodjo/ }),
  ).toHaveCount(0);
});
