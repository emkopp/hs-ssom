// What a link may be, and the shapes of links and pictures
// (docs/specs/023-account-and-navigation, FR-014, SC-007, plan "What a link may be").
import {
  linkAddress,
  linksAnswerSchema,
  meSchema,
  PROFILE_PICTURE_MAX_BYTES,
  PROFILE_PICTURE_MAX_SIDE,
  storedPictureSize,
  type LinkService,
} from '@hs-ssom/shared';
import { describe, expect, it } from 'vitest';
import { jpeg } from '../support/jpeg.ts';

const right: [LinkService, string, string][] = [
  ['facebook', 'https://www.facebook.com/made.up', 'https://www.facebook.com/made.up'],
  ['facebook', 'facebook.com/madeup/', 'https://www.facebook.com/madeup'],
  ['facebook', ' HTTPS://M.Facebook.com/MadeUp ', 'https://www.facebook.com/MadeUp'],
  ['facebook', 'web.facebook.com/madeup?ref=x#top', 'https://www.facebook.com/madeup'],
  ['facebook', 'fb.com/madeup', 'https://www.facebook.com/madeup'],
  [
    'facebook',
    'https://www.facebook.com/profile.php?id=1000123&sk=about',
    'https://www.facebook.com/profile.php?id=1000123',
  ],
  [
    'facebook',
    'https://www.facebook.com/share/1AbC-d_2/?mibextid=abc',
    'https://www.facebook.com/share/1AbC-d_2',
  ],
  ['x', 'https://x.com/made_up', 'https://x.com/made_up'],
  ['x', 'twitter.com/made_up?s=21', 'https://x.com/made_up'],
  ['x', 'mobile.twitter.com/made_up', 'https://x.com/made_up'],
  ['x', 'www.x.com/made_up/', 'https://x.com/made_up'],
  ['linkedin', 'linkedin.com/in/made-up', 'https://www.linkedin.com/in/made-up'],
  [
    'linkedin',
    'https://uk.linkedin.com/in/made-up?utm_source=share',
    'https://www.linkedin.com/in/made-up',
  ],
  ['linkedin', 'm.linkedin.com/company/made-up/', 'https://www.linkedin.com/company/made-up'],
  ['linkedin', 'www.linkedin.com/school/made-up', 'https://www.linkedin.com/school/made-up'],
  ['linkedin', 'linkedin.com/in/josé', 'https://www.linkedin.com/in/jos%C3%A9'],
  [
    'instagram',
    'https://www.instagram.com/made.up_1/?igsh=abc',
    'https://www.instagram.com/made.up_1',
  ],
  ['instagram', 'instagram.com/madeup', 'https://www.instagram.com/madeup'],
];

const wrong: [LinkService, string][] = [
  // Not https, or something that would run.
  ['x', 'http://x.com/madeup'],
  ['x', 'javascript:alert(1)'],
  ['x', 'JavaScript://x.com/%0Aalert(1)'],
  ['x', 'mailto:a@x.com'],
  ['x', 'data:text/html,x'],
  ['x', '//x.com/madeup'],
  ['x', 'https:/x.com/madeup'],
  ['x', 'ftp://x.com/madeup'],
  // Other sites, and look-alikes.
  ['facebook', 'https://example.com/madeup'],
  ['facebook', 'https://facebook.com.example/madeup'],
  ['facebook', 'https://notfacebook.com/madeup'],
  ['facebook', 'https://login.facebook.com/madeup'],
  ['facebook', 'https://facebook.com./madeup'],
  ['x', 'x.com@example.com/madeup'],
  ['x', 'https://x.com:password@example.com/madeup'],
  ['x', 'https://user@x.com/madeup'],
  ['x', 'https://x.com:443/madeup'],
  ['x', 'x.com:8080/madeup'],
  ['x', 'https://x.com\\@example.com/madeup'],
  ['x', 'https://example.com\\x.com/madeup'],
  ['x', 'https://%78.com/madeup'],
  ['facebook', 'facebook.com/..'],
  ['facebook', 'facebook.com/madeup/..'],
  ['instagram', 'instagram.com/.'],
  // Letters of other alphabets.
  ['x', 'https://х.com/madeup'],
  ['instagram', 'https://іnstagram.com/madeup'],
  ['facebook', 'https://faceboоk.com/madeup'],
  // One site's address in another's field.
  ['x', 'https://facebook.com/madeup'],
  ['facebook', 'https://x.com/madeup'],
  // The sites' own pages.
  ['facebook', 'facebook.com'],
  ['facebook', 'facebook.com/home'],
  ['facebook', 'facebook.com/Login.php'],
  ['facebook', 'facebook.com/profile.php'],
  ['facebook', 'facebook.com/profile.php?id=abc'],
  ['facebook', 'facebook.com/madeup/posts/1'],
  ['facebook', 'facebook.com/share/p/abc'],
  ['x', 'x.com/home'],
  ['x', 'x.com/Settings'],
  ['x', 'x.com/a_name_that_is_long'],
  ['x', 'x.com/madeup/status/1'],
  ['linkedin', 'linkedin.com/feed'],
  ['linkedin', 'linkedin.com/in/'],
  ['linkedin', 'linkedin.com/in/a%2Fb'],
  ['linkedin', 'linkedin.com/in/%'],
  ['linkedin', 'linkedin.com/posts/made-up'],
  ['instagram', 'instagram.com/explore'],
  ['instagram', 'instagram.com/p/abc'],
  // Not an address, or too long.
  ['x', ''],
  ['x', 'madeup'],
  ['x', '@madeup'],
  ['x', 'x.com/made up'],
  ['linkedin', `linkedin.com/in/${'a'.repeat(200)}`],
  ['linkedin', `linkedin.com/in/${'é'.repeat(60)}`],
];

describe('what a link may be', () => {
  it.each(right)('%s: keeps %s as %s', (service, typed, kept) => {
    expect(linkAddress(service, typed)).toBe(kept);
    // What is kept is kept again as it is.
    expect(linkAddress(service, kept)).toBe(kept);
  });

  it.each(wrong)('%s: refuses %j', (service, typed) => {
    expect(linkAddress(service, typed)).toBeUndefined();
  });
});

describe('the answers', () => {
  const me = { name: null, status: 'none', roles: [], abilities: [], placements: [] };

  it('accept someone without a picture as before', () => {
    expect(meSchema.parse(me)).toEqual(me);
    expect(meSchema.safeParse({ ...me, picture: { url: 'x' } }).success).toBe(true);
    expect(meSchema.safeParse({ ...me, picture: null }).success).toBe(false);
  });

  it('tell the choice only to the person themselves', () => {
    expect(linksAnswerSchema.safeParse({ links: {} }).success).toBe(true);
    expect(linksAnswerSchema.safeParse({ links: {}, private: true, version: 0 }).success).toBe(
      true,
    );
    expect(linksAnswerSchema.safeParse({ links: {}, private: true }).success).toBe(false);
  });
});

describe('the limits of a profile picture', () => {
  const limits = { maxBytes: PROFILE_PICTURE_MAX_BYTES, maxSide: PROFILE_PICTURE_MAX_SIDE };

  it('are narrower than those of course pictures, which stay', () => {
    const large = jpeg({ width: 257, height: 257 });
    expect(storedPictureSize(large, limits)).toBeUndefined();
    expect(storedPictureSize(large)).toEqual({ width: 257, height: 257 });
    expect(storedPictureSize(jpeg({ width: 256, height: 256 }), limits)).toEqual({
      width: 256,
      height: 256,
    });
  });
});
