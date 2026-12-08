import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AUTH_MAIN, AuthHeading } from "@/components/auth-heading";
import { getT } from "@/lib/lang";
import { getCurrentUser } from "@/lib/session";
import { SignOutButton } from "../sign-out-button";
import { TermsForm } from "./terms-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t(
      "Conditions d'utilisation · CornerGood",
      "Terms of use · CornerGood",
    ),
  };
}

/**
 * Consent at the first sign-in (ADR-089), for an account the team created
 * from the field survey, or after a new version of the conditions.
 */
export default async function AcceptTermsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/pro");
  if (!user.termsPending) redirect("/pro");
  const t = await getT();
  return (
    <main className={AUTH_MAIN}>
      <AuthHeading
        title={t("Bienvenue sur CornerGood", "Welcome to CornerGood")}
      >
        {t(
          "Avant d'ouvrir votre espace professionnel, lisez et acceptez nos conditions.",
          "Before opening your professional space, read and accept our terms.",
        )}
      </AuthHeading>
      <TermsForm />
      <div className="flex justify-center">
        <SignOutButton />
      </div>
    </main>
  );
}
