import Link from "next/link";
import { PharmacyPhoto } from "@/components/pharmacy-photo";
import { homePharmacies, pharmacyAnchor } from "@/lib/pharmacies";
import type { OnDutyRoster } from "@/lib/pharmacies";
import { translator, type Lang } from "@/lib/ui-text";
import { weekLabel } from "@/lib/weekly";

/**
 * The on-duty pharmacies, high on the home page: looked for in a hurry, often
 * at night. A few fronts to swipe, and the way to the whole list, with its
 * count so that nobody takes these few for all of them. Left out when there
 * is no list for today.
 */
export function PharmacyStrip({
  roster,
  lang,
}: {
  roster: OnDutyRoster | null;
  lang: Lang;
}) {
  if (!roster) return null;
  const t = translator(lang);
  const count = roster.pharmacies.length;
  return (
    <section
      aria-labelledby="pharmacies-de-garde"
      className="flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id="pharmacies-de-garde" className="text-base font-semibold">
            {t("Pharmacies de garde", "On-duty pharmacies")}
          </h2>
          <p className="text-sm text-muted">
            {weekLabel({ start: roster.from, end: roster.to }, lang)}
          </p>
        </div>
        <Link
          href="/pharmacies-de-garde"
          className="flex min-h-11 shrink-0 items-center text-sm font-medium text-accent"
        >
          {t(`Tout voir (${count})`, `See all (${count})`)}
        </Link>
      </div>
      <ul
        aria-labelledby="pharmacies-de-garde"
        className="-mx-4 flex snap-x snap-mandatory gap-3 no-scrollbar overflow-x-auto scroll-px-4 px-4 pb-2"
      >
        {homePharmacies(roster.pharmacies).map((pharmacy) => (
          <li
            key={pharmacyAnchor(pharmacy)}
            className="w-[42%] shrink-0 snap-start"
          >
            <Link
              href={`/pharmacies-de-garde#${pharmacyAnchor(pharmacy)}`}
              className="card flex h-full flex-col gap-2 p-2 focus-visible:ring-2 focus-visible:ring-accent"
            >
              <PharmacyPhoto
                url={pharmacy.photoUrl}
                className="aspect-[4/3] w-full"
              />
              <span className="flex min-w-0 flex-col gap-0.5 px-0.5 pb-0.5">
                <span className="line-clamp-2 text-sm font-semibold text-brown">
                  {pharmacy.name}
                </span>
                <span className="truncate text-xs text-muted">
                  {pharmacy.address || pharmacy.city}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
