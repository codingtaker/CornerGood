import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getT } from "@/lib/lang";
import type { Category, Commune } from "@/lib/listings";
import { apiFetch, getCurrentUser } from "@/lib/session";
import { ListingForm } from "./listing-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("Nouvelle fiche · CornerGood", "New listing · CornerGood"),
  };
}

export default async function NewListingPage({
  searchParams,
}: {
  searchParams: Promise<{ pour?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/pro/fiches/nouvelle");
  // The administrator may create it for an actor without an account (ADR-012).
  const canAssist = user.role === "ADMIN";
  const forActor = (await searchParams).pour === "acteur";
  const t = await getT();

  const [communesResponse, categoriesResponse] = await Promise.all([
    apiFetch("/communes"),
    apiFetch("/categories"),
  ]);
  const { communes } = communesResponse.ok
    ? ((await communesResponse.json()) as { communes: Commune[] })
    : { communes: [] };
  const { categories } = categoriesResponse.ok
    ? ((await categoriesResponse.json()) as { categories: Category[] })
    : { categories: [] };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 py-4">
      <PageHeader
        title={t("Nouvelle fiche", "New listing")}
        backHref="/pro"
        backLabel={t("Retour à mon espace pro", "Back to my pro space")}
      />
      {communes.length === 0 ? (
        <p role="alert">
          {t(
            "Les communes sont indisponibles pour le moment. Réessayez plus tard.",
            "The communes are unavailable for now. Try again later.",
          )}
        </p>
      ) : (
        <ListingForm
          communes={communes}
          categories={categories}
          canAssist={canAssist}
          forActor={forActor}
        />
      )}
    </main>
  );
}
