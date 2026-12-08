/*
 * The page measurements of the dissertation (section 4.3.4, ADR-085): the
 * weight and load times of the main pages on a simulated mobile network.
 * The browser run is in e2e/performance/pages.perf.ts; here, the numbers
 * and the report, in French, which are tested alone. Not used by the site.
 */

/** A simulated network, given to Chromium as is. */
export interface NetworkProfile {
  id: string;
  label: string;
  /** Kilobits per second. */
  downKbps: number;
  upKbps: number;
  /** Added to each request, in ms. */
  latencyMs: number;
}

export const NETWORK_PROFILES: NetworkProfile[] = [
  {
    id: "3g-lente",
    label: "3G lente",
    downKbps: 400,
    upKbps: 400,
    latencyMs: 400,
  },
  // The network of Lighthouse's mobile measurements.
  {
    id: "4g-lente",
    label: "4G lente",
    downKbps: 1600,
    upKbps: 750,
    latencyMs: 150,
  },
];

/** A phone four times slower than the measuring computer (Lighthouse). */
export const CPU_SLOWDOWN = 4;
/** Fictitious listings in the test database, so a search finds many. */
export const PERF_LISTINGS = 200;
/** The weight is counted until the network has been quiet this long. */
export const QUIET_MS = 3000;
/** Cold loads of each page on each network; the median is reported. */
export const LOADS_PER_PAGE = 3;

/**
 * Landmarks of web.dev (Core Web Vitals): "good" up to the first value,
 * "poor" beyond the second.
 */
export const PAINT_LANDMARKS = {
  fcp: { good: 1800, poor: 3000 },
  lcp: { good: 2500, poor: 4000 },
} as const;

export interface MeasuredPage {
  id: string;
  label: string;
  path: string;
}

export interface PageMeasure {
  pageId: string;
  profileId: string;
  /** Bytes received, headers included, until the network went quiet. */
  bytes: number;
  requests: number;
  /** null when the browser gave none. */
  fcpMs: number | null;
  lcpMs: number | null;
  loadMs: number;
}

export interface PageConditions {
  date: string;
  browser: string;
  device: string;
  listings: number;
}

/** The middle value (the mean of the two middle ones for an even count). */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

const numbers = (values: (number | null)[]) =>
  values.filter((value): value is number => value !== null);

export interface PageSummary {
  page: MeasuredPage;
  profile: NetworkProfile;
  loads: number;
  bytes: number | null;
  requests: number | null;
  fcpMs: number | null;
  lcpMs: number | null;
  loadMs: number | null;
}

export function summarisePages(
  pages: MeasuredPage[],
  profiles: NetworkProfile[],
  measures: PageMeasure[],
): PageSummary[] {
  return profiles.flatMap((profile) =>
    pages.map((page) => {
      const own = measures.filter(
        (m) => m.pageId === page.id && m.profileId === profile.id,
      );
      return {
        page,
        profile,
        loads: own.length,
        bytes: median(own.map((m) => m.bytes)),
        requests: median(own.map((m) => m.requests)),
        fcpMs: median(numbers(own.map((m) => m.fcpMs))),
        lcpMs: median(numbers(own.map((m) => m.lcpMs))),
        loadMs: median(own.map((m) => m.loadMs)),
      };
    }),
  );
}

/** "245 Ko": kilobytes of 1,000 bytes, as the dissertation writes them. */
export function kilobytes(bytes: number | null): string {
  return bytes === null ? "—" : `${Math.round(bytes / 1000)} Ko`;
}

