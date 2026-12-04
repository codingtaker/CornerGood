import type { Metadata } from "next";
import Link from "next/link";
import { AUTH_MAIN, AuthHeading } from "@/components/auth-heading";
import { getT } from "@/lib/lang";
import { safeNextPath } from "@/lib/safe-next";
import { AccountForm } from "../account-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("Créer un compte · CornerGood", "Create an account · CornerGood"),
  };
}

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ suivant?: string | string[] }>;
}) {
  const next = safeNextPath((await searchParams).suivant);
  const t = await getT();
  return (
    <main className={AUTH_MAIN}>
      <AuthHeading
        title={t(
          "Créer un compte professionnel",
          "Create a professional account",
        )}
      >
        {t(
          "Pour présenter votre activité sur CornerGood.",
          "To present your activity on CornerGood.",
        )}
      </AuthHeading>
      <AccountForm mode="register" next={next} />
      <p className="text-center">
        {t("Déjà un compte ?", "Already have an account?")}{" "}
        <Link
          href={`/connexion?suivant=${encodeURIComponent(next)}`}
          className="font-semibold text-accent underline"
        >
          {t("Se connecter", "Sign in")}
        </Link>
      </p>
    </main>
  );
}
