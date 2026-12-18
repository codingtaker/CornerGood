import { Icon } from "@/components/icon";
import { announcementDate, type Announcement } from "@/lib/announcements";
import { translator } from "@/lib/ui-text";

/** The messages of the team, newest first (ADR-108). */
export function AnnouncementList({
  announcements,
  lang,
}: {
  announcements: Announcement[];
  lang: "fr" | "en";
}) {
  const t = translator(lang);
  if (announcements.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-cream text-accent">
          <Icon name="bell" size={30} />
        </span>
        <p className="font-semibold text-brown">
          {t("Aucune notification", "No notifications")}
        </p>
        <p className="text-sm text-muted">
          {t(
            "Les messages de l'équipe CornerGood s'afficheront ici.",
            "Messages from the CornerGood team will show here.",
          )}
        </p>
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {announcements.map((item) => (
        <li key={item.id} className="card flex gap-3 p-4">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cream text-accent"
          >
            <Icon name="bell" size={20} />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <time dateTime={item.publishedAt} className="text-xs text-muted">
              {announcementDate(item.publishedAt, lang)}
            </time>
            <h2 className="leading-snug font-semibold text-brown">
              {item.title}
            </h2>
            <p className="text-sm leading-relaxed whitespace-pre-line">
              {item.body}
            </p>
            {item.linkUrl && (
              <a
                href={item.linkUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="mt-1 inline-flex items-center gap-1 self-start text-sm font-semibold text-accent"
              >
                {t("En savoir plus", "Learn more")}
                <Icon name="arrowRight" size={16} />
              </a>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
