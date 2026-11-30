/*
 * The CornerGood category illustrations: one drawing per first-level
 * category (Kobo, ADR-065), in one style: a cream disc, flat orange shapes,
 * thick brown outlines. A subcategory shows the drawing of its category, so
 * a category always looks the same, on the home page, in the results, on a
 * listing and on the map. Original drawings, made for CornerGood.
 *
 * Each drawing is a constant SVG string (no user data in it), so the map can
 * turn the same drawing into a marker image.
 */

const O = "#f97316"; // logo orange
const L = "#fdba74"; // light orange
const B = "#542b1c"; // brown
const R = "#8b4a2b"; // lighter brown
const W = "#ffffff";
const C = "#fff1e2"; // cream disc

/** Brown outline attributes, with its width. */
const stroke = (width = 2.5) =>
  `stroke="${B}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`;
const line = stroke();

const SHOP = `
<rect x="16" y="27" width="32" height="23" fill="${O}" ${line}/>
<rect x="13" y="15" width="38" height="5" rx="2" fill="${B}"/>
<path d="M14 20H50V27a4.5 4.5 0 0 1-9 0a4.5 4.5 0 0 1-9 0a4.5 4.5 0 0 1-9 0a4.5 4.5 0 0 1-9 0Z" fill="${L}" ${line}/>
<rect x="27" y="37" width="10" height="13" fill="${W}" ${line}/>
<path d="M11 50H53" ${line}/>`;

