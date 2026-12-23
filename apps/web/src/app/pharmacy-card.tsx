import Link from "next/link";
import { Icon } from "@/components/icon";
import type { OnDutyRoster } from "@/lib/pharmacies";
import { translator, type Lang } from "@/lib/ui-text";
import { weekLabel } from "@/lib/weekly";

/**
 * The way to the on-duty pharmacies, high on the home page: looked for in a
 * hurry, often at night. Left out when there is no list for today.
 */
export function PharmacyCard({
  roster,
  lang,
}: {
  roster: OnDutyRoster | null;
  lang: Lang;
}) {
  if (!roster) return null;
  const t = translator(lang);
  return (
    <Link
      href="/pharmacies-de-garde"
      className="card flex items-center gap-3 p-4 focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ok-bg text-ok">
        <Icon name="pharmacy" size={24} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold text-brown">
          {t("Pharmacies de garde", "On-duty pharmacies")}
        </span>
        <span className="text-sm text-muted">
          {roster.pharmacies.length}
          {" · "}
          {weekLabel({ start: roster.from, end: roster.to }, lang)}
        </span>
      </span>
      <Icon name="chevronRight" size={20} className="shrink-0 text-accent" />
    </Link>
  );
}
