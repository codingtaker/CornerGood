import type { Metadata } from "next";
import Link from "next/link";
import { AUTH_MAIN, AuthHeading } from "@/components/auth-heading";
import { getT } from "@/lib/lang";
import { safeNextPath } from "@/lib/safe-next";
import { TeamSignInForm } from "./team-sign-in-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("Connexion de l'équipe · CornerGood", "Team sign-in · CornerGood"),
    // Linked from nowhere, kept out of search engines (ADR-101). Not listed
    // in robots.txt either: that file is public and would give the address.
    robots: { index: false, follow: false },
  };
}

/**
 * The administrator and the moderators sign in here (ADR-101): e-mail,
 * phone and password, then a code by e-mail or SMS.
 */
export default async function TeamSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ suivant?: string | string[] }>;
}) {
  const raw = safeNextPath((await searchParams).suivant);
  // The team opens the back-office unless a page of it was asked for.
  const next =
    raw.startsWith("/admin") || raw === "/pro/compte" ? raw : "/admin";
  const t = await getT();
  return (
    <main className={AUTH_MAIN}>
      <AuthHeading title={t("Connexion de l'équipe", "Team sign-in")}>
        {t(
          "Réservée à l'administrateur et aux modérateurs. Un code vous sera envoyé.",
          "For the administrator and the moderators. A code will be sent to you.",
        )}
      </AuthHeading>
      <TeamSignInForm next={next} />
      <p className="text-center">
        <Link href="/connexion" className="font-semibold text-accent underline">
          {t("Vous êtes un professionnel ?", "Are you a professional?")}
        </Link>
      </p>
    </main>
  );
}
