import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";

export const metadata: Metadata = { title: "Compte supprimé · CornerGood" };

export default function DeletedAccountPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-ok-bg text-ok">
        <Icon name="checkCircle" size={32} />
      </span>
      <h1 className="text-2xl font-semibold text-brown">
        Votre compte est supprimé
      </h1>
      <p className="max-w-xs text-muted">
        Votre nom, votre numéro et votre e-mail ont été effacés, et vos fiches
        retirées du site.
      </p>
      <Link href="/" className="btn-primary mt-2">
        <Icon name="home" size={18} />
        Retour à l&apos;accueil
      </Link>
    </main>
  );
}
