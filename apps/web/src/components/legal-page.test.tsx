import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readPublisher } from "@/lib/legal";
import { translator } from "@/lib/ui-text";
import { PublisherContact, PublisherName } from "./legal-page";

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

  it("speaks English to an English visitor", () => {
    const en = translator("en");
    render(<PublisherContact publisher={readPublisher({})} t={en} />);
    expect(screen.getByText(/will be given here/)).toBeTruthy();
    cleanup();
    render(
      <PublisherContact
        publisher={readPublisher({ LEGAL_CONTACT_PHONE: "+228 90 00 00 00" })}
        t={en}
      />,
    );
    expect(screen.getByText(/Phone or WhatsApp:/)).toBeTruthy();
  });
});

describe("PublisherName", () => {
  afterEach(cleanup);

  it("translates the default name, never one that was set", () => {
    render(
      <PublisherName publisher={readPublisher({})} t={translator("en")} />,
    );
    expect(screen.getByText(/final-year dissertation project/)).toBeTruthy();
    cleanup();
    render(
      <PublisherName
        publisher={readPublisher({ LEGAL_PUBLISHER_NAME: "Ama Mensah" })}
        t={translator("en")}
      />,
    );
    expect(screen.getByText("Ama Mensah")).toBeTruthy();
  });
});
