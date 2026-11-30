"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { capturePosition } from "@/lib/geolocation";
import type { Commune } from "@/lib/listings";
import { searchHref } from "@/lib/search";
import { ui } from "@/lib/ui-text";

/**
 * "Autour de moi": one large button with the pin. The phone asks for the
 * position, then the nearest listings come first, with their distance. For
 * whoever refuses the GPS, or has none, the commune list does the same job.
 */
export function AroundMe({ communes }: { communes: Commune[] }) {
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
      setMessage((error as Error).message);
    } finally {
      setLocating(false);
    }
  }

  return (
    <section className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => void locate()}
        disabled={locating}
        className="flex min-h-20 items-center gap-4 rounded-2xl bg-accent px-4 py-3 text-left text-white shadow-sm disabled:opacity-70"
      >
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-accent">
          <Icon name="locate" size={34} />
        </span>
        <span className="flex flex-col">
          <span className="text-xl font-bold">
            {locating ? ui.home.locating : ui.home.aroundMe}
          </span>
          <span>{ui.home.aroundMeHint}</span>
        </span>
      </button>
      {message && (
        <p role="alert" className="text-sm text-red-700">
          {message}
        </p>
      )}
      <label className="flex items-center gap-2 text-sm">
        <Icon name="pin" size={20} className="shrink-0 text-accent" />
        <span className="sr-only">{ui.home.orCommune}</span>
        <select
          defaultValue=""
          onChange={(event) => {
            if (event.target.value) {
              router.push(searchHref({ commune: event.target.value }));
            }
          }}
          className="min-h-12 flex-1 rounded-xl border border-foreground/20 bg-white px-3"
        >
          <option value="">{ui.home.orCommune}</option>
          {communes.map((commune) => (
            <option key={commune.slug} value={commune.slug}>
              {commune.name}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