const ART = {
  shop: SHOP,
  restaurant: `
<circle cx="32" cy="34" r="12" fill="${W}" ${line}/>
<circle cx="32" cy="34" r="6.5" fill="${L}"/>
<path d="M13 18v8a3 3 0 0 0 6 0v-8M16 18v32" fill="none" ${line}/>
<path d="M50 18c-5 3-5 12 0 15v17" fill="${O}" ${line}/>`,
  craft: `
<rect x="23" y="21" width="14" height="22" fill="${O}" ${line}/>
<path d="M23 27H37M23 32H37M23 37H37" stroke="${L}" stroke-width="2"/>
<rect x="19" y="16" width="22" height="5" rx="1.5" fill="${B}"/>
<rect x="19" y="43" width="22" height="5" rx="1.5" fill="${B}"/>
<path d="M37 30C47 30 41 44 50 44" fill="none" stroke="${O}" stroke-width="2"/>
<path d="M45 13L52 48" ${line}/>
<circle cx="45.6" cy="16" r="1.2" fill="${C}"/>`,
  repair: `
<path d="M22 22L30 30" stroke="${B}" stroke-width="10" stroke-linecap="round"/>
<path d="M22 22L30 30" stroke="${O}" stroke-width="5" stroke-linecap="round"/>
<path d="M31 31L46 46" ${stroke(3)}/>
<path d="M19 45L38 26" stroke="${B}" stroke-width="7" stroke-linecap="round"/>
<path d="M19 45L38 26" stroke="${L}" stroke-width="3" stroke-linecap="round"/>
<circle cx="42" cy="22" r="8" fill="${L}" ${line}/>
<path d="M43 11L53 21L46 25L39 18Z" fill="${C}"/>`,
  briefcase: `
<path d="M26 24v-4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4" fill="none" ${line}/>
<rect x="13" y="24" width="38" height="25" rx="3" fill="${O}" ${line}/>
<path d="M13 35H51" ${line}/>
<rect x="28.5" y="31.5" width="7" height="7" rx="1" fill="${L}" ${line}/>`,
  moto: `
<circle cx="18" cy="42" r="7" fill="${W}" stroke="${B}" stroke-width="3"/>
<circle cx="46" cy="42" r="7" fill="${W}" stroke="${B}" stroke-width="3"/>
<path d="M18 42L27 32H40L46 42" fill="none" ${stroke(3)}/>
<rect x="25" y="33" width="13" height="8" rx="2" fill="${R}" ${line}/>
<path d="M14 33H24" ${stroke(3)}/>
<path d="M22 32H41L44 25H27Z" fill="${O}" ${line}/>
<path d="M41 32L44 21M40 21H48" fill="none" ${stroke(3)}/>
<circle cx="47" cy="27" r="2.5" fill="${L}" ${stroke(1.5)}/>`,
  school: `
<path d="M12 40c6-3 14-3 20 0c6-3 14-3 20 0v10c-6-3-14-3-20 0c-6-3-14-3-20 0Z" fill="${W}" ${line}/>
<path d="M32 40V50" ${line}/>
<path d="M20 25v6c0 3 24 3 24 0v-6" fill="${B}"/>
<path d="M32 14L52 22L32 30L12 22Z" fill="${O}" ${line}/>
<path d="M50 22V32" ${line}/>
<circle cx="50" cy="33.5" r="2" fill="${B}"/>`,
  medicine: `
<rect x="24" y="12" width="16" height="7" rx="2" fill="${B}"/>
<rect x="26" y="19" width="12" height="5" fill="${L}" ${line}/>
<rect x="18" y="24" width="28" height="27" rx="5" fill="${O}" ${line}/>
<rect x="23" y="30" width="18" height="15" rx="2" fill="${W}"/>
<path d="M30 32.5h4v3.5h3.5v4H34v3.5h-4V40h-3.5v-4H30Z" fill="${O}"/>`,
  bag: `
<path d="M25 24v-4a7 7 0 0 1 14 0v4" fill="none" ${line}/>
<path d="M16 24H48L45 50H19Z" fill="${O}" ${line}/>
<path d="M32 30l2.2 5 5 2.2-5 2.2-2.2 5-2.2-5-5-2.2 5-2.2Z" fill="${W}"/>`,
  schoolhouse: `
<path d="M32 18V8" ${line}/>
<path d="M32 8h9l-2.5 3 2.5 3H32Z" fill="${L}" ${stroke(2)}/>
<rect x="17" y="30" width="30" height="20" fill="${O}" ${line}/>
<path d="M13 31L32 18L51 31Z" fill="${B}" ${line}/>
<rect x="28" y="38" width="8" height="12" fill="${W}" ${line}/>
<rect x="20" y="34" width="5" height="5" fill="${W}" ${stroke(2)}/>
<rect x="39" y="34" width="5" height="5" fill="${W}" ${stroke(2)}/>`,
  hospital: `
<rect x="14" y="24" width="36" height="26" fill="${W}" ${line}/>
<rect x="21" y="13" width="22" height="11" rx="1.5" fill="${O}" ${line}/>
<path d="M30.5 15.5h3v2.5h2.5v3h-2.5v2.5h-3V21H28v-3h2.5Z" fill="${W}"/>
<rect x="27" y="37" width="10" height="13" fill="${L}" ${line}/>
<rect x="18" y="29" width="6" height="5" fill="${O}" ${stroke(2)}/>
<rect x="40" y="29" width="6" height="5" fill="${O}" ${stroke(2)}/>`,
  market: `
<circle cx="23" cy="29" r="6" fill="${O}" ${line}/>
<circle cx="33" cy="25" r="6.5" fill="${L}" ${line}/>
<circle cx="42" cy="30" r="5.5" fill="${O}" ${line}/>
<path d="M33 18.5c1-3 3-4 5-4" fill="none" ${stroke(2)}/>
<path d="M11 32H53L48 50H16Z" fill="${R}" ${line}/>
<path d="M15 38H49M17 44H47M24 32L26 50M32 32V50M40 32L38 50" stroke="${L}" stroke-width="1.6"/>`,
  library: `
<rect x="15" y="20" width="8" height="30" fill="${O}" ${line}/>
<rect x="23" y="16" width="8" height="34" fill="${L}" ${line}/>
<rect x="31" y="22" width="8" height="28" fill="${R}" ${line}/>
<path d="M40 23L47 21L53 48L46 50Z" fill="${O}" ${line}/>
<path d="M17 26H21M25 22H29M33 28H37" stroke="${B}" stroke-width="1.6"/>
<path d="M11 50H54" ${line}/>`,
  football: `
<ellipse cx="32" cy="51" rx="13" ry="2.5" fill="${L}"/>
<circle cx="32" cy="31" r="16" fill="${W}" ${line}/>
<path d="M32 25.5L37.2 29.3L35.2 35.4H28.8L26.8 29.3Z" fill="${B}"/>
<path d="M32 25.5V15.5M37.2 29.3L46.5 26M35.2 35.4L41 43.5M28.8 35.4L23 43.5M26.8 29.3L17.5 26" ${stroke(2)}/>`,
  drum: `
<path d="M20 18H44L38 34L42 50H22L26 34Z" fill="${O}" ${line}/>
<path d="M21 21L27 33L33 21L39 33L43 21" fill="none" stroke="${B}" stroke-width="1.6"/>
<path d="M25.5 34H38.5" ${line}/>
<ellipse cx="32" cy="18" rx="12" ry="3.5" fill="${W}" ${line}/>`,
  people: `
<circle cx="18" cy="27" r="4.5" fill="${B}"/>
<circle cx="46" cy="27" r="4.5" fill="${B}"/>
<path d="M8 46a10 10 0 0 1 20 0Z" fill="${B}"/>
<path d="M36 46a10 10 0 0 1 20 0Z" fill="${B}"/>
<circle cx="32" cy="22" r="6.5" fill="${O}" ${line}/>
<path d="M19 48a13 13 0 0 1 26 0Z" fill="${O}" ${line}/>`,
  townhall: `
<path d="M12 24L32 13L52 24Z" fill="${O}" ${line}/>
<circle cx="32" cy="20" r="2" fill="${W}"/>
<rect x="13" y="24" width="38" height="4" fill="${B}"/>
<rect x="16" y="28" width="5" height="16" fill="${W}" ${stroke(2)}/>
<rect x="25" y="28" width="5" height="16" fill="${W}" ${stroke(2)}/>
<rect x="34" y="28" width="5" height="16" fill="${W}" ${stroke(2)}/>
<rect x="43" y="28" width="5" height="16" fill="${W}" ${stroke(2)}/>
<rect x="11" y="44" width="42" height="6" rx="1" fill="${B}"/>`,
  worship: `
<rect x="20" y="29" width="24" height="21" fill="${O}" ${line}/>
<path d="M17 31L32 15L47 31Z" fill="${B}" ${line}/>
<circle cx="32" cy="13" r="2.2" fill="${L}"/>
<circle cx="32" cy="35" r="3.5" fill="${W}" ${stroke(2)}/>
<path d="M28 50v-5a4 4 0 0 1 8 0v5Z" fill="${W}" ${stroke(2)}/>`,
  house: `
<rect x="17" y="30" width="30" height="20" fill="${O}" ${line}/>
<path d="M13 31L32 15L51 31Z" fill="${B}" ${line}/>
<rect x="28" y="38" width="8" height="12" fill="${W}" ${line}/>
<rect x="20" y="35" width="5" height="5" fill="${L}" ${stroke(2)}/>
<rect x="39" y="35" width="5" height="5" fill="${L}" ${stroke(2)}/>`,
} as const;

