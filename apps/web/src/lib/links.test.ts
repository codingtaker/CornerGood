import { describe, expect, it } from "vitest";
import { presentLinks, shortLink } from "./links";

describe("listing links", () => {
  it("lists the links present, website first, networks after", () => {
    expect(presentLinks(null)).toEqual([]);
    expect(
      presentLinks({
        tiktok: "https://www.tiktok.com/@ama",
        website: "https://ama.tg/",
      }).map((link) => link.kind),
    ).toEqual(["website", "tiktok"]);
  });

  it("shortens each link to what people recognise", () => {
    expect(shortLink("website", "https://www.salon-ama.tg/")).toBe(
      "salon-ama.tg",
    );
    expect(shortLink("website", "http://salon-ama.tg/tarifs")).toBe(
      "salon-ama.tg/tarifs",
    );
    expect(shortLink("instagram", "https://www.instagram.com/salon_ama")).toBe(
      "@salon_ama",
    );
    expect(shortLink("tiktok", "https://www.tiktok.com/@salon.ama")).toBe(
      "@salon.ama",
    );
    // A page known only by its number: the network's name.
    expect(
      shortLink("facebook", "https://www.facebook.com/profile.php?id=1000123"),
    ).toBe("Facebook");
  });
});
