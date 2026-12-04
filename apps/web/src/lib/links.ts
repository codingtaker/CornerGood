import type { IconName } from "@/components/icon";

/*
 * Where else a listing lives on the internet, all optional (ADR-069, API
 * migration 0013). The API checks and rewrites each address as a plain link
 * to the network; the site only shows them.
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
  { label: string; icon: IconName; placeholder: string }
> = {
  website: { label: "Site web", icon: "globe", placeholder: "www.monsite.tg" },
  facebook: {
    label: "Facebook",
    icon: "facebook",
    placeholder: "facebook.com/votrepage",
  },
  instagram: {
    label: "Instagram",
    icon: "instagram",
    placeholder: "@votrecompte",
  },
  tiktok: { label: "TikTok", icon: "tiktok", placeholder: "@votrecompte" },
};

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
export function shortLink(kind: LinkKind, url: string): string {
  try {
    const { hostname, pathname } = new URL(url);
    const path = pathname.replace(/\/+$/, "");
    if (kind === "website") return hostname.replace(/^www\./, "") + path;
    const account = path.replace(/^\/@?/, "");
    // Facebook pages by number (profile.php?id=…) have no readable name.
    if (!account || account.includes("/") || account.endsWith(".php")) {
      return LINK_FIELDS[kind].label;
    }
    return `@${account}`;
  } catch {
    return LINK_FIELDS[kind].label;
  }
}
