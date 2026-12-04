/*
 * Name and colours of CornerGood (visual identity of 2026-11-29), shared by
 * the page layout, the web app manifest and the maps; globals.css holds the
 * same values for the pages (a test checks they agree).
 */

export const APP_NAME = "CornerGood";

export const APP_DESCRIPTION =
  "Trouver les activités, artisans et services de proximité du Grand Lomé.";
export const APP_DESCRIPTION_EN =
  "Find the activities, craftspeople and local services of Greater Lomé.";

/**
 * The orange of the logo: logo, icons, app bar, light backgrounds, map
 * fills. Too light for text on white (2.8:1), so never used for it.
 */
export const BRAND_ORANGE = "#f97316";

/**
 * A darker orange of the same family, for what must be read or seen at a
 * glance: buttons (white text on it), links, map markers. 5.2:1 on white,
 * above the 4.5:1 that WCAG asks for normal text.
 */
export const ACCENT = "#c2410c";

/** The brown of the logo: headings. 12:1 on white. */
export const BROWN = "#542b1c";

/** Browser bar and installed app bar. */
export const THEME_COLOR = BRAND_ORANGE;

/** The warm page background: also the splash screen of the installed app. */
export const BACKGROUND_COLOR = "#f7f3ef";

/** The background of the dark theme (globals.css), for the browser bar. */
export const DARK_BACKGROUND = "#191512";
