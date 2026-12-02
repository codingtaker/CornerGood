import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Category } from "@/lib/listings";
import { FakeRecognition } from "@/lib/fake-recognition";
import { SearchForm } from "../app/search-form";
import { VisualSearch } from "../app/visual-search";
import { LangProvider } from "./lang-provider";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const categories = [
  { id: "c1", slug: "reparation", name: "Réparation", applicableTo: null },
] as unknown as Category[];

beforeEach(() => {
  push.mockReset();
  FakeRecognition.last = null;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("voice search on the home page", () => {
  it("shows no microphone where the browser cannot listen", () => {
    render(<VisualSearch categories={categories} />);
    expect(
      screen.queryByRole("button", { name: /Dire ce que vous cherchez/ }),
    ).toBeNull();
  });

  it("listens, says so with the privacy note, then searches what was said", () => {
    vi.stubGlobal("webkitSpeechRecognition", FakeRecognition);
    render(<VisualSearch categories={categories} />);
    const mic = screen.getByRole("button", {
      name: "Dire ce que vous cherchez",
    });
    // The icon alone: its name comes from aria-label.
    expect(mic.textContent).toBe("");
    expect(mic.querySelector("svg")).not.toBeNull();
    fireEvent.click(mic);
    expect(mic.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toContain("Je vous écoute");
    expect(
      screen.getByText(/transcrite par le service de votre navigateur/),
    ).toBeTruthy();
    act(() => {
      FakeRecognition.last!.say("pharmacie");
      FakeRecognition.last!.onend?.();
    });
    expect(
      (screen.getByLabelText("Que cherchez-vous ?") as HTMLInputElement).value,
    ).toBe("pharmacie");
    expect(push).toHaveBeenCalledWith("/recherche?q=pharmacie");
    expect(mic.getAttribute("aria-pressed")).toBe("false");
  });

  it("explains a refused microphone, in the visitor's language", () => {
    vi.stubGlobal("webkitSpeechRecognition", FakeRecognition);
    render(
      <LangProvider lang="en">
        <VisualSearch categories={categories} />
      </LangProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Say what you are looking for" }),
    );
    expect(FakeRecognition.last!.lang).toBe("en-US");
    act(() => {
      FakeRecognition.last!.onerror?.({ error: "not-allowed" });
      FakeRecognition.last!.onend?.();
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "The microphone is refused",
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("stops when tapped again, without a message", () => {
    vi.stubGlobal("webkitSpeechRecognition", FakeRecognition);
    render(<VisualSearch categories={categories} />);
    const mic = screen.getByRole("button", {
      name: "Dire ce que vous cherchez",
    });
    fireEvent.click(mic);
    fireEvent.click(screen.getByRole("button", { name: "Arrêter" }));
    expect(FakeRecognition.last!.aborted).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("voice search on the search page", () => {
  it("replaces the words and searches with the other criteria kept", () => {
    vi.stubGlobal("webkitSpeechRecognition", FakeRecognition);
    render(
      <SearchForm
        categories={categories}
        communes={[
          { id: "k1", slug: "golfe-1", name: "Golfe 1", prefecture: "Golfe" },
        ]}
        initial={{ q: "ancien", commune: "golfe-1", open: true }}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Dire ce que vous cherchez" }),
    );
    act(() => {
      FakeRecognition.last!.say("couturière");
      FakeRecognition.last!.onend?.();
    });
    expect(push).toHaveBeenCalledWith(
      "/recherche?q=couturi%C3%A8re&commune=golfe-1&open=now",
    );
  });
});
