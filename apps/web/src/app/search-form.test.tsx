import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchForm } from "./search-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const categories = [
  {
    id: "c1",
    slug: "reparation",
    name: "Réparation",
    applicableTo: null,
    parentId: null,
  },
  {
    id: "c2",
    slug: "mecanique-moto",
    name: "Mécanique moto",
    applicableTo: null,
    parentId: "c1",
  },
];
const communes = [
  { id: "k1", slug: "golfe-1", name: "Golfe 1", prefecture: "Golfe" },
];

const catalogue = {
  services: [
    { id: "s1", slug: "reparation-moto", name: "Réparation de moto" },
    {
      id: "s2",
      slug: "reparation-ecran-telephone",
      name: "Écran de téléphone",
    },
  ],
};

/** Opens a pill's panel. */
function openPill(name: string) {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${name}`) }));
  return screen.getByRole("dialog");
}

/** Taps a row of the open panel. */
function tap(name: RegExp | string) {
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: typeof name === "string" ? new RegExp(`^${name}`) : name,
    }),
  );
}

describe("SearchForm", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    push.mockReset();
    fetchMock.mockReset();
    fetchMock.mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify(catalogue))),
    );
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("goes to the results with what and where", () => {
    render(<SearchForm categories={categories} communes={communes} />);
    fireEvent.change(screen.getByLabelText("Que cherchez-vous ?"), {
      target: { value: " écran " },
    });
    openPill("Commune");
    tap("Golfe 1");
    expect(push).toHaveBeenLastCalledWith(
      "/recherche?q=%C3%A9cran&commune=golfe-1",
    );
    // The panel closed with the choice.
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Rechercher" }));
    expect(push).toHaveBeenLastCalledWith(
      "/recherche?q=%C3%A9cran&commune=golfe-1",
    );
  });

  it("chooses an activity in two steps: the category, then a subcategory", () => {
    render(
      <SearchForm
        categories={categories}
        communes={communes}
        initial={{ q: "moto" }}
      />,
    );
    const panel = openPill("Activité");
    expect(within(panel).getByRole("heading").textContent).toBe(
      "Choisir une activité",
    );
    // A category with subcategories opens its own step.
    tap("Réparation");
    expect(push).not.toHaveBeenCalled();
    expect(within(panel).getByRole("heading").textContent).toBe("Réparation");
    expect(
      within(panel).getByRole("button", {
        name: /Toute la catégorie Réparation/,
      }),
    ).toBeTruthy();
    tap("Mécanique moto");
    expect(push).toHaveBeenLastCalledWith(
      "/recherche?q=moto&category=mecanique-moto",
    );
  });

  it("goes back to the categories, or takes the whole category", () => {
    render(
      <SearchForm
        categories={categories}
        communes={communes}
        initial={{ q: "moto" }}
      />,
    );
    const panel = openPill("Activité");
    tap("Réparation");
    fireEvent.click(
      within(panel).getByRole("button", { name: "Retour aux activités" }),
    );
    expect(within(panel).getByRole("heading").textContent).toBe(
      "Choisir une activité",
    );
    tap("Réparation");
    tap(/Toute la catégorie Réparation/);
    expect(push).toHaveBeenLastCalledWith(
      "/recherche?q=moto&category=reparation",
    );
  });

  it("closes without choosing: the close button or Escape", () => {
    render(<SearchForm categories={categories} communes={communes} />);
    openPill("Activité");
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    openPill("Commune");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });

  it("offers the services of the chosen activity, and searches by one", async () => {
    render(
      <SearchForm
        categories={categories}
        communes={communes}
        initial={{ category: "mecanique-moto" }}
      />,
    );
    await screen.findByRole("button", { name: /^Service/ });
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/v1/services?category=mecanique-moto",
    );
    openPill("Service");
    tap("Réparation de moto");
    expect(push).toHaveBeenLastCalledWith(
      "/recherche?category=mecanique-moto&service=reparation-moto",
    );
  });

  it("drops the service when the activity changes", async () => {
    render(
      <SearchForm
        categories={categories}
        communes={communes}
        initial={{ category: "reparation", service: "reparation-moto" }}
      />,
    );
    // The pill shows the chosen service.
    expect(
      (await screen.findByRole("button", { name: /^Service/ })).textContent,
    ).toContain("Réparation de moto");
    openPill("Activité");
    tap("Réparation");
    tap("Mécanique moto");
    expect(push).toHaveBeenLastCalledWith("/recherche?category=mecanique-moto");
    // No activity, no service list. Reopened on a subcategory, the panel
    // shows its group first: back to all activities.
    const panel = openPill("Activité");
    expect(within(panel).getByRole("heading").textContent).toBe("Réparation");
    fireEvent.click(
      within(panel).getByRole("button", { name: "Retour aux activités" }),
    );
    tap("Toutes les activités");
    expect(screen.queryByRole("button", { name: /^Service/ })).toBeNull();
  });

  it("shows the choice on its pill", () => {
    render(
      <SearchForm
        categories={categories}
        communes={communes}
        initial={{ category: "mecanique-moto", commune: "golfe-1" }}
      />,
    );
    expect(
      screen.getByRole("button", { name: /^Activité/ }).textContent,
    ).toContain("Mécanique moto");
    expect(
      screen.getByRole("button", { name: /^Commune/ }).textContent,
    ).toContain("Golfe 1");
  });

  it("asks for something to look for instead of an empty search", () => {
    render(<SearchForm categories={categories} communes={communes} />);
    fireEvent.click(screen.getByRole("button", { name: "Rechercher" }));
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("2 lettres");
  });

  it("stays on the map, which needs no criterion", () => {
    render(
      <SearchForm
        categories={categories}
        communes={communes}
        initial={{ view: "map" }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Rechercher" }));
    expect(push).toHaveBeenCalledWith("/recherche?vue=carte");
    openPill("Activité");
    tap("Réparation");
    tap(/Toute la catégorie Réparation/);
    expect(push).toHaveBeenLastCalledWith(
      "/recherche?category=reparation&vue=carte",
    );
  });

  it("does not search an emptied choice when nothing else is left", () => {
    render(
      <SearchForm
        categories={categories}
        communes={communes}
        initial={{ commune: "golfe-1" }}
      />,
    );
    openPill("Commune");
    tap("Tout le Grand Lomé");
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("leaves the position to the filters: no button of its own", () => {
    render(<SearchForm categories={categories} communes={communes} />);
    expect(screen.queryByRole("button", { name: "Autour de moi" })).toBeNull();
  });

  it("can drop the position of the current search", () => {
    render(
      <SearchForm
        categories={categories}
        communes={communes}
        initial={{ q: "couture", lat: 6.131, lng: 1.223 }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Retirer" }));
    fireEvent.click(screen.getByRole("button", { name: "Rechercher" }));
    expect(push).toHaveBeenCalledWith("/recherche?q=couture");
  });

  it("puts the pickers and the filters on one row that scrolls (ADR-110)", () => {
    render(<SearchForm categories={categories} communes={communes} filters />);
    const open = screen.getByRole("button", { name: /Ouvert maintenant/ });
    const activity = screen.getByRole("button", { name: /Activité/ });
    const row = activity.parentElement as HTMLElement;
    expect(row.className).toContain("overflow-x-auto");
    expect(row.contains(open)).toBe(true);
    expect(row.contains(screen.getByRole("button", { name: /Commune/ }))).toBe(
      true,
    );
  });

  it("leaves the filters out without `filters`", () => {
    render(<SearchForm categories={categories} communes={communes} />);
    expect(
      screen.queryByRole("button", { name: /Ouvert maintenant/ }),
    ).toBeNull();
  });
});
