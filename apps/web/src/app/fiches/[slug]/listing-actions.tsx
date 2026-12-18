"use client";

import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import type { Day, OpeningHours } from "@/lib/listings";
import { lomeMoment, openState, type OpenState } from "@/lib/opening";
import { useUi } from "@/components/lang-provider";
import { sendUsage, type ContactChannel } from "@/lib/usage";

export interface ListingAction {
  icon: IconName;
  label: string;
  /** A link (call, WhatsApp, a part of the page) … */
  href?: string;
  /** … or the share button. */
  share?: { title: string; text: string };
  external?: boolean;
  /** The main action, in full orange. */
  primary?: boolean;
  /** Counted, anonymously, when tapped (ADR-104). */
  contact?: ContactChannel;
}

/**
 * The listing's actions, two per row: an icon and a word, the call in full
 * orange. Only the actions the listing allows are given.
 */
export function ListingActions({
  actions,
  listing,
}: {
  actions: ListingAction[];
  /** The slug of the listing, for the count of contacts. */
  listing: string;
}) {
  return (
    // One row of round buttons, call first and filled (ADR-111).
    <ul
      className="grid gap-1"
      style={{
        gridTemplateColumns: `repeat(${actions.length}, minmax(0, 1fr))`,
      }}
    >
      {actions.map((action) => (
        <li key={action.label}>
          {action.share ? (
            <ShareButton {...action} share={action.share} />
          ) : (
            <a
              href={action.href}
              {...(action.external
                ? { target: "_blank", rel: "noopener noreferrer" }
                : {})}
              className={tile()}
              onClick={
                action.contact
                  ? () =>
                      sendUsage({
                        type: "CONTACT_CLICK",
                        listing,
                        channel: action.contact!,
                      })
                  : undefined
              }
            >
              <Round icon={action.icon} primary={action.primary} />
              {action.label}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * A link of the listing whose tap is counted, anonymously, when it is a way
 * to contact (ADR-104): the website. The other links are not counted.
 */
export function ContactLink({
  listing,
  channel,
  ...link
}: React.ComponentProps<"a"> & {
  listing: string;
  channel?: ContactChannel;
}) {
  return (
    <a
      {...link}
      onClick={
        channel
          ? () => sendUsage({ type: "CONTACT_CLICK", listing, channel })
          : undefined
      }
    />
  );
}

function tile(): string {
  return "flex w-full flex-col items-center gap-1.5 rounded-xl py-1 text-center text-xs font-medium text-brown focus-visible:ring-2 focus-visible:ring-accent";
}

/** The round part of an action: filled for the main one (Appeler). */
function Round({ icon, primary }: { icon: IconName; primary?: boolean }) {
  return (
    <span
      className={`flex h-12 w-12 items-center justify-center rounded-full ${
        primary
          ? "bg-accent text-on-accent shadow-soft"
          : "bg-cream text-accent"
      }`}
    >
      <Icon name={icon} size={22} />
    </span>
  );
}

/** The address to share: the page, without its parameters, ?src=partage. */
export function sharedLinkUrl(href: string): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?src=partage`;
}

/**
 * The phone's own share sheet (WhatsApp, SMS…) where there is one;
 * otherwise the address is copied, and the button says so.
 */
function ShareButton({
  icon,
  label,
  share,
}: ListingAction & { share: { title: string; text: string } }) {
  const ui = useUi();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={tile()}
      onClick={async () => {
        // The listing's own address, marked as a shared link for the
        // anonymous measure (ADR-105), whatever the app chosen.
        const url = sharedLinkUrl(window.location.href);
        try {
          if (navigator.share) {
            await navigator.share({ ...share, url });
            return;
          }
          await navigator.clipboard.writeText(url);
          setCopied(true);
        } catch {
          // closed by the visitor, or no clipboard: nothing to say
        }
      }}
    >
      <Round icon={copied ? "check" : icon} />
      <span aria-live="polite">{copied ? ui.listing.shareCopied : label}</span>
    </button>
  );
}

/**
 * "Ouvert · ferme à 18 h" or "Fermé · ouvre à 14 h", worked out in the
 * browser at the moment of reading, so that a page kept offline (ADR-022)
 * never shows an old answer. Nothing until then, or when today's hours are
 * not given.
 */
export function OpenNow({ hours }: { hours: OpeningHours | null }) {
  const ui = useUi();
  const [state, setState] = useState<OpenState>(null);
  useEffect(() => {
    const update = () => setState(openState(hours, new Date()));
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, [hours]);
  if (!state) return null;
  const text = state.open
    ? ui.listing.openUntil(
        state.closesAt === "24:00"
          ? ui.listing.midnight
          : ui.time(state.closesAt),
      )
    : state.opensAt
      ? ui.listing.closedOpensAt(ui.time(state.opensAt))
      : ui.listing.closedToday;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
        state.open ? "bg-ok-bg text-ok" : "bg-line text-brown"
      }`}
    >
      <Icon name="clock" size={14} />
      {text}
    </span>
  );
}

/**
 * Long text cut to a few lines, with "Lire la suite" to open it, as in
 * the reference design; a short text is shown whole, without the button.
 */
export function ReadMore({ text }: { text: string }) {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const long = text.length > READ_MORE_AFTER;
  return (
    <div className="flex flex-col items-start gap-1">
      <p
        className={`whitespace-pre-line text-muted ${long && !open ? "line-clamp-4" : ""}`}
      >
        {text}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="min-h-10 font-semibold text-accent"
        >
          {open ? ui.listing.readLess : ui.listing.readMore}
        </button>
      )}
    </div>
  );
}

/** Characters past which a description is cut. */
export const READ_MORE_AFTER = 220;

/** How many services show before "Voir les N services". */
export const SERVICES_SHOWN = 5;

/**
 * The services as a list with check marks, like the amenities of the
 * reference design: the first few, then a button for the rest.
 */
export function ServicesHighlights({
  services,
}: {
  services: { id: string; name: string; details: string | null }[];
}) {
  const ui = useUi();
  const [all, setAll] = useState(false);
  const shown = all ? services : services.slice(0, SERVICES_SHOWN);
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2 text-sm">
        {shown.map((service) => (
          <li key={service.id} className="flex items-start gap-3">
            <Icon
              name="checkCircle"
              size={22}
              className="mt-0.5 shrink-0 text-accent"
            />
            <span>
              <span className="font-medium">{service.name}</span>
              {service.details && (
                <span className="text-muted"> : {service.details}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
      {services.length > SERVICES_SHOWN && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="flex min-h-10 items-center justify-center gap-2 text-sm font-medium text-accent"
        >
          {all
            ? ui.listing.fewerServices
            : ui.listing.allServices(services.length)}
          <Icon name={all ? "close" : "arrowRight"} size={18} />
        </button>
      )}
    </div>
  );
}

/**
 * Today's hours in « Infos pratiques » (ADR-111): « Aujourd'hui : 8 h –
 * 18 h », or closed; nothing when today is not given. Worked out in the
 * browser (Lomé time), like OpenNow, for a page kept offline.
 */
export function TodayHours({ hours }: { hours: OpeningHours }) {
  const ui = useUi();
  const [day, setDay] = useState<Day | null>(null);
  useEffect(() => {
    const update = () => setDay(lomeMoment(new Date()).day);
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, []);
  if (!day || !(day in hours)) return null;
  const ranges = hours[day] ?? [];
  const text =
    ranges.length === 0
      ? ui.closedDay
      : ranges
          .map(([from, to]) => `${ui.time(from)} – ${ui.time(to)}`)
          .join(", ");
  return (
    <span>
      {ui.today} : {text}
    </span>
  );
}
