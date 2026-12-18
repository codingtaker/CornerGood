"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import { capturePosition, positionMessage } from "@/lib/geolocation";
import { searchHref, type SearchCriteria } from "@/lib/search";
import { useUi } from "@/components/lang-provider";

/**
 * The filters as small pills that stay pressed: "Ouvert maintenant" (by
 * the opening hours) and "Le plus proche" (nearest first; without a
 * position yet, the phone is asked for it). Each change starts again from
 * the first page. In the search form's row of pills (ADR-110), the form
 * shows the message under the row (onMessage).
 */
export function SearchFilters({
  criteria,
  onMessage,
}: {
  criteria: SearchCriteria;
  onMessage?: (message: string | null) => void;
}) {
  const ui = useUi();
  const router = useRouter();
  const [ownMessage, setOwnMessage] = useState<string | null>(null);
  const message = onMessage ? null : ownMessage;
  const setMessage = (next: string | null) =>
    onMessage ? onMessage(next) : setOwnMessage(next);
  const [locating, setLocating] = useState(false);

  const go = (next: SearchCriteria) =>
    router.push(searchHref({ ...next, page: undefined }));

  async function nearest() {
    if (criteria.sort === "distance") {
      go({ ...criteria, sort: undefined });
      return;
    }
    if (criteria.lat !== undefined) {
      go({ ...criteria, sort: "distance" });
      return;
    }
    setLocating(true);
    setMessage(null);
    try {
      const { lat, lng } = await capturePosition();
      go({ ...criteria, lat, lng, sort: "distance" });
    } catch (error) {
      setMessage(positionMessage(error, ui.geo));
    } finally {
      setLocating(false);
    }
  }

  return (
    <>
      <div
        role="group"
        aria-label={ui.filters.label}
        className="flex shrink-0 gap-2"
      >
        <Toggle
          icon="clock"
          label={ui.filters.openNow}
          pressed={Boolean(criteria.open)}
          onClick={() =>
            go({ ...criteria, open: criteria.open ? undefined : true })
          }
        />
        <Toggle
          icon="locate"
          label={locating ? ui.home.locating : ui.filters.nearest}
          pressed={criteria.sort === "distance"}
          disabled={locating}
          onClick={() => void nearest()}
        />
      </div>
      {message && (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
    </>
  );
}

function Toggle({
  icon,
  label,
  pressed,
  disabled,
  onClick,
}: {
  icon: IconName;
  label: string;
  pressed: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-line px-3 text-sm font-medium whitespace-nowrap disabled:opacity-60 ${
        pressed
          ? "border-accent bg-brand/15 text-accent"
          : "bg-surface text-brown"
      }`}
    >
      <Icon name={pressed ? "check" : icon} size={16} />
      {label}
    </button>
  );
}
