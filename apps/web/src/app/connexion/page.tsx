import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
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
    // Fits a phone screen above the bottom bar, without scrolling (ADR-116).
    <main className="mx-auto flex max-w-md flex-col gap-5 px-4 pt-4 pb-6">
      {/* A welcome, as in the pro space and the account (ADR-116). */}
      <header className="relative flex flex-col items-center gap-1 rounded-2xl bg-cream px-4 pt-6 pb-5 text-center">
        <Link
          href="/"
          aria-label={t("Retour à l'accueil", "Back to the home page")}
          className="absolute top-3 left-3 flex h-10 w-10 items-center justify-center rounded-full bg-surface text-brown shadow-soft"
        >
          <Icon name="arrowLeft" size={20} />
        </Link>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/logo.webp"
          alt=""
          width={480}
          height={346}
          className="logo-plate mb-2 h-auto w-24"
        />
        <h1 className="text-2xl font-semibold text-brown">
          {t("Bon retour !", "Welcome back!")}
        </h1>
        <p className="max-w-xs text-brown">
          {t(
            "Gérez vos fiches et voyez qui vous contacte.",
            "Manage your listings and see who contacts you.",
          )}
        </p>
      </header>
      <AccountForm mode="login" next={next} />
      {/* A real button to sign up, not a small link (ADR-116). */}
      <div className="flex flex-col items-center gap-2">
        <p className="text-sm text-muted">
          {t("Nouveau sur CornerGood ?", "New to CornerGood?")}
        </p>
        <Link
          href={`/inscription?suivant=${encodeURIComponent(next)}`}
          className="flex min-h-12 w-full items-center justify-center rounded-2xl border border-accent px-4 font-semibold text-accent"
        >
          {t(
            "Inscrire mon activité, c'est gratuit",
            "List my activity, it's free",
          )}
        </Link>
      </div>
    </main>
  );
}
