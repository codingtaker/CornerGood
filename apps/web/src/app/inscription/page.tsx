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
      {/* A real button, as « Inscrire mon activité » on the sign-in page (ADR-117). */}
      <div className="flex flex-col items-center gap-2">
        <p className="text-sm text-muted">
          {t("Déjà un compte ?", "Already have an account?")}
        </p>
        <Link
          href={`/connexion?suivant=${encodeURIComponent(next)}`}
          className="flex min-h-12 w-full items-center justify-center rounded-2xl border border-accent px-4 font-semibold text-accent"
        >
          {t("Se connecter", "Sign in")}
        </Link>
      </div>
    </main>
  );
}
