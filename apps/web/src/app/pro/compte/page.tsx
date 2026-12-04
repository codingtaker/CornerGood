import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { getCurrentUser } from "@/lib/session";
import { DeleteAccountForm } from "./delete-account-form";

export const metadata: Metadata = { title: "Mon compte · CornerGood" };

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/pro/compte");

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-4 pb-6">
      <PageHeader
        title=""
        backHref="/pro"
        backLabel="Retour à mon espace pro"
      />

      <h1 className="text-xl font-semibold text-brown">
        Mon compte et mes données
      </h1>

      <Link
        href="/confidentialite"
        className="card flex items-center gap-3 hover:border-accent"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cream text-accent">
          <Icon name="eye" size={20} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium text-brown">
            Politique de confidentialité
          </span>
          <span className="text-sm text-muted">
            Ce que CornerGood garde sur vous, et combien de temps.
          </span>
        </span>
        <Icon name="arrowRight" size={18} className="shrink-0 text-accent" />
      </Link>

      {/* Set apart and outlined in red: nothing here can be undone. */}
      <section
        aria-labelledby="delete-title"
        className="flex flex-col gap-3 rounded-2xl border border-danger/40 bg-danger-bg/40 p-4"
      >
        <h2
          id="delete-title"
          className="flex items-center gap-2 text-lg font-semibold text-danger"
        >
          <Icon name="trash" size={20} />
          Supprimer mon compte
        </h2>
        <p>La suppression est définitive. CornerGood efface :</p>
        <ul className="list-disc pl-5">
          <li>votre nom, votre numéro de téléphone et votre e-mail ;</li>
          <li>votre mot de passe et toutes vos connexions ouvertes.</li>
        </ul>
        <p className="text-sm text-muted">
          Vos fiches sont retirées du site. Les décisions de modération qui les
          concernent sont conservées, sans votre nom, comme trace du contrôle
          exercé. Votre numéro pourra ensuite servir à créer un nouveau compte.
        </p>
        <DeleteAccountForm />
      </section>
    </main>
  );
}
