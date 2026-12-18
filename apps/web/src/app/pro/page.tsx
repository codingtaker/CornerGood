import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ListingIcon } from "@/components/listing-icon";
import { Icon, type IconName } from "@/components/icon";
import { getUi } from "@/lib/lang";
import type { OwnListingSummary } from "@/lib/listings";
import { categoryName, translator } from "@/lib/ui-text";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { SignOutButton } from "../sign-out-button";
import { StatusBadge } from "./status-badge";
import { NotificationBell } from "@/components/notification-bell";

export async function generateMetadata(): Promise<Metadata> {
  const ui = await getUi();
  return {
    title: translator(ui.lang)(
      "Espace pro · CornerGood",
      "Pro space · CornerGood",
    ),
  };
}

export default async function ProPage({
  searchParams,
}: {
  searchParams: Promise<{ supprimee?: string }>;
}) {
  const { supprimee } = await searchParams;
  const user = await getCurrentUser();
  // A cookie that no longer opens a session (expired, signed out elsewhere).
  if (!user) redirect("/connexion?suivant=/pro");
  const ui = await getUi();
  const t = translator(ui.lang);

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
          <h1 className="text-lg font-semibold">
            {t("Espace pro", "Pro space")}
          </h1>
          <p className="truncate text-sm text-muted">
            {t("Bonjour", "Hello")} {user.fullName}
          </p>
        </div>
        <NotificationBell />
        <SignOutButton />
      </header>

      {supprimee !== undefined && (
        <p role="status" className="notice-success">
          {t("Votre fiche est supprimée.", "Your listing is deleted.")}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold">{t("Mes fiches", "My listings")}</h2>
          {listings.length > 0 && (
            <span className="text-sm text-muted">{listings.length}</span>
          )}
        </div>
        {listings.length === 0 ? (
          <p className="text-sm text-muted">
            {t(
              "Vous n'avez pas encore de fiche. Le plus simple : placez-vous devant votre activité et créez-la sur place.",
              "You have no listing yet. The simplest way: stand in front of your activity and create it on the spot.",
            )}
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
                      <StatusBadge status={listing.status} lang={ui.lang} />
                      {listing.assisted && (
                        <span className="shrink-0 rounded-full bg-foreground/5 px-2 py-0.5 text-xs font-medium">
                          {t("Sans compte", "No account")}
                        </span>
                      )}
                      <span className="truncate text-sm text-muted">
                        {categoryName(ui, listing.category)}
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
          {t("Créer une fiche", "Create a listing")}
        </Link>
      </section>

      <nav
        aria-label={t("Mon compte", "My account")}
        className="card flex flex-col p-0"
      >
        {ADMIN_ROLES.includes(user.role) && (
          <MenuRow
            href="/admin"
            icon="checkCircle"
            label={t("Aller à la modération", "Go to moderation")}
          />
        )}
        <MenuRow
          href="/pro/compte"
          icon="user"
          label={t("Mon compte et mes données", "My account and my data")}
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
