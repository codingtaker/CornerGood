"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import { announcementDate, type Announcement } from "@/lib/announcements";

/**
 * The administrator writes a message to every user and can take it back
 * (ADR-108). It shows under the bell as soon as it is sent.
 */
export function AnnouncementsEditor({
  announcements,
  lang,
}: {
  announcements: Announcement[];
  lang: "fr" | "en";
}) {
  const t = useT();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const offline = t(
    "Connexion impossible. Vérifiez votre réseau et réessayez.",
    "Cannot connect. Check your network and try again.",
  );

  async function publish(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setErrors({});
    setMessage(null);
    setDone(null);
    try {
      const response = await fetch("/api/v1/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body, linkUrl }),
      });
      if (response.ok) {
        setTitle("");
        setBody("");
        setLinkUrl("");
        setDone(t("Le message est envoyé.", "The message is sent."));
        router.refresh();
      } else {
        const answer = (await response.json().catch(() => ({}))) as {
          message?: string;
          fields?: Record<string, string>;
        };
        setErrors(answer.fields ?? {});
        setMessage(answer.message ?? t("L'envoi a échoué.", "Sending failed."));
      }
    } catch {
      setMessage(offline);
    }
    setPending(false);
  }

  async function remove(item: Announcement) {
    if (
      !window.confirm(
        t(
          `Retirer « ${item.title} » ? Plus personne ne le verra.`,
          `Take back “${item.title}”? Nobody will see it any more.`,
        ),
      )
    ) {
      return;
    }
    setMessage(null);
    setDone(null);
    try {
      const response = await fetch(
        `/api/v1/admin/announcements/${encodeURIComponent(item.id)}`,
        { method: "DELETE" },
      );
      if (response.ok || response.status === 404) {
        setDone(t("Le message est retiré.", "The message is taken back."));
        router.refresh();
      } else {
        setMessage(t("Le retrait a échoué.", "Taking it back failed."));
      }
    } catch {
      setMessage(offline);
    }
  }

  const error = (field: string) =>
    errors[field] ? (
      <span role="alert" className="text-sm text-danger">
        {errors[field]}
      </span>
    ) : null;

  return (
    <div className="flex flex-col gap-6">
      <form
        method="post"
        onSubmit={publish}
        className="card flex flex-col gap-4 p-4"
      >
        <h2 className="font-semibold">{t("Nouveau message", "New message")}</h2>
        <div className="flex flex-col gap-1">
          <label htmlFor="annonce-titre" className="text-sm font-medium">
            {t("Titre", "Title")}
          </label>
          <input
            id="annonce-titre"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={80}
            required
            className="field"
            placeholder={t("Maintenance ce soir", "Maintenance tonight")}
          />
          {error("title")}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="annonce-message" className="text-sm font-medium">
            {t("Message", "Message")}
          </label>
          <textarea
            id="annonce-message"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={500}
            required
            rows={4}
            className="field"
          />
          <span className="text-xs text-muted">{body.length} / 500</span>
          {error("body")}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="annonce-lien" className="text-sm font-medium">
            {t("Lien (facultatif)", "Link (optional)")}
          </label>
          <input
            id="annonce-lien"
            value={linkUrl}
            onChange={(event) => setLinkUrl(event.target.value)}
            type="url"
            inputMode="url"
            className="field"
            placeholder="https://…"
          />
          {error("linkUrl")}
        </div>
        <p className="text-sm text-muted">
          {t(
            "Le message part tout de suite à tous les utilisateurs, visiteurs et professionnels.",
            "The message goes at once to every user, visitors and professionals.",
          )}
        </p>
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? t("Envoi…", "Sending…") : t("Envoyer", "Send")}
        </button>
      </form>

      {message && (
        <p role="alert" className="notice-error">
          {message}
        </p>
      )}
      {done && (
        <p role="status" className="notice-success">
          {done}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">
          {t("Messages envoyés", "Messages sent")}
        </h2>
        {announcements.length === 0 ? (
          <p className="text-sm text-muted">
            {t("Aucun message pour l'instant.", "No message yet.")}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {announcements.map((item) => (
              <li key={item.id} className="card flex items-start gap-3 p-4">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-xs text-muted">
                    {announcementDate(item.publishedAt, lang)}
                  </span>
                  <span className="font-semibold">{item.title}</span>
                  <span className="text-sm whitespace-pre-line text-muted">
                    {item.body}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => remove(item)}
                  aria-label={t(
                    `Retirer « ${item.title} »`,
                    `Take back “${item.title}”`,
                  )}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line text-danger"
                >
                  <Icon name="trash" size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
