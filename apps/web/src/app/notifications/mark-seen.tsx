"use client";

import { useEffect } from "react";
import { markSeen, type Announcement } from "@/lib/announcements";

/** Opening the page reads the messages: the bell loses its dot. */
export function MarkSeen({ announcements }: { announcements: Announcement[] }) {
  useEffect(() => markSeen(announcements), [announcements]);
  return null;
}
