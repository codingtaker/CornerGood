"use client";

import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import type { OpeningHours } from "@/lib/listings";
import { openState, type OpenState } from "@/lib/opening";
import { ui } from "@/lib/ui-text";
import { frenchTime } from "../../listing-extras";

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
}

/**
 * The listing's actions as large squares: an icon, a word, nothing to read
 * before tapping. Only the actions the listing allows are given.
 */
export function ListingActions({ actions }: { actions: ListingAction[] }) {
  return (
    <ul className="grid grid-cols-3 gap-2">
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
              className={tile(action.primary)}
            >
              <Icon name={action.icon} size={30} />
              {action.label}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

function tile(primary?: boolean): string {
  return `flex min-h-20 w-full flex-col items-center justify-center gap-1 rounded-2xl px-1 text-sm font-semibold ${
    primary
      ? "bg-accent text-white"
      : "border-2 border-brand/60 bg-white text-brown"
  }`;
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
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={tile()}
      onClick={async () => {
        const url = window.location.href;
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
      <Icon name={copied ? "check" : icon} size={30} />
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
          : frenchTime(state.closesAt),
      )
    : state.opensAt
      ? ui.listing.closedOpensAt(frenchTime(state.opensAt))
      : ui.listing.closedToday;
  return (
    <p
      className={`flex items-center gap-1.5 font-semibold ${state.open ? "text-green-800" : "text-brown"}`}
    >
      <Icon name="clock" size={20} />
      {text}
    </p>
  );
}
