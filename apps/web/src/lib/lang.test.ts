import { afterEach, describe, expect, it, vi } from "vitest";

const cookieValue = { current: undefined as string | undefined };
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () =>
      cookieValue.current === undefined
        ? undefined
        : { value: cookieValue.current },
  }),
}));

const { getLang, getUi } = await import("./lang");

afterEach(() => {
  cookieValue.current = undefined;
});

describe("language on the server", () => {
  it("is French without a cookie", async () => {
    expect(await getLang()).toBe("fr");
  });

  it("is the language of the cookie", async () => {
    cookieValue.current = "en";
    expect(await getLang()).toBe("en");
    expect((await getUi()).nav.home).toBe("Home");
  });

  it("is French for a value it does not know", async () => {
    cookieValue.current = "xx";
    expect(await getLang()).toBe("fr");
  });
});
