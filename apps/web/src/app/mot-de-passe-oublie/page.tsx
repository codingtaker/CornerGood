import type { Metadata } from "next";
import Link from "next/link";
import { AUTH_MAIN, AuthHeading } from "@/components/auth-heading";
import { Icon } from "@/components/icon";
import { getT } from "@/lib/lang";
import { PasswordResetForm } from "./password-reset-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t(
      "Mot de passe oublié · CornerGood",
      "Forgotten password · CornerGood",
    ),
  };
}

export default async function ForgottenPasswordPage() {
  const t = await getT();
  return (
    <main className={AUTH_MAIN}>
      <AuthHeading title={t("Mot de passe oublié", "Forgotten password")}>
        {t(
          "Recevez un code par SMS sur le numéro de votre compte, puis choisissez un nouveau mot de passe.",
          "Get a code by SMS on your account's number, then choose a new password.",
        )}
      </AuthHeading>
      <PasswordResetForm />
      <Link
        href="/connexion"
        className="mx-auto inline-flex min-h-11 items-center gap-1.5 font-medium text-accent underline"
      >
        <Icon name="arrowLeft" size={18} />
        {t("Retour à la connexion", "Back to sign in")}
      </Link>
    </main>
  );
}
