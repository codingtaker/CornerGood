"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import {
  hasUnread,
  readSeen,
  SEEN_KEY,
  type Announcement,
} from "@/lib/announcements";

/**
 * The bell at the top of the home page and of the professional space
 * (ADR-108): a red dot while a message of the team has not been opened.
 * Read once at display; nothing shows when the network is down.
 */
export function NotificationBell() {
  const t = useT();
  const [unread, setUnread] = useState(false);

  useEffect(() => {
    let list: Announcement[] = [];
    let alive = true;
    const update = () => setUnread(hasUnread(list, readSeen()));
    fetch("/api/v1/announcements")
      .then((response) => (response.ok ? response.json() : { data: [] }))
      .then((body: { data: Announcement[] }) => {
        if (!alive) return;
        list = body.data;
        update();
      })
      .catch(() => {});
    window.addEventListener(SEEN_KEY, update);
    window.addEventListener("storage", update);
    return () => {
      alive = false;
      window.removeEventListener(SEEN_KEY, update);
      window.removeEventListener("storage", update);
    };
  }, []);

  return (
    <Link
      href="/notifications"
      className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-brown shadow-soft"
    >
      <Icon name="bell" size={20} />
      <span className="sr-only">
        {t("Notifications", "Notifications")}
        {unread && ` ${t("(nouvelles)", "(new)")}`}
      </span>
      {unread && (
        <span
          data-testid="non-lu"
          aria-hidden="true"
          className="absolute top-1.5 right-2 h-2.5 w-2.5 rounded-full bg-danger ring-2 ring-surface"
        />
      )}
    </Link>
  );
}
