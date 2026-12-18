import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AUTH_MAIN } from "@/components/auth-heading";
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
      {/* A welcome, as on the sign-in page (ADR-120). */}
      <header className="flex flex-col items-center gap-1 rounded-2xl bg-cream px-4 pt-6 pb-5 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/logo.webp"
          alt=""
          width={480}
          height={346}
          className="logo-plate mb-2 h-auto w-24"
        />
        <h1 className="text-2xl font-semibold text-brown">
          {t("Bienvenue sur CornerGood", "Welcome to CornerGood")}
        </h1>
        <p className="max-w-xs text-brown">
          {t(
            "Une dernière étape avant votre espace pro.",
            "One last step before your professional space.",
          )}
        </p>
      </header>
      <TermsForm />
      <div className="flex justify-center">
        <SignOutButton />
      </div>
    </main>
  );
}
