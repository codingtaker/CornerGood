import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { loadAnnouncements } from "@/lib/announcements-server";
import { getUi } from "@/lib/lang";
import { translator } from "@/lib/ui-text";
import { AnnouncementList } from "./announcement-list";
import { MarkSeen } from "./mark-seen";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return {
    title: t("Notifications · CornerGood", "Notifications · CornerGood"),
    robots: { index: false },
  };
}

/**
 * The messages of the team to every user (ADR-108): an outage, an update.
 * Opening the page marks them read.
 */
export default async function NotificationsPage() {
  await connection();
  const ui = await getUi();
  const t = translator(ui.lang);
  const announcements = await loadAnnouncements();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-4 pb-6">
      <PageHeader title={t("Notifications", "Notifications")} />
      {announcements === null ? (
        <p role="status" className="notice-error">
          {t(
            "Les notifications sont indisponibles pour le moment.",
            "Notifications are unavailable for now.",
          )}
        </p>
      ) : (
        <>
          <MarkSeen announcements={announcements} />
          <AnnouncementList announcements={announcements} lang={ui.lang} />
        </>
      )}
    </main>
  );
}
