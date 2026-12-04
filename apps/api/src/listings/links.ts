/**
 * Where else a listing lives on the internet (migration 0013, ADR-069), all
 * optional. The professional may paste a whole address or, for a network,
 * only the name of the account ("@salon.ama"): each is checked and rewritten
 * as one plain address, so the public page only ever links where it says.
 */

export const LINK_KINDS = [
  'website',
  'facebook',
  'instagram',
  'tiktok',
] as const;
export type LinkKind = (typeof LINK_KINDS)[number];
export type ListingLinks = Partial<Record<LinkKind, string>>;

const MAX_LENGTH = 300;

interface Network {
  /** Hosts the address may use, "www." and "m." included. */
  hosts: string[];
  /** The host every address is rewritten to. */
  host: string;
  /** The canonical address of an account name. */
  base: string;
  /** An account name alone, without "@". */
  handle: RegExp;
  /** TikTok writes the name after "@" in the path. */
  at?: boolean;
  example: string;
}

const NETWORKS: Record<Exclude<LinkKind, 'website'>, Network> = {
  facebook: {
    host: 'www.facebook.com',
    hosts: ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.com'],
    base: 'https://www.facebook.com/',
    handle: /^[A-Za-z0-9.]{5,50}$/,
    example: 'facebook.com/votrepage',
  },
  instagram: {
    host: 'www.instagram.com',
    hosts: ['instagram.com', 'www.instagram.com'],
    base: 'https://www.instagram.com/',
    handle: /^[A-Za-z0-9._]{1,30}$/,
    example: '@votrecompte',
  },
  tiktok: {
    host: 'www.tiktok.com',
    hosts: ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com'],
    base: 'https://www.tiktok.com/@',
    handle: /^[A-Za-z0-9._]{2,24}$/,
    at: true,
    example: '@votrecompte',
  },
};

function parse(text: string): URL | null {
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text)
    ? text
    : `https://${text}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    // No "user:password@", no port: a plain public address.
    if (url.username || url.password || url.port) return null;
    return url;
  } catch {
    return null;
  }
}

/** A website: any public address with a real domain name. */
function readWebsite(text: string): string | null {
  const url = parse(text);
  if (!url) return null;
  const host = url.hostname;
  const isIp = /^[\d.]+$/.test(host) || host.includes(':');
  if (isIp || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(host)) {
    return null;
  }
  url.hash = '';
  return url.toString();
}

/** A network page: a whole address on its site, or the account name. */
function readNetwork(network: Network, text: string): string | null {
  const name = text.replace(/^@/, '');
  // "facebook.com" alone is an address without a page, not an account name.
  const looksLikeSite = network.hosts.some((host) =>
    name.toLowerCase().startsWith(host),
  );
  if (!looksLikeSite && network.handle.test(name)) return network.base + name;

  const url = parse(text);
  if (!url || !network.hosts.includes(url.hostname.toLowerCase())) return null;
  const path = url.pathname.replace(/\/+$/, '');
  if (path === '') return null;
  if (network.at) {
    const account = /^\/@([A-Za-z0-9._]{2,24})$/.exec(path);
    return account ? network.base + account[1] : null;
  }
  // Facebook also has addresses like /profile.php?id=...: keep the query.
  return `https://${network.host}${path}${url.search}`;
}

const PROBLEMS: Record<LinkKind, string> = {
  website: 'Adresse de site invalide. Exemple : www.monsite.tg.',
  facebook: `Page Facebook invalide. Exemple : ${NETWORKS.facebook.example}.`,
  instagram: `Compte Instagram invalide. Exemple : ${NETWORKS.instagram.example}.`,
  tiktok: `Compte TikTok invalide. Exemple : ${NETWORKS.tiktok.example}.`,
};

/**
 * Reads the links sent with the details. Empty fields are left out; null when
 * none is left. A wrong one is reported under "links.<kind>".
 */
export function readLinks(
  raw: unknown,
  problems: Record<string, string>,
): ListingLinks | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    problems.links = 'Liens invalides.';
    return null;
  }
  const given = raw as Record<string, unknown>;
  const links: ListingLinks = {};
  for (const kind of LINK_KINDS) {
    const value = given[kind];
    if (value === undefined || value === null) continue;
    const text = typeof value === 'string' ? value.trim() : '';
    if (typeof value === 'string' && text === '') continue;
    const link =
      text.length > 0 && text.length <= MAX_LENGTH && !/\s/.test(text)
        ? kind === 'website'
          ? readWebsite(text)
          : readNetwork(NETWORKS[kind], text)
        : null;
    if (link && link.length <= MAX_LENGTH) links[kind] = link;
    else problems[`links.${kind}`] = PROBLEMS[kind];
  }
  return Object.keys(links).length > 0 ? links : null;
}
