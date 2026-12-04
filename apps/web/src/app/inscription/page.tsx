import type { Metadata } from "next";
import Link from "next/link";
import { AUTH_MAIN, AuthHeading } from "@/components/auth-heading";
import { safeNextPath } from "@/lib/safe-next";
import { AccountForm } from "../account-form";

export const metadata: Metadata = { title: "Créer un compte · CornerGood" };

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ suivant?: string | string[] }>;
}) {
  const next = safeNextPath((await searchParams).suivant);
  return (
    <main className={AUTH_MAIN}>
      <AuthHeading title="Créer un compte professionnel">
        Pour présenter votre activité sur CornerGood.
      </AuthHeading>
      <AccountForm mode="register" next={next} />
      <p className="text-center">
        Déjà un compte ?{" "}
        <Link
          href={`/connexion?suivant=${encodeURIComponent(next)}`}
          className="font-semibold text-accent underline"
        >
          Se connecter
        </Link>
      </p>
    </main>
  );
}
