"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { useT, useUi } from "@/components/lang-provider";
import { weekLabel, type WeeklyEdition, type WeeklyNews } from "@/lib/weekly";
import { Badge, Panel } from "../admin-ui";
import { NewsPhotoField } from "./news-photo-field";

const MAX = 5;

interface Choice {
  id: string;
  name: string;
  note: string;
}

interface Found {
  id: string;
  name: string;
  commune: string | null;
  category: { name: string };
}

const EMPTY_NEWS: WeeklyNews = {
  title: "",
  body: "",
  sourceLabel: "",
  sourceUrl: "",
  photoId: null,
  section: "",
};

/**
 * The form of the week (ADR-106). Saving keeps the state (a published week
 * stays published, changed); « Publier » saves then shows it to everyone.
 */
export function WeeklyEditor({
  edition,
  previous,
  next,
}: {
  edition: WeeklyEdition;
  previous: string;
  next: string;
}) {
  const t = useT();
  const ui = useUi();
  const router = useRouter();
  const [intro, setIntro] = useState(edition.intro ?? "");
  const [choices, setChoices] = useState<Choice[]>(
    edition.discoveries.map((item) => ({
      id: item.id,
      name: item.name,
      note: item.note ?? "",
    })),
  );
  const [news, setNews] = useState<WeeklyNews[]>(
    edition.news.map((item) => ({
      ...item,
      body: item.body ?? "",
      section: item.section ?? "",
    })),
  );
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const published = edition.status === "PUBLISHED";

  const failed = t(
    "Une erreur est survenue. Réessayez.",
    "Something went wrong. Try again.",
  );
  const offline = t(
    "Connexion impossible. Vérifiez votre réseau et réessayez.",
    "Cannot connect. Check your network and try again.",
  );

  async function find(event: FormEvent) {
    event.preventDefault();
    const words = query.trim();
    if (!words) return;
    try {
      const response = await fetch(
        `/api/v1/admin/listings?status=PUBLISHED&q=${encodeURIComponent(words)}`,
      );
      if (!response.ok) {
        setFound([]);
        return;
      }
      const body = (await response.json()) as { listings: Found[] };
      setFound(body.listings.slice(0, 8));
    } catch {
      setMessage(offline);
    }
  }

  async function send(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<boolean> {
    const response = await fetch(`/api/v1/admin/weekly/${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.ok) return true;
    const answer = (await response.json().catch(() => ({}))) as {
      message?: string;
      fields?: Record<string, string>;
    };
    setMessage(answer.message ?? failed);
    setErrors(answer.fields ?? {});
    return false;
  }

  async function act(then: "save" | "publish" | "unpublish") {
    setPending(true);
    setMessage(null);
    setDone(null);
    setErrors({});
    try {
      const week = edition.weekStart;
      let ok = true;
      if (then !== "unpublish") {
        ok = await send("PUT", week, {
          intro,
          discoveries: choices.map(({ id, note }) => ({ id, note })),
          news,
        });
      }
      if (ok && then !== "save") {
        ok = await send("POST", `${week}/${then}`);
      }
      if (ok) {
        setDone(
          then === "publish"
            ? t("La semaine est publiée.", "The week is published.")
            : then === "unpublish"
              ? t(
                  "La semaine est retirée de la page.",
                  "The week is taken off the page.",
                )
              : t("Enregistré.", "Saved."),
        );
        router.refresh();
      }
    } catch {
      setMessage(offline);
    }
    setPending(false);
  }

  const error = (field: string) =>
    errors[field] ? (
      <span role="alert" className="text-sm text-danger">
        {errors[field]}
      </span>
    ) : null;

  const changeNews = (
    index: number,
    field: keyof WeeklyNews,
    value: string | null,
  ) =>
    setNews((items) =>
      items.map((item, i) =>
        i === index ? { ...item, [field]: value } : item,
      ),
    );

  return (
    <div className="flex flex-col gap-5">
      <nav
        aria-label={t("Choisir la semaine", "Choose the week")}
        className="flex flex-wrap items-center gap-3"
      >
        <Link
          href={`/admin/semaine?semaine=${previous}`}
          className="btn-secondary"
        >
          {t("Semaine d'avant", "Previous week")}
        </Link>
        <span className="font-semibold">
          {weekLabel(
            { start: edition.weekStart, end: edition.weekEnd },
            ui.lang,
          )}
        </span>
        <Link href={`/admin/semaine?semaine=${next}`} className="btn-secondary">
          {t("Semaine d'après", "Next week")}
        </Link>
        <Badge tone={published ? "ok" : "neutral"}>
          {published
            ? t("Publiée", "Published")
            : t("Pas publiée", "Not published")}
        </Badge>
        {published && (
          <Link href="/cette-semaine" className="text-sm text-accent underline">
            {t("Voir la page", "See the page")}
          </Link>
        )}
      </nav>

      <Panel title={t("Introduction", "Introduction")}>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">
            {t(
              "Une ou deux phrases, facultatives (280 caractères au plus).",
              "One or two sentences, optional (280 characters at most).",
            )}
          </span>
          <textarea
            value={intro}
            onChange={(event) => setIntro(event.target.value)}
            maxLength={280}
            rows={2}
            className="field"
          />
          {error("intro")}
        </label>
      </Panel>

      <Panel
        title={t("À découvrir", "To discover")}
        aside={`${choices.length} / ${MAX}`}
      >
        <div className="flex flex-col gap-3">
          {choices.length === 0 && (
            <p className="text-sm text-muted">
              {t(
                "Aucune fiche choisie. Cherchez une fiche publiée ci-dessous.",
                "No listing chosen. Look for a published listing below.",
              )}
            </p>
          )}
          <ol className="flex flex-col gap-2">
            {choices.map((choice, index) => (
              <li
                key={choice.id}
                className="flex flex-col gap-1 rounded-xl border border-line p-3"
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium">
                    {index + 1}. {choice.name}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setChoices((items) =>
                        items.filter((item) => item.id !== choice.id),
                      )
                    }
                    className="ml-auto inline-flex min-h-10 items-center gap-1 text-sm text-danger"
                  >
                    <Icon name="trash" size={16} />
                    {t("Retirer", "Remove")}
                  </button>
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-muted">
                    {t(
                      "Un mot pour la présenter (facultatif)",
                      "A word to present it (optional)",
                    )}
                  </span>
                  <input
                    value={choice.note}
                    onChange={(event) =>
                      setChoices((items) =>
                        items.map((item) =>
                          item.id === choice.id
                            ? { ...item, note: event.target.value }
                            : item,
                        ),
                      )
                    }
                    maxLength={140}
                    className="field"
                  />
                </label>
              </li>
            ))}
          </ol>
          {error("discoveries")}
          {choices.length < MAX && (
            <form onSubmit={find} className="flex flex-col gap-2" role="search">
              <label className="flex flex-col gap-1">
                <span className="font-medium">
                  {t("Chercher une fiche publiée", "Find a published listing")}
                </span>
                <span className="flex gap-2">
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    maxLength={100}
                    className="field flex-1"
                  />
                  <button type="submit" className="btn-secondary">
                    <Icon name="search" size={18} />
                    {t("Chercher", "Search")}
                  </button>
                </span>
              </label>
              {found && found.length === 0 && (
                <p className="text-sm text-muted" role="status">
                  {t(
                    "Aucune fiche publiée ne porte ce nom.",
                    "No published listing has this name.",
                  )}
                </p>
              )}
              {found && found.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {found.map((item) => {
                    const chosen = choices.some((c) => c.id === item.id);
                    return (
                      <li
                        key={item.id}
                        className="flex items-center gap-2 text-sm"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="font-medium">{item.name}</span>
                          <span className="text-muted">
                            {" · "}
                            {item.category.name}
                            {item.commune ? ` · ${item.commune}` : ""}
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={chosen || choices.length >= MAX}
                          onClick={() =>
                            setChoices((items) => [
                              ...items,
                              { id: item.id, name: item.name, note: "" },
                            ])
                          }
                          className="btn-secondary"
                        >
                          {chosen
                            ? t("Choisie", "Chosen")
                            : t("Ajouter", "Add")}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </form>
          )}
        </div>
      </Panel>

      <Panel title={t("Actualités", "News")} aside={`${news.length} / ${MAX}`}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">
            {t(
              "Chaque actualité nomme sa source et donne son adresse : le visiteur peut vérifier.",
              "Each news item names its source and gives its address: the visitor can check.",
            )}
          </p>
          {news.map((item, index) => (
            <fieldset
              key={index}
              className="flex flex-col gap-2 rounded-xl border border-line p-3"
            >
              <legend className="px-1 text-sm font-medium">
                {t(`Actualité ${index + 1}`, `News item ${index + 1}`)}
              </legend>
              <NewsPhotoField
                photoId={item.photoId}
                onChange={(id) => changeNews(index, "photoId", id)}
              />
              <label className="flex flex-col gap-1">
                <span className="text-sm">
                  {t("Rubrique (facultatif)", "Section (optional)")}
                </span>
                <input
                  value={item.section ?? ""}
                  onChange={(e) => changeNews(index, "section", e.target.value)}
                  maxLength={30}
                  placeholder={t(
                    "Santé, Politique, Culture…",
                    "Health, Politics, Culture…",
                  )}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm">{t("Titre", "Title")}</span>
                <input
                  value={item.title}
                  onChange={(e) => changeNews(index, "title", e.target.value)}
                  maxLength={120}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm">
                  {t("Texte (facultatif)", "Text (optional)")}
                </span>
                <textarea
                  value={item.body ?? ""}
                  onChange={(e) => changeNews(index, "body", e.target.value)}
                  maxLength={400}
                  rows={2}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm">
                  {t("Nom de la source", "Name of the source")}
                </span>
                <input
                  value={item.sourceLabel}
                  onChange={(e) =>
                    changeNews(index, "sourceLabel", e.target.value)
                  }
                  maxLength={80}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm">
                  {t("Adresse de la source", "Address of the source")}
                </span>
                <input
                  type="url"
                  value={item.sourceUrl}
                  onChange={(e) =>
                    changeNews(index, "sourceUrl", e.target.value)
                  }
                  maxLength={500}
                  placeholder="https://"
                  className="field"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  setNews((items) => items.filter((_, i) => i !== index))
                }
                className="inline-flex min-h-10 items-center gap-1 self-start text-sm text-danger"
              >
                <Icon name="trash" size={16} />
                {t("Retirer cette actualité", "Remove this news item")}
              </button>
            </fieldset>
          ))}
          {error("news")}
          {news.length < MAX && (
            <button
              type="button"
              onClick={() => setNews((items) => [...items, { ...EMPTY_NEWS }])}
              className="btn-secondary self-start"
            >
              {t("Ajouter une actualité", "Add a news item")}
            </button>
          )}
        </div>
      </Panel>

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
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => act("save")}
          className={published ? "btn-primary" : "btn-secondary"}
        >
          {published
            ? t("Enregistrer les changements", "Save the changes")
            : t("Enregistrer le brouillon", "Save the draft")}
        </button>
        {!published && (
          <button
            type="button"
            disabled={pending}
            onClick={() => act("publish")}
            className="btn-primary"
          >
            {t("Publier la semaine", "Publish the week")}
          </button>
        )}
        {published && (
          <button
            type="button"
            disabled={pending}
            onClick={() => act("unpublish")}
            className="btn-secondary"
          >
            {t("Retirer de la page", "Take off the page")}
          </button>
        )}
      </div>
    </div>
  );
}
