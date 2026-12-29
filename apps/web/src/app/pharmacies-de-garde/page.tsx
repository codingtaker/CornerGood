import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { getUi } from "@/lib/lang";
import { KONDJIGBALE_SITE } from "@/lib/pharmacies";
import { loadOnDuty } from "@/lib/pharmacies-server";
import { siteUrl } from "@/lib/seo";
import { translator } from "@/lib/ui-text";
import { weekLabel } from "@/lib/weekly";
import { PharmacyList } from "./pharmacy-list";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  const title = t(
    "Pharmacies de garde à Lomé · CornerGood",
    "On-duty pharmacies in Lomé · CornerGood",
  );
  const description = t(
    "Les pharmacies de garde de la semaine dans le Grand Lomé : adresse, téléphone et itinéraire.",
    "This week's on-duty pharmacies in Grand Lomé: address, phone and directions.",
  );
  return {
    title,
    description,
    alternates: { canonical: `${siteUrl()}/pharmacies-de-garde` },
    openGraph: { title, description, type: "website" },
  };
}

/** The pharmacies on duty this week, from Kondjigbale, named as the source. */
export default async function OnDutyPharmaciesPage() {
  await connection();
  const ui = await getUi();
  const t = translator(ui.lang);
  const roster = await loadOnDuty();

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-4 pb-6">
      <PageHeader
        title={t("Pharmacies de garde", "On-duty pharmacies")}
        backHref="/"
      />
      <div>
        <h1 className="text-2xl leading-tight font-semibold text-brown">
          {t("Pharmacies de garde à Lomé", "On-duty pharmacies in Lomé")}
        </h1>
        {roster && (
          <p className="text-sm font-medium text-accent">
            {weekLabel({ start: roster.from, end: roster.to }, ui.lang)}
          </p>
        )}
      </div>
      {roster ? (
        <PharmacyList roster={roster} />
      ) : (
        <p className="notice-error" role="alert">
          {t(
            "La liste des pharmacies de garde est indisponible pour le moment. Réessayez dans quelques minutes.",
            "The list of on-duty pharmacies is unavailable for now. Try again in a few minutes.",
          )}
        </p>
      )}
      <p className="text-center text-sm text-muted">
        {t("Source : ", "Source: ")}
        <a
          href={KONDJIGBALE_SITE}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-accent underline"
        >
          Kondjigbale
        </a>
      </p>
    </main>
  );
}
