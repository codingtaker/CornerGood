"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Icon } from "@/components/icon";
import { capturePosition, positionMessage } from "@/lib/geolocation";
import type { Commune } from "@/lib/listings";
import { searchHref } from "@/lib/search";
import { useUi } from "@/components/lang-provider";

/**
 * "Autour de moi": a compact button, beside another quick action (`aside`,
 * the map on the home page). The phone asks for the position, then the
 * nearest listings come first, with their distance. Whoever refuses the GPS,
 * or has none, is then offered the commune list, which does the same job.
 */
export function AroundMe({
  communes,
  aside,
}: {
  communes: Commune[];
  aside?: ReactNode;
}) {
  const ui = useUi();
  const router = useRouter();
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function locate() {
    setLocating(true);
    setMessage(null);
    try {
      const { lat, lng } = await capturePosition();
      router.push(searchHref({ lat, lng, sort: "distance" }));
    } catch (error) {
      setMessage(positionMessage(error, ui.geo));
    } finally {
      setLocating(false);
    }
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void locate()}
          disabled={locating}
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-medium text-brown shadow-soft disabled:opacity-70"
        >
          <Icon name="locate" size={20} className="shrink-0 text-accent" />
          {locating ? ui.home.locating : ui.home.aroundMe}
        </button>
        {aside}
      </div>
      {message && (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
      {/* Without a position, the commune does the same job. */}
      {message && (
        <label className="flex items-center gap-2 text-sm">
          <Icon name="pin" size={18} className="shrink-0 text-accent" />
          <span className="sr-only">{ui.home.orCommune}</span>
          <select
            defaultValue=""
            onChange={(event) => {
              if (event.target.value) {
                router.push(searchHref({ commune: event.target.value }));
              }
            }}
            className="field flex-1"
          >
            <option value="">{ui.home.orCommune}</option>
            {communes.map((commune) => (
              <option key={commune.slug} value={commune.slug}>
                {commune.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
}