/** "2,4 s". */
export function seconds(ms: number | null): string {
  return ms === null ? "—" : `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
}

/** Where a paint time falls among the web.dev landmarks. */
export function paintRating(
  ms: number | null,
  landmark: { good: number; poor: number },
): string {
  if (ms === null) return "—";
  if (ms <= landmark.good) return "bon";
  if (ms <= landmark.poor) return "à améliorer";
  return "mauvais";
}

/** One line per load, for a spreadsheet (French Excel). */
export function pagesCsv(measures: PageMeasure[]): string {
  const cell = (value: number | null) =>
    value === null ? "" : String(Math.round(value));
  const lines = ["reseau;page;octets;requetes;fcp_ms;lcp_ms;chargement_ms"];
  for (const m of measures) {
    lines.push(
      [
        m.profileId,
        m.pageId,
        cell(m.bytes),
        cell(m.requests),
        cell(m.fcpMs),
        cell(m.lcpMs),
        cell(m.loadMs),
      ].join(";"),
    );
  }
  return lines.join("\n") + "\n";
}

/** The report, in French, ready to quote in the dissertation. */
export function pagesMarkdown(
  conditions: PageConditions,
  pages: MeasuredPage[],
  profiles: NetworkProfile[],
  measures: PageMeasure[],
): string {
  const summaries = summarisePages(pages, profiles, measures);
  const out: string[] = [];
  out.push("# Poids et chargement des pages sur réseau mobile (ADR-085)", "");
  out.push("## Conditions de mesure", "");
  out.push(
    `- Date : ${conditions.date}`,
    `- Navigateur : ${conditions.browser}, téléphone simulé ${conditions.device}, processeur ralenti ${CPU_SLOWDOWN} fois (comme les mesures mobiles de Lighthouse)`,
    `- Réseaux simulés : ${profiles
      .map(
        (p) =>
          `${p.label} (${p.downKbps} kbit/s descendant, ${p.upKbps} kbit/s montant, ${p.latencyMs} ms ajoutées à chaque requête)`,
      )
      .join(" ; ")}`,
    `- Site : version de production (\`next build\`), servie sur la machine de mesure, avec l'API sur la base de test (${conditions.listings} fiches fictives, dont 6 sur 10 avec une photo de synthèse d'environ 68 Ko au format des photos envoyées, et 2 fiches d'exemple) ; le temps du trajet jusqu'à un vrai serveur n'est pas compté, seul le réseau simulé l'est`,
    `- Chaque page est chargée ${LOADS_PER_PAGE} fois par réseau, à chaque fois dans un navigateur neuf (cache vide, première visite) ; le tableau donne la médiane`,
    `- Poids : octets reçus, en-têtes compris, jusqu'à ${QUIET_MS / 1000} secondes sans aucun échange (les données, la carte et ses tuiles, les liens que le site télécharge d'avance sont donc comptés), sans le service worker (bloqué, pour qu'il ne réponde pas à la place du réseau) ; pour la carte, les tuiles d'OpenStreetMap, servies par un serveur extérieur, sont comprises ; le script de travail de la carte (maplibre-gl-worker), chargé par un worker, n'apparaît pas comme terminé dans le journal réseau de la page : il n'est peut-être pas compté, et la mesure de la carte s'arrête au bout de 60 secondes`,
    "",
  );
  for (const profile of profiles) {
    out.push(`## ${profile.label}`, "");
    out.push(
      "| Page | Poids transféré | Requêtes | Premier affichage (FCP) | Plus grand élément (LCP) | Chargement complet |",
      "|---|---:|---:|---:|---:|---:|",
    );
    for (const s of summaries.filter((x) => x.profile.id === profile.id)) {
      out.push(
        `| ${s.page.label} | ${kilobytes(s.bytes)} | ${s.requests ?? "—"} | ${seconds(s.fcpMs)} (${paintRating(s.fcpMs, PAINT_LANDMARKS.fcp)}) | ${seconds(s.lcpMs)} (${paintRating(s.lcpMs, PAINT_LANDMARKS.lcp)}) | ${seconds(s.loadMs)} |`,
      );
    }
    out.push("");
  }
  out.push("## Pages mesurées", "");
  for (const page of pages) out.push(`- ${page.label} : \`${page.path}\``);
  out.push("");
  out.push("## Repères", "");
  out.push(
    `Les qualificatifs entre parenthèses suivent les seuils publiés par Google pour les Core Web Vitals : le premier affichage (FCP) est « bon » jusqu'à ${seconds(PAINT_LANDMARKS.fcp.good)} et « mauvais » au-delà de ${seconds(PAINT_LANDMARKS.fcp.poor)} ; l'affichage du plus grand élément (LCP) est « bon » jusqu'à ${seconds(PAINT_LANDMARKS.lcp.good)} et « mauvais » au-delà de ${seconds(PAINT_LANDMARKS.lcp.poor)}. Ces seuils servent de repère pour lire les valeurs, pas de critère de réussite (section 4.3.4). Ils sont définis pour les visites réelles (75e centile des visites) ; ici, les valeurs viennent d'un réseau simulé. Aucun repère n'est donné pour le poids : il n'existe pas de seuil publié comparable.`,
    "",
    "*Sources : web.dev, « First Contentful Paint (FCP) », https://web.dev/articles/fcp ; « Largest Contentful Paint (LCP) », https://web.dev/articles/lcp (à consulter et dater avant citation).*",
    "",
  );
  return out.join("\n");
}
