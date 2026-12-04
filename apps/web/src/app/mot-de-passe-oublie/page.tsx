import type { Metadata } from "next";
import Link from "next/link";
import { AUTH_MAIN, AuthHeading } from "@/components/auth-heading";
import { Icon } from "@/components/icon";
import { PasswordResetForm } from "./password-reset-form";

export const metadata: Metadata = {
  title: "Mot de passe oublié · CornerGood",
};

export default function ForgottenPasswordPage() {
  return (
    <main className={AUTH_MAIN}>
      <AuthHeading title="Mot de passe oublié">
        Recevez un code par SMS sur le numéro de votre compte, puis choisissez
        un nouveau mot de passe.
      </AuthHeading>
      <PasswordResetForm />
      <Link
        href="/connexion"
        className="mx-auto inline-flex min-h-11 items-center gap-1.5 font-medium text-accent underline"
      >
        <Icon name="arrowLeft" size={18} />
        Retour à la connexion
      </Link>
    </main>
  );
}
