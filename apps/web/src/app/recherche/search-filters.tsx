"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import { capturePosition } from "@/lib/geolocation";
import { searchHref, type SearchCriteria } from "@/lib/search";
import { ui } from "@/lib/ui-text";

/**
 * The filters as large buttons that stay pressed: "Ouvert maintenant" (by
 * the opening hours) and "Le plus proche" (nearest first; without a
 * position yet, the phone is asked for it). Each change starts again from
 * the first page.
 */
export function SearchFilters({ criteria }: { criteria: SearchCriteria }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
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
      setMessage((error as Error).message);
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        role="group"
        aria-label={ui.filters.label}
        className="grid grid-cols-2 gap-2"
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
        <p role="alert" className="text-sm text-red-700">
          {message}
        </p>
      )}
    </div>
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
      className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 px-3 text-sm font-semibold disabled:opacity-60 ${
        pressed
          ? "border-accent bg-accent text-white"
          : "border-brand bg-white text-brown"
      }`}
    >
      <Icon name={pressed ? "check" : icon} size={22} />
      {label}
    </button>
  );
}
