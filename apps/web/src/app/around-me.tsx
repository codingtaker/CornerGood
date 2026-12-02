"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { capturePosition, positionMessage } from "@/lib/geolocation";
import type { Commune } from "@/lib/listings";
import { searchHref } from "@/lib/search";
import { useUi } from "@/components/lang-provider";

/**
 * "Autour de moi": one large button with the pin. The phone asks for the
 * position, then the nearest listings come first, with their distance. For
 * whoever refuses the GPS, or has none, the commune list does the same job.
 */
export function AroundMe({ communes }: { communes: Commune[] }) {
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
      <button
        type="button"
        onClick={() => void locate()}
        disabled={locating}
        className="flex min-h-12 items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2.5 text-left text-brown shadow-soft disabled:opacity-70"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand/15 text-accent">
          <Icon name="locate" size={22} />
        </span>
        <span className="flex flex-1 flex-col">
          <span className="font-semibold">
            {locating ? ui.home.locating : ui.home.aroundMe}
          </span>
          <span className="text-sm text-muted">{ui.home.aroundMeHint}</span>
        </span>
        <Icon name="arrowRight" size={20} className="text-accent" />
      </button>
      {message && (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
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
    </section>
  );
}
