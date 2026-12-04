import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readPublisher } from "@/lib/legal";
import { PublisherContact } from "./legal-page";

describe("PublisherContact", () => {
  afterEach(cleanup);

  it("says plainly that the contact is not given yet", () => {
    render(<PublisherContact publisher={readPublisher({})} />);
    expect(screen.getByText(/seront indiquées ici/)).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("gives links that open the mail and the phone", () => {
    render(
      <PublisherContact
        publisher={readPublisher({
          LEGAL_CONTACT_EMAIL: "contact@example.org",
          LEGAL_CONTACT_PHONE: "+228 90 00 00 00",
        })}
      />,
    );
    expect(
      screen
        .getByRole("link", { name: "contact@example.org" })
        .getAttribute("href"),
    ).toBe("mailto:contact@example.org");
    expect(
      screen
        .getByRole("link", { name: "+228 90 00 00 00" })
        .getAttribute("href"),
    ).toBe("tel:+22890000000");
  });
});
