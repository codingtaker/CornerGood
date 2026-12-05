import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getUi } from "@/lib/lang";
import { formatDistance, type SearchPage } from "@/lib/search";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { categoryName, translator } from "@/lib/ui-text";
import { AccessDenied } from "../access-denied";
import { AdminPage, PageHeading, Panel, Unavailable } from "../admin-ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return {
    title: t("Évaluation H4 · CornerGood", "H4 evaluation · CornerGood"),
  };
}

/** Precision@5: the first five results of each method are judged (ADR-016). */
const TOP = 5;
const DEFAULT_RADIUS = 3000;

const METHODS = [
  {
    key: "multicriteria",
    title: ["Classement multicritère", "Multi-criteria ranking"],
    text: [
      "Catégorie, services, proximité et complétude : la recherche du public.",
      "Category, services, proximity and completeness: the public search.",
    ],
  },
  {
    key: "keyword",
    title: ["Mot-clé seul", "Keyword only"],
    text: [
      "Les mots dans le nom et la description, classés par mots trouvés.",
      "The words in the name and description, ranked by words found.",
    ],
  },
] as const;

/** "6.1319, 1.2228" → a point, or null when empty or unreadable. */
function readPoint(text: string): { lat: number; lng: number } | null {
  const parts = text.split(",").map((part) => Number(part.trim()));
  if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n))) return null;
  const [lat, lng] = parts;
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

/**
 * The evaluation of H4 (ADR-016, ADR-075): one reference query, its first
 * five results by each method side by side, to judge which are relevant.
 */
export default async function EvaluationPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; position?: string; rayon?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/admin/evaluation");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const ui = await getUi();
  const t = translator(ui.lang);

  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const positionText = (params.position ?? "").trim();
  const point = readPoint(positionText);
  const radius = Number(params.rayon) || DEFAULT_RADIUS;
  const wrongPosition = positionText !== "" && point === null;

  const answers =
    q && !wrongPosition
      ? await Promise.all(
          METHODS.map(async (method) => {
            const query = new URLSearchParams({
              method: method.key,
              q,
              limit: String(TOP),
              ...(point
                ? {
                    lat: String(point.lat),
                    lng: String(point.lng),
                    radius: String(radius),
                  }
                : {}),
            });
            const response = await apiFetch(
              `/admin/evaluation/search?${query}`,
            );
            if (response.ok) {
              return {
                page: (await response.json()) as SearchPage,
                problem: null,
              };
            }
            const body = (await response.json().catch(() => ({}))) as {
              message?: string;
              fields?: Record<string, string>;
            };
            return {
              page: null,
              problem:
                Object.values(body.fields ?? {})[0] ??
                body.message ??
                t(
                  "La recherche est indisponible pour le moment.",
                  "The search is unavailable for now.",
                ),
            };
          }),
        )
      : null;
  const problem = answers?.find((answer) => answer.problem)?.problem ?? null;
  const pages = answers ? answers.map((answer) => answer.page) : null;
  // Found by both methods: a mark helps compare the two lists.
  const inBoth = new Set(
    pages && pages[0] && pages[1]
      ? pages[0].data
          .map((result) => result.slug)
          .filter((slug) => pages?.[1]?.data.some((r) => r.slug === slug))
      : [],
  );

  return (
    <AdminPage>
      <PageHeading
        title={t("Évaluation H4", "H4 evaluation")}
        subtitle={t(
          "Une requête de référence, les cinq premiers résultats de chaque méthode : notez lesquels répondent au besoin (Precision@5).",
          "One reference query, the first five results of each method: note which ones answer the need (Precision@5).",
        )}
      />

      <Panel>
        <form
          role="search"
          method="get"
          className="grid gap-3 sm:grid-cols-[2fr_1.5fr_1fr_auto] sm:items-end"
        >
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t("Requête", "Query")}</span>
            <input
              name="q"
              defaultValue={q}
              maxLength={80}
              placeholder={t(
                "Ex. : réparer écran téléphone",
                "E.g. repair phone screen",
              )}
              className="field"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">
              {t("Position (facultative)", "Position (optional)")}
            </span>
            <input
              name="position"
              defaultValue={positionText}
              placeholder="6.1319, 1.2228"
              inputMode="decimal"
              className="field"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">
              {t("Rayon (m)", "Radius (m)")}
            </span>
            <input
              name="rayon"
              type="number"
              min={200}
              max={20000}
              step={100}
              defaultValue={radius}
              className="field"
            />
          </label>
          <button type="submit" className="btn-primary">
            {t("Comparer", "Compare")}
          </button>
        </form>
        {wrongPosition && (
          <p role="alert" className="notice-error">
            {t(
              "Écrivez la position comme « latitude, longitude », par exemple 6.1319, 1.2228.",
              "Write the position as “latitude, longitude”, for example 6.1319, 1.2228.",
            )}
          </p>
        )}
        <p className="text-sm text-muted">
          {t(
            "La position ne compte que pour le classement multicritère ; le mot-clé seul l'ignore et indique seulement la distance.",
            "The position only counts for the multi-criteria ranking; keyword only ignores it and just shows the distance.",
          )}
        </p>
      </Panel>

      {problem && <Unavailable>{problem}</Unavailable>}

      {pages && !problem && (
        <div className="grid gap-6 lg:grid-cols-2">
          {METHODS.map((method, index) => {
            const page = pages?.[index];
            if (!page) return null;
            return (
              <Panel
                key={method.key}
                title={t(method.title[0], method.title[1])}
                aside={
                  <span className="text-sm text-muted">
                    {t(
                      `${page.meta.total} résultat${page.meta.total > 1 ? "s" : ""}`,
                      `${page.meta.total} result${page.meta.total > 1 ? "s" : ""}`,
                    )}
                  </span>
                }
              >
                <p className="text-sm text-muted">
                  {t(method.text[0], method.text[1])}
                </p>
                {page.data.length === 0 ? (
                  <p className="text-muted">
                    {t("Aucun résultat.", "No result.")}
                  </p>
                ) : (
                  <ol className="flex flex-col gap-2">
                    {page.data.map((result, rank) => (
                      <li
                        key={result.slug}
                        className="flex gap-3 rounded-xl border border-line px-3 py-2"
                      >
                        <span className="w-5 shrink-0 font-semibold text-accent">
                          {rank + 1}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col text-sm">
                          <Link
                            href={`/fiches/${result.slug}`}
                            target="_blank"
                            className="font-medium text-brown underline"
                          >
                            {result.name}
                          </Link>
                          <span className="text-muted">
                            {categoryName(ui, result.category)} ·{" "}
                            {result.commune.name}
                            {result.distanceMeters !== null &&
                              ` · ${formatDistance(result.distanceMeters)}`}
                          </span>
                          {result.matchedServices.length > 0 && (
                            <span className="text-muted">
                              {t("Services : ", "Services: ")}
                              {result.matchedServices.join(", ")}
                            </span>
                          )}
                        </span>
                        {inBoth.has(result.slug) && (
                          <span className="h-fit shrink-0 rounded-full bg-foreground/5 px-2 py-0.5 text-xs">
                            {t("Dans les deux", "In both")}
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </Panel>
            );
          })}
        </div>
      )}
    </AdminPage>
  );
}
