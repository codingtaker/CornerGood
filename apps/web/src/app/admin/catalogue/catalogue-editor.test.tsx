import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CatalogueEditor, type CatalogueCategory } from "./catalogue-editor";

const sport: CatalogueCategory = {
  id: "c1",
  parentId: null,
  name: "Sport",
  slug: "sport",
  applicableTo: "BUSINESS",
  isActive: true,
  listings: 3,
  children: [
    {
      id: "c2",
      parentId: "c1",
      name: "Football",
      slug: "football",
      applicableTo: "BUSINESS",
      isActive: true,
      listings: 2,
      children: [],
      services: [],
    },
  ],
  services: [
    {
      id: "s1",
      name: "Vestiaires",
      slug: "vestiaires",
      isActive: false,
      listings: 0,
    },
  ],
};
const culture: CatalogueCategory = {
  ...sport,
  id: "c3",
  name: "Culture",
  slug: "culture",
  listings: 0,
  children: [],
  services: [],
};

describe("CatalogueEditor", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const sent = (index = 0) => {
    const [url, init] = fetchMock.mock.calls[index] as [string, RequestInit];
    return {
      url,
      method: init.method,
      body: JSON.parse(init.body as string) as unknown,
    };
  };

  it("lets a moderator read it, without any control", () => {
    render(<CatalogueEditor initial={[sport, culture]} admin={false} />);
    expect(screen.getByText("Football")).toBeTruthy();
    expect(screen.getByText("3 fiches")).toBeTruthy();
    expect(screen.getByText("Désactivé")).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  });

  it("adds a category and draws the catalogue the API sends back", async () => {
    const added = { ...culture, id: "c4", name: "Élevage", slug: "elevage" };
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ categories: [sport, culture, added] }), {
        status: 201,
      }),
    );
    render(<CatalogueEditor initial={[sport, culture]} admin />);
    fireEvent.change(screen.getAllByLabelText("Nom")[0], {
      target: { value: "Élevage" },
    });
    fireEvent.change(screen.getByLabelText("Pour"), {
      target: { value: "COMMUNITY" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Ajouter" })[0]);
    await waitFor(() => expect(screen.getByText("Élevage")).toBeTruthy());
    expect(sent()).toEqual({
      url: "/api/v1/admin/catalogue/categories",
      method: "POST",
      body: { name: "Élevage", applicableTo: "COMMUNITY" },
    });
  });

  it("moves, renames and keeps the first and last in their place", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ categories: [culture, sport] }), {
        status: 200,
      }),
    );
    render(<CatalogueEditor initial={[sport, culture]} admin />);
    expect(
      (
        screen.getByRole("button", {
          name: "Monter Sport",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Descendre Sport" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sent()).toEqual({
      url: "/api/v1/admin/catalogue/categories/c1/move",
      method: "POST",
      body: { direction: "down" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Renommer Football" }));
    fireEvent.change(screen.getByLabelText("Nouveau nom"), {
      target: { value: "Football à 5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Renommer" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(sent(1)).toEqual({
      url: "/api/v1/admin/catalogue/categories/c2",
      method: "PATCH",
      body: { name: "Football à 5" },
    });
  });

  it("says why a category in use cannot be switched off", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          message:
            "Fiches publiées, suspendues ou en attente qui utilisent encore cette catégorie : 3. Changez d'abord leur catégorie ou leurs services.",
          count: 3,
        }),
        { status: 409 },
      ),
    );
    render(<CatalogueEditor initial={[sport]} admin />);
    fireEvent.click(screen.getByRole("button", { name: "Désactiver Sport" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/encore/),
    );
    expect(sent().body).toEqual({ isActive: false });
    // The catalogue on screen is unchanged.
    expect(
      screen.getByRole("button", { name: "Désactiver Sport" }),
    ).toBeTruthy();
  });

  it("switches a service back on", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ categories: [sport] }), { status: 200 }),
    );
    render(<CatalogueEditor initial={[sport]} admin />);
    fireEvent.click(
      screen.getByRole("button", { name: "Réactiver Vestiaires" }),
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sent()).toEqual({
      url: "/api/v1/admin/catalogue/services/s1",
      method: "PATCH",
      body: { isActive: true },
    });
  });
});
