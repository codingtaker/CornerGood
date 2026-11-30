"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { askCopyDate, savedAtLabel, startServiceWorker } from "@/lib/offline";
import { useUi } from "@/components/lang-provider";

/**
 * Starts the offline mode once, and says so when the page shown is a copy
 * kept on the phone (contract §8: the page shows the date of its last
 * update), since a listing may have changed since.
 */
export function OfflineSupport() {
  const ui = useUi();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    startServiceWorker(process.env.NODE_ENV === "production").catch(
      () => undefined, // the site works without it
    );
  }, []);

  useEffect(() => {
    let current = true;
    const query = searchParams.toString();
    askCopyDate(pathname + (query ? `?${query}` : "")).then((date) => {
      if (current) setSavedAt(date);
    });
    return () => {
      current = false;
    };
  }, [pathname, searchParams]);

  const label = savedAtLabel(savedAt, ui.offline.when);
  if (!label) return null;
  return (
    <p
      role="status"
      className="bg-warn-bg px-4 py-2 text-center text-sm text-warn"
    >
      {ui.offline.page(label)}
    </p>
  );
}
