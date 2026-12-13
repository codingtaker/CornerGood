import type { Metadata } from "next";
import Link from "next/link";
import { AUTH_MAIN, AuthHeading } from "@/components/auth-heading";
import { getT } from "@/lib/lang";
import { safeNextPath } from "@/lib/safe-next";
import { AccountForm } from "../account-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Connexion · CornerGood", "Sign in · CornerGood") };
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ suivant?: string | string[] }>;
}) {
  const next = safeNextPath((await searchParams).suivant);
  const t = await getT();
  return (
    <main className={AUTH_MAIN}>
      <AuthHeading title={t("Connexion", "Sign in")}>
        {t("Accédez à votre espace CornerGood.", "Open your CornerGood space.")}
      </AuthHeading>
      <AccountForm mode="login" next={next} />
      <p className="text-center">
        {t("Pas encore de compte ?", "No account yet?")}{" "}
        <Link
          href={`/inscription?suivant=${encodeURIComponent(next)}`}
          className="font-semibold text-accent underline"
        >
          {t("Créer un compte", "Create an account")}
        </Link>
      </p>
      <p className="text-center text-sm">
        <Link href="/equipe/connexion" className="text-muted underline">
          {t("Connexion de l'équipe CornerGood", "CornerGood team sign-in")}
        </Link>
      </p>
    </main>
  );
}
