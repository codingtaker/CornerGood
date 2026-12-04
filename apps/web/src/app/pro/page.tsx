import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ListingIcon } from "@/components/listing-icon";
import { Icon, type IconName } from "@/components/icon";
import type { OwnListingSummary } from "@/lib/listings";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { SignOutButton } from "../sign-out-button";
import { StatusBadge } from "./status-badge";

export const metadata: Metadata = { title: "Espace pro · CornerGood" };

export default async function ProPage({
  searchParams,
}: {
  searchParams: Promise<{ supprimee?: string }>;
}) {
  const { supprimee } = await searchParams;
  const user = await getCurrentUser();
  // A cookie that no longer opens a session (expired, signed out elsewhere).
  if (!user) redirect("/connexion?suivant=/pro");

  const response = await apiFetch("/pro/listings");
  const { listings } = response.ok
    ? ((await response.json()) as { listings: OwnListingSummary[] })
    : { listings: [] };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 py-4">
      <header className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream text-lg font-semibold text-accent"
        >
          {user.fullName.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold">Espace pro</h1>
          <p className="truncate text-sm text-muted">Bonjour {user.fullName}</p>
        </div>
        <SignOutButton />
      </header>

      {supprimee !== undefined && (
        <p role="status" className="notice-success">
          Votre fiche est supprimée.
        </p>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">Mes fiches</h2>
          {listings.length > 0 && (
            <span className="text-sm text-muted">{listings.length}</span>
          )}
        </div>
        {listings.length === 0 ? (
          <p className="text-sm text-muted">
            Vous n&apos;avez pas encore de fiche. Le plus simple : placez-vous
            devant votre activité et créez-la sur place.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {listings.map((listing) => (
              <li key={listing.id}>
                <Link
                  href={`/pro/fiches/${listing.id}`}
                  className="card flex items-center gap-3 p-3"
                >
                  <ListingIcon
                    avatar={listing.avatar}
                    category={listing.category}
                    photoUrl={
                      listing.coverPhotoId
                        ? `/api/v1/pro/listings/${listing.id}/media/${listing.coverPhotoId}`
                        : null
                    }
                    imageUrl={
                      listing.iconImage
                        ? `/api/v1/pro/listings/${listing.id}/media/${listing.iconImage.id}`
                        : null
                    }
                    size={44}
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate font-medium text-brown">
                      {listing.name}
                    </span>
                    <span className="flex min-w-0 items-center gap-2">
                      <StatusBadge status={listing.status} />
                      <span className="truncate text-sm text-muted">
                        {listing.category.name}
                      </span>
                    </span>
                  </span>
                  <Icon
                    name="arrowRight"
                    size={18}
                    className="shrink-0 text-muted"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link href="/pro/fiches/nouvelle" className="btn-primary">
          <Icon name="store" size={18} />
          Créer une fiche
        </Link>
      </section>

      <nav aria-label="Mon compte" className="card flex flex-col p-0">
        {ADMIN_ROLES.includes(user.role) && (
          <MenuRow
            href="/admin"
            icon="checkCircle"
            label="Aller à la modération"
          />
        )}
        <MenuRow
          href="/pro/compte"
          icon="user"
          label="Mon compte et mes données"
        />
      </nav>
    </main>
  );
}

function MenuRow({
  href,
  icon,
  label,
}: {
  href: string;
  icon: IconName;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-12 items-center gap-3 border-b border-line px-4 last:border-b-0"
    >
      <span className="text-accent">
        <Icon name={icon} size={20} />
      </span>
      <span className="flex-1 font-medium text-brown">{label}</span>
      <span className="text-muted">
        <Icon name="arrowRight" size={18} />
      </span>
    </Link>
  );
}
