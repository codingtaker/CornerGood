import { STATUS_LABELS, STATUS_LABELS_EN } from "@/lib/listings";
import type { Lang } from "@/lib/ui-text";

const TONES: Record<string, string> = {
  PUBLISHED: "bg-ok-bg text-ok",
  PENDING: "bg-warn-bg text-warn",
  REJECTED: "bg-danger-bg text-danger",
  SUSPENDED: "bg-danger-bg text-danger",
};

/** Where a listing stands, as a small coloured label. */
export function StatusBadge({
  status,
  lang = "fr",
}: {
  status: string;
  lang?: Lang;
}) {
  const labels = lang === "en" ? STATUS_LABELS_EN : STATUS_LABELS;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
        TONES[status] ?? "bg-cream text-brown"
      }`}
    >
      {labels[status] ?? status}
    </span>
  );
}
