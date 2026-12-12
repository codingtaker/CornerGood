import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { getT } from "@/lib/lang";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { DeleteAccountForm } from "./delete-account-form";
import { EmailForm } from "./email-form";
import { PhraseForm } from "@/components/phrase-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Mon compte · CornerGood", "My account · CornerGood") };
}

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/pro/compte");
  const t = await getT();
  const team = ADMIN_ROLES.includes(user.role);
  const answer = await apiFetch("/auth/me/email");
  const email = answer.ok
    ? ((await answer.json()) as { email: string | null }).email
    : null;
  const phrase = team ? await apiFetch("/auth/me/security-phrase") : null;
  const phraseSetAt = phrase?.ok
    ? ((await phrase.json()) as { setAt: string | null }).setAt
    : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-4 pb-6">
      <PageHeader
        title=""
        backHref={team ? "/admin" : "/pro"}
        backLabel={
          team
            ? t("Retour au back-office", "Back to the back-office")
            : t("Retour à mon espace pro", "Back to my pro space")
        }
      />

      <h1 className="text-xl font-semibold text-brown">
        {t("Mon compte et mes données", "My account and my data")}
      </h1>

      <section
        aria-label={t("Adresse e-mail", "Email address")}
        className="card"
      >
        <EmailForm initial={email} team={team} />
      </section>

      {team && (
        <section
          id="phrase"
          aria-labelledby="phrase-title"
          className="card flex flex-col gap-3"
        >
          <h2 id="phrase-title" className="text-lg font-semibold text-brown">
            {t("Phrase secrète", "Secret phrase")}
          </h2>
          <PhraseForm setAt={phraseSetAt} />
        </section>
      )}

      <Link
        href="/confidentialite"
        className="card flex items-center gap-3 hover:border-accent"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cream text-accent">
          <Icon name="eye" size={20} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium text-brown">
            {t("Politique de confidentialité", "Privacy policy")}
          </span>
          <span className="text-sm text-muted">
            {t(
              "Ce que CornerGood garde sur vous, et combien de temps.",
              "What CornerGood keeps about you, and for how long.",
            )}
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
          {t("Supprimer mon compte", "Delete my account")}
        </h2>
        <p>
          {t(
            "La suppression est définitive. CornerGood efface :",
            "Deletion is final. CornerGood erases:",
          )}
        </p>
        <ul className="list-disc pl-5">
          <li>
            {t(
              "votre nom, votre numéro de téléphone et votre e-mail ;",
              "your name, your phone number and your email;",
            )}
          </li>
          <li>
            {t(
              "votre mot de passe et toutes vos connexions ouvertes.",
              "your password and all your open sessions.",
            )}
          </li>
        </ul>
        <p className="text-sm text-muted">
          {t(
            "Vos fiches sont retirées du site. Les décisions de modération qui les concernent sont conservées, sans votre nom, comme trace du contrôle exercé. Votre numéro pourra ensuite servir à créer un nouveau compte.",
            "Your listings are removed from the site. The moderation decisions about them are kept, without your name, as a record of the checks made. Your number can then be used to create a new account.",
          )}
        </p>
        <DeleteAccountForm />
      </section>
    </main>
  );
}
