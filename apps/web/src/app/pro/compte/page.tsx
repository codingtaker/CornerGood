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

/** The title of a group of rows. */
const GROUP_TITLE =
  "px-1 text-xs font-semibold tracking-wide text-muted uppercase";
/** A row of the settings: icon, words, and what it opens. */
const ROW =
  "flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden";
const ROW_ICON =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cream text-accent";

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

      {/* Whose account this is, as in the pro space (ADR-115). */}
      <header className="flex items-center gap-3 rounded-2xl bg-cream p-4">
        <span
          aria-hidden="true"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface text-xl font-semibold text-accent"
        >
          {user.fullName.trim().charAt(0).toUpperCase()}
        </span>
        <div className="flex min-w-0 flex-col items-start gap-1">
          <h1 className="text-sm font-medium text-accent">
            {t("Mon compte et mes données", "My account and my data")}
          </h1>
          <p className="truncate text-lg leading-tight font-semibold text-brown">
            {user.fullName}
          </p>
          <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-accent">
            {team
              ? t("Équipe CornerGood", "CornerGood team")
              : t("Compte professionnel", "Professional account")}
          </span>
        </div>
      </header>

      {/* Rows in groups, as in a phone's settings (ADR-115). */}
      <section aria-labelledby="infos-title" className="flex flex-col gap-2">
        <h2 id="infos-title" className={GROUP_TITLE}>
          {t("Mes informations", "My information")}
        </h2>
        <div className="card overflow-hidden p-0">
          <EmailForm initial={email} team={team} />
        </div>
      </section>

      {team && (
        <section
          aria-labelledby="security-title"
          className="flex flex-col gap-2"
        >
          <h2 id="security-title" className={GROUP_TITLE}>
            {t("Sécurité", "Security")}
          </h2>
          <details
            id="phrase"
            open={phraseSetAt === null}
            className="card group overflow-hidden p-0"
          >
            <summary className={ROW}>
              <span className={ROW_ICON}>
                <Icon name="check" size={18} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium text-brown">
                  {t("Phrase secrète", "Secret phrase")}
                </span>
                <span className="text-sm text-muted">
                  {phraseSetAt
                    ? t("Définie", "Set")
                    : t("Pas encore définie", "Not set yet")}
                </span>
              </span>
              <Icon
                name="chevronDown"
                size={18}
                className="shrink-0 text-muted transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="border-t border-line px-4 pt-3 pb-4">
              <PhraseForm setAt={phraseSetAt} />
            </div>
          </details>
        </section>
      )}

      <section aria-labelledby="privacy-title" className="flex flex-col gap-2">
        <h2 id="privacy-title" className={GROUP_TITLE}>
          {t("Confidentialité", "Privacy")}
        </h2>
        <Link href="/confidentialite" className={`card p-0 ${ROW}`}>
          <span className={ROW_ICON}>
            <Icon name="eye" size={18} />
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
          <Icon name="chevronRight" size={18} className="shrink-0 text-muted" />
        </Link>
      </section>

      {/*
        Folded at the bottom, outlined in red: nothing here can be undone, and
        the password and the box to tick still guard it (ADR-115).
      */}
      <details className="group overflow-hidden rounded-2xl border border-danger/40 bg-surface">
        <summary className={ROW}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-danger-bg text-danger">
            <Icon name="trash" size={18} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-semibold text-danger">
              {t("Supprimer mon compte", "Delete my account")}
            </span>
            <span className="text-sm text-muted">
              {t(
                "Définitif : touchez pour voir ce qui est effacé.",
                "Final: tap to see what is erased.",
              )}
            </span>
          </span>
          <Icon
            name="chevronDown"
            size={18}
            className="shrink-0 text-danger transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="flex flex-col gap-3 border-t border-danger/40 bg-danger-bg/40 p-4">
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
        </div>
      </details>
    </main>
  );
}
