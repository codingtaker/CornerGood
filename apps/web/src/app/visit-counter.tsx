"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { sendUsage, VISIT_WEEK_KEY, visitToSend } from "@/lib/usage";

/**
 * One anonymous visit a week per phone (ADR-104): only the public pages, not
 * the back-office nor the professional space.
 */
export function VisitCounter() {
  const pathname = usePathname();
  useEffect(() => {
    if (/^\/(admin|pro)(\/|$)/.test(pathname)) return;
    try {
      const visit = visitToSend(
        window.localStorage.getItem(VISIT_WEEK_KEY),
        new Date(),
        window.location.search,
        document.referrer,
      );
      if (visit) {
        window.localStorage.setItem(VISIT_WEEK_KEY, visit.week);
        sendUsage(visit.event);
      }
    } catch {
      // No storage (private browsing): nothing is counted.
    }
    // Read once: ?src= leaves the address bar, so that the page shared on
    // from here is not counted again as coming from the poster (ADR-105).
    const url = new URL(window.location.href);
    if (url.searchParams.has("src")) {
      url.searchParams.delete("src");
      window.history.replaceState(window.history.state, "", url);
    }
  }, [pathname]);
  return null;
}
