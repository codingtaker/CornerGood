import type { Metadata } from "next";
import Link from "next/link";
import { InstallGuide } from "@/components/install-app";
import { PageHeader } from "@/components/page-header";
import { getT } from "@/lib/lang";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t(
      "Installer l'application · CornerGood",
      "Install the app · CornerGood",
    ),
  };
}

/** Where the poster's QR code leads (ADR-091): install, or just go in. */
export default async function InstallPage() {
  const t = await getT();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-4 pb-6">
      <PageHeader title={t("Installer", "Install")} />
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold text-brown">
          {t("CornerGood sur votre téléphone", "CornerGood on your phone")}
        </h1>
        <p>
          {t(
            "Les activités et services du Grand Lomé, à portée de main. Gratuit, sans compte, et sans passer par un magasin d'applications.",
            "The activities and services of Greater Lomé, at hand. Free, no account, and no app store needed.",
          )}
        </p>
      </div>
      <InstallGuide />
      <Link href="/" className="btn-secondary">
        {t("Continuer sans installer", "Continue without installing")}
      </Link>
    </main>
  );
}
