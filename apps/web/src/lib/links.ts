import type { IconName } from "@/components/icon";

/*
 * Where else a listing lives on the internet, all optional (API migration
 * 0013). The API checks and rewrites each address as a plain https link to
 * the network; the site only shows them.
 */

export const LINK_KINDS = [
  "website",
  "facebook",
  "instagram",
  "tiktok",
] as const;
export type LinkKind = (typeof LINK_KINDS)[number];
export type ListingLinks = Partial<Record<LinkKind, string>>;

export const LINK_FIELDS: Record<
  LinkKind,
  {
    label: string;
    labelEn: string;
    icon: IconName;
    placeholder: string;
    placeholderEn: string;
  }
> = {
  website: {
    label: "Site web",
    labelEn: "Website",
    icon: "globe",
    placeholder: "www.monsite.tg",
    placeholderEn: "www.mysite.tg",
  },
  facebook: {
    label: "Facebook",
    labelEn: "Facebook",
    icon: "facebook",
    placeholder: "facebook.com/votrepage",
    placeholderEn: "facebook.com/yourpage",
  },
  instagram: {
    label: "Instagram",
    labelEn: "Instagram",
    icon: "instagram",
    placeholder: "@votrecompte",
    placeholderEn: "@youraccount",
  },
  tiktok: {
    label: "TikTok",
    labelEn: "TikTok",
    icon: "tiktok",
    placeholder: "@votrecompte",
    placeholderEn: "@youraccount",
  },
};

/** The name of a kind of link, in the language. */
export function linkLabel(kind: LinkKind, lang: "fr" | "en" = "fr"): string {
  return lang === "en" ? LINK_FIELDS[kind].labelEn : LINK_FIELDS[kind].label;
}

/** The links present, in a steady order. */
export function presentLinks(
  links: ListingLinks | null | undefined,
): { kind: LinkKind; url: string }[] {
  return LINK_KINDS.flatMap((kind) =>
    links?.[kind] ? [{ kind, url: links[kind] as string }] : [],
  );
}

/**
 * A short text for a link: the account name on a network ("@salon_ama"),
 * the domain and path of a website ("salon-ama.tg/tarifs").
 */
export function shortLink(
  kind: LinkKind,
  url: string,
  lang: "fr" | "en" = "fr",
): string {
  try {
    const { hostname, pathname } = new URL(url);
    const path = pathname.replace(/\/+$/, "");
    if (kind === "website") return hostname.replace(/^www\./, "") + path;
    const account = path.replace(/^\/@?/, "");
    // Facebook pages by number (profile.php?id=…) have no readable name.
    if (!account || account.includes("/") || account.endsWith(".php")) {
      return linkLabel(kind, lang);
    }
    return `@${account}`;
  } catch {
    return linkLabel(kind, lang);
  }
}
