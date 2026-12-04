import Link from "next/link";
import { getT } from "@/lib/lang";

/** Shown to a professional who opens /admin: the API would answer 403. */
export async function AccessDenied() {
  const t = await getT();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4">
      <h1 className="text-xl font-semibold">
        {t("Accès refusé", "Access denied")}
      </h1>
      <p>
        {t(
          "Cet espace est réservé à l'équipe de modération de CornerGood.",
          "This space is for the CornerGood moderation team only.",
        )}
      </p>
      <Link href="/pro" className="font-semibold text-accent underline">
        {t("Retour à mon espace pro", "Back to my pro space")}
      </Link>
    </main>
  );
}
