import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AUTH_MAIN, AuthHeading } from "@/components/auth-heading";
import { PhraseForm } from "@/components/phrase-form";
import { getT } from "@/lib/lang";
import { ADMIN_ROLES, getCurrentUser } from "@/lib/session";
import { SignOutButton } from "../sign-out-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("Phrase secrète · CornerGood", "Secret phrase · CornerGood"),
  };
}

/**
 * A team member without a secret phrase chooses it before the back-office
 * opens (ADR-100). The API refuses the back-office to them until then.
 */
export default async function SecretPhrasePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/admin");
  if (!ADMIN_ROLES.includes(user.role) || !user.phrasePending) {
    redirect("/admin");
  }
  const t = await getT();
  return (
    <main className={AUTH_MAIN}>
      <AuthHeading
        title={t(
          "Choisissez votre phrase secrète",
          "Choose your secret phrase",
        )}
      >
        {t(
          "Une étape avant d'ouvrir le back-office, pour reconnaître à coup sûr les messages de CornerGood.",
          "One step before the back-office opens, to recognise CornerGood's messages for sure.",
        )}
      </AuthHeading>
      {/* In a white card, as the sign-in form (ADR-119). */}
      <div className="card">
        <PhraseForm setAt={null} first />
      </div>
      <div className="flex justify-center">
        <SignOutButton />
      </div>
    </main>
  );
}
