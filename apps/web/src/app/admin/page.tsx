import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon, type IconName } from "@/components/icon";
import type { ReportSummary } from "@/lib/reports";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { AccessDenied } from "./access-denied";
import { AdminPage as Frame, PageHeading, Unavailable } from "./admin-ui";
import { ResetCodeForm } from "./reset-code-form";

export const metadata: Metadata = { title: "Modération · CornerGood" };

/** One figure; a link when there is something to do behind it. */
function Stat({
  icon,
  label,
  value,
  href,
  urgent,
}: {
  icon: IconName;
  label: string;
  value: number | null;
  href?: string;
  urgent?: boolean;
}) {
  const body = (
    <>
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
          urgent ? "bg-warn-bg text-warn" : "bg-cream text-accent"
        }`}
      >
        <Icon name={icon} size={22} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm text-muted">{label}</span>
        <span className="text-3xl font-semibold text-brown tabular-nums">
          {value ?? "—"}
        </span>
      </span>
      {href && (
        <Icon name="arrowRight" size={18} className="shrink-0 text-accent" />
      )}
    </>
  );
  const style = "card flex items-center gap-4 md:p-5";
  return href ? (
    <Link
      href={href}
      className={`${style} hover:border-accent focus-visible:ring-2 focus-visible:ring-accent`}
    >
      {body}
    </Link>
  ) : (
    <div className={style}>{body}</div>
  );
}

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/admin");

  // The API refuses these figures to a professional (403); the page says so
  // instead of showing an empty space.
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;

  const [overviewResponse, reportsResponse] = await Promise.all([
    apiFetch("/admin/overview"),
    apiFetch("/admin/reports?status=OPEN"),
  ]);
  const overview = overviewResponse.ok
    ? ((await overviewResponse.json()) as {
        professionals: number;
        pendingListings: number;
      })
    : null;
  const openReports = reportsResponse.ok
    ? ((await reportsResponse.json()) as { reports: ReportSummary[] }).reports
        .length
    : null;
  const firstName = user.fullName.split(" ")[0];

  return (
    <Frame>
      <PageHeading
        title={`Bonjour ${firstName}`}
        subtitle="Ce qui attend l'équipe aujourd'hui."
      />

      {!overview && (
        <Unavailable>
          Les chiffres sont indisponibles pour le moment.
        </Unavailable>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          icon="store"
          label="Fiches à examiner"
          value={overview?.pendingListings ?? null}
          href="/admin/moderation"
          urgent={(overview?.pendingListings ?? 0) > 0}
        />
        <Stat
          icon="flag"
          label="Signalements à traiter"
          value={openReports}
          href="/admin/signalements?statut=OPEN"
          urgent={(openReports ?? 0) > 0}
        />
        <Stat
          icon="user"
          label="Professionnels inscrits"
          value={overview?.professionals ?? null}
        />
      </div>

      {/* The API refuses the code to a moderator too (403). */}
      {user.role === "ADMIN" && (
        <div className="max-w-xl">
          <ResetCodeForm />
        </div>
      )}
    </Frame>
  );
}
