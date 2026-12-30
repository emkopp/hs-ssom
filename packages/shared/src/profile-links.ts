// A person's links to their pages on other sites (docs/specs/023-account-and-navigation,
// plan-parts-2-and-3.md "What a link may be", FR-013, FR-014). The page and the service use
// the same rules.
import { z } from 'zod';

export const LINK_SERVICES = ['facebook', 'x', 'linkedin', 'instagram'] as const;
export type LinkService = (typeof LINK_SERVICES)[number];

export const LINK_NAMES: Record<LinkService, string> = {
  facebook: 'Facebook',
  x: 'X (Twitter)',
  linkedin: 'LinkedIn',
  instagram: 'Instagram',
};

/** The longest address, both as typed (with "https://") and as kept. */
export const LINK_MAX_LENGTH = 200;

/** Paths of the sites themselves, which are nobody's page. */
const SITE_PAGES: Record<'facebook' | 'x' | 'instagram', ReadonlySet<string>> = {
  facebook: new Set(
    (
      'events friends gaming groups help home login logout marketplace me messages ' +
      'notifications pages people photo photos policies privacy profile public recover reel ' +
      'reels reg search settings share sharer signup stories video videos watch'
    ).split(' '),
  ),
  x: new Set(
    (
      'about account compose explore hashtag help home i intent login logout messages ' +
      'notifications privacy search settings share signup tos'
    ).split(' '),
  ),
  instagram: new Set(
    (
      'about accounts api developer direct emails explore home legal login p privacy reel ' +
      'reels settings share signup stories tv web'
    ).split(' '),
  ),
};

const HOSTS: Record<LinkService, RegExp> = {
  facebook: /^(((www|m|web)\.)?facebook\.com|fb\.com)$/,
  x: /^((www|mobile)\.)?(x|twitter)\.com$/,
  // Also a country's own two letters, such as "uk.linkedin.com".
  linkedin: /^((www|m|[a-z]{2})\.)?linkedin\.com$/,
  instagram: /^(www\.)?instagram\.com$/,
};

/** A name that is not one of the site's own pages. */
const own = (service: keyof typeof SITE_PAGES, name: string) =>
  !SITE_PAGES[service].has(name.toLowerCase()) && !name.toLowerCase().endsWith('.php');

/**
 * The part of an address that names the page, on the site's main address. It gets the path
 * and what follows "?". Everything else is left behind.
 */
const KEPT: Record<LinkService, (path: string, query: string) => string | undefined> = {
  facebook(path, query) {
    const main = 'https://www.facebook.com';
    if (path === '/profile.php') {
      const id = /(?:^|&)id=(\d{1,32})(?:&|$)/.exec(query)?.[1];
      return id ? `${main}/profile.php?id=${id}` : undefined;
    }
    // The form that the phone app gives.
    const shared = /^\/share\/([A-Za-z0-9_-]{1,64})\/?$/.exec(path)?.[1];
    if (shared) return `${main}/share/${shared}`;
    const name = /^\/([A-Za-z0-9.]{1,100})\/?$/.exec(path)?.[1];
    return name && /[A-Za-z0-9]/.test(name) && own('facebook', name)
      ? `${main}/${name}`
      : undefined;
  },
  x(path) {
    const name = /^\/([A-Za-z0-9_]{1,15})\/?$/.exec(path)?.[1];
    return name && own('x', name) ? `https://x.com/${name}` : undefined;
  },
  linkedin(path) {
    const [, kind, typed] = /^\/(in|company|school)\/([^/]+)\/?$/.exec(path) ?? [];
    if (!typed) return undefined;
    let name: string;
    try {
      name = decodeURIComponent(typed);
    } catch {
      return undefined;
    }
    // Names may be in any alphabet.
    return /^[\p{L}\p{M}\p{N}_-]{1,100}$/u.test(name)
      ? `https://www.linkedin.com/${kind}/${encodeURIComponent(name)}`
      : undefined;
  },
  instagram(path) {
    const name = /^\/([A-Za-z0-9._]{1,30})\/?$/.exec(path)?.[1];
    return name && /[A-Za-z0-9]/.test(name) && own('instagram', name)
      ? `https://www.instagram.com/${name}`
      : undefined;
  },
};

/**
 * The address as it is kept, or nothing when it is not a page of that site. An address with no
 * scheme is taken as "https://".
 */
export function linkAddress(service: LinkService, typed: string): string | undefined {
  const text = typed.trim();
  if (/[\s\\\p{Cc}]/u.test(text)) return undefined;
  // "javascript:" and "mailto:" have a scheme, and no dot before the colon.
  if (!text.includes('://') && /^[a-z][a-z0-9+-]*:/i.test(text)) return undefined;
  const full = text.includes('://') ? text : `https://${text}`;
  if (full.length > LINK_MAX_LENGTH) return undefined;
  // The site as typed: plain letters only, so no look-alike, user, password, or port.
  const [, host = '', path = '', query = ''] =
    /^https:\/\/([A-Za-z0-9.-]+)(\/[^?#]*)?(?:\?([^#]*))?(?:#.*)?$/i.exec(full) ?? [];
  if (!HOSTS[service].test(host.toLowerCase())) return undefined;
  const kept = KEPT[service](path, query);
  return kept && kept.length <= LINK_MAX_LENGTH ? kept : undefined;
}

const address = z.string().min(1).max(LINK_MAX_LENGTH);

/** The links that are kept. One that a person has not given is left out. */
export const profileLinksSchema = z.strictObject({
  facebook: address.optional(),
  x: address.optional(),
  linkedin: address.optional(),
  instagram: address.optional(),
});

/** 0 while no link has ever been saved. It goes up only when links change. */
const linksVersion = z.number().int().min(0);

/** A person's own links, with who may see them. */
export const ownLinksSchema = z.strictObject({
  links: profileLinksSchema,
  private: z.boolean(),
  version: linksVersion,
});

/** In a support view: only links that are not private, and nothing that tells the choice. */
export const viewedLinksSchema = z.strictObject({ links: profileLinksSchema });

/** The answer of "GET /api/me/links": "private" is there only for the person themselves. */
export const linksAnswerSchema = z.union([ownLinksSchema, viewedLinksSchema]);

/** Longer than a link may be, so that a long one is refused with the reason. */
const typedAddress = z.string().max(2048);

/**
 * What saving sends: the four fields as typed, where an empty or missing one removes that
 * link; and "private" and "version" as the page showed them.
 */
export const saveLinksSchema = z.strictObject({
  links: z.strictObject({
    facebook: typedAddress.optional(),
    x: typedAddress.optional(),
    linkedin: typedAddress.optional(),
    instagram: typedAddress.optional(),
  }),
  private: z.boolean(),
  version: linksVersion,
});

export const setLinksPrivateSchema = z.strictObject({ private: z.boolean() });

export const linkServiceSchema = z.enum(LINK_SERVICES);

export type ProfileLinks = z.infer<typeof profileLinksSchema>;
export type OwnLinks = z.infer<typeof ownLinksSchema>;
export type LinksAnswer = z.infer<typeof linksAnswerSchema>;
export type SaveLinks = z.infer<typeof saveLinksSchema>;
