import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ListingIcon } from "@/components/listing-icon";
import { Icon, type IconName } from "@/components/icon";
import { getUi } from "@/lib/lang";
import { proCounts, statusHint, type OwnListingSummary } from "@/lib/listings";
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

  const counts = proCounts(listings);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 py-4">
      {/* A welcome, the bell, and where the listings stand (ADR-113). */}
      <header className="flex flex-col gap-3 rounded-2xl bg-cream p-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-lg font-semibold text-accent"
          >
            {user.fullName.trim().charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-sm font-medium text-accent">
              {t("Espace pro", "Pro space")}
            </h1>
            <p className="truncate text-lg font-semibold text-brown">
              {t("Bonjour", "Hello")} {user.fullName}
            </p>
          </div>
          <NotificationBell />
        </div>
        {listings.length > 0 && (
          <dl className="grid grid-cols-3 gap-2">
            <Counter
              value={counts.total}
              label={
                counts.total === 1
                  ? t("fiche", "listing")
                  : t("fiches", "listings")
              }
            />
            <Counter
              value={counts.online}
              label={t("en ligne", "online")}
              tone="text-ok"
            />
            <Counter
              value={counts.checking}
              label={t("en vérification", "being checked")}
              tone="text-warn"
            />
          </dl>
        )}
      </header>

      {supprimee !== undefined && (
        <p role="status" className="notice-success">
          {t("Votre fiche est supprimée.", "Your listing is deleted.")}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">{t("Mes fiches", "My listings")}</h2>
        {listings.length === 0 && (
          <p className="text-sm text-muted">
            {t(
              "Vous n'avez pas encore de fiche. Le plus simple : placez-vous devant votre activité et créez-la sur place.",
              "You have no listing yet. The simplest way: stand in front of your activity and create it on the spot.",
            )}
          </p>
        )}
        {listings.length > 0 && (
          <ul className="flex flex-col gap-3">
            {listings.map((listing) => {
              const edit = `/pro/fiches/${listing.id}`;
              const hint = statusHint(listing.status, ui.lang);
              return (
                <li key={listing.id} className="card flex flex-col gap-3 p-3">
                  <Link href={edit} className="flex items-center gap-3">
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
                      size={52}
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate font-semibold text-brown">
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
                      name="chevronRight"
                      size={18}
                      className="shrink-0 text-muted"
                    />
                  </Link>
                  {hint && (
                    <p className="rounded-lg bg-cream px-3 py-2 text-sm text-brown">
                      {hint}
                    </p>
                  )}
                  {listing.status === "PUBLISHED" && (
                    <div className="grid grid-cols-3 gap-2">
                      <Shortcut
                        href={edit}
                        icon="pencil"
                        label={t("Modifier", "Edit")}
                      />
                      <Shortcut
                        href={`/fiches/${listing.slug}`}
                        icon="eye"
                        label={t("Voir", "View")}
                      />
                      <Shortcut
                        href={`${edit}/affiche`}
                        icon="qr"
                        label={t("Affiche", "Poster")}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {/* At the end of the list, not above it (ADR-113). */}
        <Link
          href="/pro/fiches/nouvelle"
          className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand/50 font-semibold text-accent"
        >
          <Icon name="plus" size={20} />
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
        <SignOutButton row />
      </nav>
    </main>
  );
}

/** One counter of the header: a number and what it counts. */
function Counter({
  value,
  label,
  tone = "text-brown",
}: {
  value: number;
  label: string;
  tone?: string;
}) {
  return (
    <div className="flex flex-col-reverse items-center rounded-xl bg-surface px-1 py-2 text-center">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`text-xl font-semibold ${tone}`}>{value}</dd>
    </div>
  );
}

/** A shortcut under an online listing: edit, view, poster (ADR-113). */
function Shortcut({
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
      className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-cream text-sm font-medium text-accent"
    >
      <Icon name={icon} size={16} />
      {label}
    </Link>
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
