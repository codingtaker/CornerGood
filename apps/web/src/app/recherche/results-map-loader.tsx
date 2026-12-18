"use client";

import dynamic from "next/dynamic";

/** The map is the heaviest part of the page: loaded only in the browser. */
export const ResultsMapLoader = dynamic(
  () => import("./results-map").then((m) => m.ResultsMap),
  {
    ssr: false,
    loading: () => (
      <div className="-mx-4 min-h-72 flex-1 animate-pulse bg-foreground/5" />
    ),
  },
);
