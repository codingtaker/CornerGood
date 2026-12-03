import { STATUS_LABELS } from "@/lib/listings";

const TONES: Record<string, string> = {
  PUBLISHED: "bg-ok-bg text-ok",
  PENDING: "bg-warn-bg text-warn",
  REJECTED: "bg-danger-bg text-danger",
  SUSPENDED: "bg-danger-bg text-danger",
};

/** Where a listing stands, as a small coloured label. */
export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
        TONES[status] ?? "bg-cream text-brown"
      }`}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}
