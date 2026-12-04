import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { getT } from "@/lib/lang";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("Compte supprimé · CornerGood", "Account deleted · CornerGood"),
  };
}

export default async function DeletedAccountPage() {
  const t = await getT();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-ok-bg text-ok">
        <Icon name="checkCircle" size={32} />
      </span>
      <h1 className="text-2xl font-semibold text-brown">
        {t("Votre compte est supprimé", "Your account is deleted")}
      </h1>
      <p className="max-w-xs text-muted">
        {t(
          "Votre nom, votre numéro et votre e-mail ont été effacés, et vos fiches retirées du site.",
          "Your name, number and email have been erased, and your listings removed from the site.",
        )}
      </p>
      <Link href="/" className="btn-primary mt-2">
        <Icon name="home" size={18} />
        {t("Retour à l'accueil", "Back to the home page")}
      </Link>
    </main>
  );
}
