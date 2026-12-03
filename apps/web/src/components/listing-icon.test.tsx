import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ListingIcon } from "./listing-icon";

afterEach(cleanup);

const category = { slug: "commerce", parentSlug: null };

describe("the icon beside a listing's name", () => {
  it("shows the photo when chosen and available", () => {
    const { container } = render(
      <ListingIcon avatar="photo" category={category} photoUrl="/p.webp" />,
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/p.webp");
  });

  it("shows the category's drawing while the photo cannot be shown", () => {
    const { container } = render(
      <ListingIcon avatar="photo" category={category} photoUrl={null} />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")?.dataset.art).toBe("shop");
  });

  it("shows the chosen drawing", () => {
    const { container } = render(
      <ListingIcon avatar="art:scissors" category={category} />,
    );
    expect(container.querySelector("svg")?.dataset.art).toBe("scissors");
  });
});

describe("an imported image as the icon", () => {
  it("shows it once it can be shown, else the drawing", () => {
    const { container, rerender } = render(
      <ListingIcon avatar="image" category={category} imageUrl="/i.webp" />,
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/i.webp");
    rerender(
      <ListingIcon avatar="image" category={category} imageUrl={null} />,
    );
    expect(container.querySelector("svg")?.dataset.art).toBe("shop");
  });
});