export type ArtKey = keyof typeof ART;
export const ART_KEYS = Object.keys(ART) as ArtKey[];

/** The drawing of each first-level category (seed-data/categories.ts). */
export const CATEGORY_ART: Record<string, ArtKey> = {
  commerce: "shop",
  restauration: "restaurant",
  artisanat: "craft",
  reparation: "repair",
  "services-professionnels": "briefcase",
  transport: "moto",
  formation: "school",
  sante: "medicine",
  "autre-activite": "bag",
  "etablissement-scolaire": "schoolhouse",
  "centre-de-sante": "hospital",
  marche: "market",
  bibliotheque: "library",
  "equipement-sportif": "football",
  "centre-culturel": "drum",
  "association-ong": "people",
  "service-public": "townhall",
  "lieu-de-culte": "worship",
  "autre-structure": "house",
};

/**
 * The drawing for a category: its own if it is a first-level category, its
 * parent's for a subcategory, the shop for anything unknown (a category an
 * administrator added later).
 */
export function artFor(slug: string, parentSlug?: string | null): ArtKey {
  return (
    CATEGORY_ART[slug] ??
    (parentSlug ? CATEGORY_ART[parentSlug] : undefined) ??
    "shop"
  );
}

/** The whole drawing as an SVG document (for map markers). */
export function artSvg(key: ArtKey, size = 64): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><circle cx="32" cy="32" r="31" fill="${C}" stroke="${B}" stroke-width="2"/>${ART[key]}</svg>`;
}

/**
 * A category drawing. Decorative by default (the name is written next to
 * it); give label when the drawing stands alone.
 */
export function CategoryArt({
  slug,
  parentSlug,
  size = 56,
  label,
  className,
}: {
  slug: string;
  parentSlug?: string | null;
  size?: number;
  label?: string;
  className?: string;
}) {
  const key = artFor(slug, parentSlug);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-art={key}
      // A constant drawing from this file, never user data.
      dangerouslySetInnerHTML={{
        // The disc follows the theme (--art-disc), the drawing does not.
        __html: `<circle cx="32" cy="32" r="31" style="fill:var(--art-disc,${C})"/>${ART[key]}`,
      }}
    />
  );
}
