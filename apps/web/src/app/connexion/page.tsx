import type { Metadata } from "next";
import Link from "next/link";
import { AUTH_MAIN, AuthHeading } from "@/components/auth-heading";
import { safeNextPath } from "@/lib/safe-next";
import { AccountForm } from "../account-form";

export const metadata: Metadata = { title: "Connexion · CornerGood" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ suivant?: string | string[] }>;
}) {
  const next = safeNextPath((await searchParams).suivant);
  return (
    <main className={AUTH_MAIN}>
      <AuthHeading title="Connexion">
        Accédez à votre espace CornerGood.
      </AuthHeading>
      <AccountForm mode="login" next={next} />
      <p className="text-center">
        Pas encore de compte ?{" "}
        <Link
          href={`/inscription?suivant=${encodeURIComponent(next)}`}
          className="font-semibold text-accent underline"
        >
          Créer un compte
        </Link>
      </p>
    </main>
  );
}
