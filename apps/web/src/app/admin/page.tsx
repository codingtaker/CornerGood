import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { SignOutButton } from "../sign-out-button";
import { AccessDenied } from "./access-denied";
import { ResetCodeForm } from "./reset-code-form";

export const metadata: Metadata = { title: "Modération · CornerGood" };

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/admin");

  // The API refuses these figures to a professional (403); the page says so
  // instead of showing an empty space.
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;

  const response = await apiFetch("/admin/overview");
  const overview = response.ok
    ? ((await response.json()) as {
        professionals: number;
        pendingListings: number;
      })
    : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 py-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Modération</h1>
        <SignOutButton />
      </header>
      {overview ? (
        <dl className="grid grid-cols-2 gap-4">
          <div className="card">
            <dt className="text-sm text-muted">Professionnels inscrits</dt>
            <dd className="text-xl font-semibold">{overview.professionals}</dd>
          </div>
          <div className="card">
            <dt className="text-sm text-muted">Fiches à modérer</dt>
            <dd className="text-xl font-semibold">
              {overview.pendingListings}
            </dd>
          </div>
        </dl>
      ) : (
        <p role="alert">Les chiffres sont indisponibles pour le moment.</p>
      )}
      <Link href="/admin/moderation" className="btn-primary">
        Examiner les fiches en attente
      </Link>
      <Link href="/admin/signalements?statut=OPEN" className="btn-secondary">
        Signalements à traiter
      </Link>
      {/* The API refuses the code to a moderator too (403). */}
      {user.role === "ADMIN" && <ResetCodeForm />}
    </main>
  );
}
