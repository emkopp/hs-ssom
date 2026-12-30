// The public privacy page and the link to it (docs/specs/006-amazon-sign-in/spec.md FR-017,
// FR-018; contracts/pages-and-text.md "Privacy page"). What differs between dev and production
// is in docs/specs/015-open-sign-up/spec.md "Wording": the owner approved it letter for letter.
import { createMemoryHistory } from '@tanstack/react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, createQueryClient } from '../src/app.tsx';
import { createAppRouter } from '../src/routes/router.tsx';
import { config, json, me, signedIn } from './support.ts';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) => json(String(input).includes('/api/me') ? me() : config)),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
  document.title = '';
});

function open(path: string) {
  const navigate = vi.fn();
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }), { navigate });
  render(<App router={router} queryClient={createQueryClient()} />);
  return { navigate };
}

describe('the privacy page', () => {
  it('can be read without signing in', async () => {
    const { navigate } = open('/privacy');

    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy' })).toBeTruthy();
    await vi.waitFor(() => expect(document.title).toBe('Privacy · HS-SSOM'));
    // Nothing sends the reader to the sign-in pages.
    expect(navigate).not.toHaveBeenCalled();
  });

  it('says what is collected, why, who can see it, and what can be done', async () => {
    open('/privacy');
    const main = await screen.findByRole('main');

    for (const name of [
      'What we collect',
      'What we use it for',
      'Who can see it',
      'Your choices',
    ]) {
      expect(await within(main).findByRole('heading', { level: 2, name })).toBeTruthy();
    }
    // What Amazon is asked for must be stated (FR-018).
    expect(main.textContent).toContain('Continue with Amazon');
    expect(main.textContent).toContain('We ask Amazon for nothing else');
    // Playing a video connects the reader to YouTube (spec 010 FR-030).
    expect(main.textContent).toContain(
      'Nothing is sent to YouTube until you press Play. Then YouTube receives your network ' +
        'address and the name of this website, and may store information on your device.',
    );
    // Bible links, and the choice of Bible site (spec 016 FR-023).
    for (const words of [
      'Some pages link to Bible passages on Bible Gateway or YouVersion, which belong to other ' +
        'companies. Nothing is sent to them until you open a link. Then their site opens in a ' +
        'new tab, receives your network address and the passage you chose, and may store ' +
        'information on your device. Their own privacy policies apply.',
      'If you choose which Bible site to use, the choice is kept only on your device, even ' +
        "after you sign out. It is not sent to the school. Clearing this site's data in your " +
        'browser removes it.',
      // Reading progress in the fast tracks (spec 020 FR-024).
      'When you read a fast track, this site keeps on your device the last chapter you opened, ' +
        'which chapters you marked as read or unmarked, and when. It is kept with your ' +
        "account's ID, not your name, even after you sign out. It is not sent to the school. " +
        'Someone else who uses the same browser could find it with some technical skill. ' +
        "Clearing this site's data in your browser removes it.",
    ]) {
      expect(main.textContent).toContain(words);
    }
    // Saved notes are kept, and said to be (spec 011).
    for (const words of [
      'If you teach, the course material you add.',
      'Notes you saved here before 2027, when the site still had notes. We keep them, but the ' +
        'site no longer shows them.',
      'to decide what you may see, to show you your courses and what you completed, to show who ' +
        'you are, and to keep the site working.',
      'to help with a problem. Each visit is recorded.',
      'Other members cannot see your details. No one can see saved notes on the site.',
    ]) {
      expect(main.textContent).toContain(words);
    }
    // Keeping a sign-in on a device (spec 021, "Wording", part 2), last in "Who can see it".
    const list = within(main).getByRole('heading', {
      level: 2,
      name: 'Who can see it',
    }).nextElementSibling!;
    expect(list.lastElementChild?.textContent?.replace(/\s+/g, ' ')).toBe(
      'If you choose to stay signed in on this device, this site keeps on your device a code that ' +
        'signs you in. It stops working 7 days after you signed in. Until then, anyone who can ' +
        'use that browser or app can use your account. Signing out removes it, and so does ' +
        'clearing this site’s data. If you do not, this site removes your sign-in when you close ' +
        'the tab. For up to an hour after you signed in, someone using the same browser may ' +
        'still get in without your password, unless you sign out.',
    );
    expect(main.textContent).not.toMatch(/your notes/i);
    expect(main.textContent).toContain('Last updated: 30 December 2026');
  });
});

/** The words of the whole page, in order, for one copy of the site, or for neither. */
function wholePage(environment?: 'dev' | 'prod'): string[] {
  const dev = environment === 'dev';
  const opening = {
    dev: ' It is a trial site used by a small group of testers.',
    prod: " It is for the school's students and staff, and for people who ask to join.",
  };
  return [
    'This website belongs to Holy Spirit Supernatural School of Ministry.' +
      (environment ? opening[environment] : ''),
    'What we collect',
    'Your name and email address.',
    'If you sign up with a password, the password. It is stored scrambled, and no one at the ' +
      'school can read it.',
    'If you choose Continue with Amazon, your name, your email address, and an ID that lets us ' +
      'recognize your Amazon account. We ask Amazon for nothing else, and we never see your ' +
      'Amazon password.',
    'If you teach, the course material you add.',
    'If you choose to add them, a picture of yourself, links to your pages on Facebook, X, LinkedIn, and Instagram, and whether those links are private. We keep only a small copy of the picture, without hidden details such as where it was taken.',
    ...(dev
      ? [
          'Notes you saved here before 2027, when the site still had notes. We keep them, but ' +
            'the site no longer shows them.',
        ]
      : []),
    'What the school records about your account: whether it is approved, your role, your class ' +
      'and year, the classes and semesters you completed, who changed these and when, visits by ' +
      'support staff, and when you connected Amazon.',
    'Technical records, such as when a request was made and whether it failed. They do not ' +
      'include your name or email address, and are deleted within 30 days. Amazon Web Services ' +
      'also keeps its own record of sign-in requests, with a network address and browser type. ' +
      'We cannot delete that record. If you write to info@hs-ssom.org, your message and email ' +
      'address pass through Mailgun, an outside mail service.',
    'What we use it for',
    'To let you sign in, to decide what you may see, to show you your courses and what you ' +
      'completed, to show who you are, and to keep the site working. We do not sell it, show advertising, or use it ' +
      'to track you on other websites.',
    'Who can see it',
    'School administrators and support staff can see your name, email address, and account ' +
      'details. The people who run the site for the school can also reach the stored data and ' +
      'its backups.',
    'School support staff can look at the site as you see it, to help with a problem. Each ' +
      'visit is recorded. They do not see links that are private.',
    'Your picture takes the place of your initials on this site. Today it is shown only to you, school administrators, and support staff. We will change this page before anyone else can see it.',
    'Links to your pages are private until you turn that off. While they are private, this site shows them only to you. If you turn it off, school administrators and support staff can see them too. Nothing is sent to those other sites until someone opens a link.',
    'Other members cannot see your details.' +
      (dev ? ' No one can see saved notes on the site.' : ''),
    'The site runs on Amazon Web Services in the United States, which stores the data for us.',
    'Some course pages have videos from YouTube. Nothing is sent to YouTube until you press ' +
      'Play. Then YouTube receives your network address and the name of this website, and may ' +
      "store information on your device. YouTube's own privacy policy applies.",
    'Some pages link to Bible passages on Bible Gateway or YouVersion, which belong to other ' +
      'companies. Nothing is sent to them until you open a link. Then their site opens in a new ' +
      'tab, receives your network address and the passage you chose, and may store information ' +
      'on your device. Their own privacy policies apply.',
    'If you choose which Bible site to use, the choice is kept only on your device, even after ' +
      "you sign out. It is not sent to the school. Clearing this site's data in your browser " +
      'removes it.',
    'When you read a fast track, this site keeps on your device the last chapter you opened, ' +
      'which chapters you marked as read or unmarked, and when. It is kept with your ' +
      "account's ID, not your name, even after you sign out. It is not sent to the school. " +
      'Someone else who uses the same browser could find it with some technical skill. ' +
      "Clearing this site's data in your browser removes it.",
    'If you choose to stay signed in on this device, this site keeps on your device a code that ' +
      'signs you in. It stops working 7 days after you signed in. Until then, anyone who can ' +
      'use that browser or app can use your account. Signing out removes it, and so does ' +
      'clearing this site’s data. If you do not, this site removes your sign-in when you close ' +
      'the tab. For up to an hour after you signed in, someone using the same browser may still ' +
      'get in without your password, unless you sign out.',
    'Your choices',
    'You can ask the school to correct or delete your details, also if you were never approved. ' +
      'Write to info@hs-ssom.org. We may first write to the address of your account, to check ' +
      'that the request is yours.',
    'On Your account, you can change or remove your picture and links, and make your links private again, at any time. A school administrator can remove your picture, and links that are not private. Copies that we keep to recover from mistakes are gone up to 35 days after that.',
    'We then delete your account, your picture and links, and what the school recorded about ' +
      'you within 30 days. If you ' +
      "changed something in another person's account, their history keeps an ID for yours, " +
      'without your name or address. Copies that we keep to recover from mistakes are gone up ' +
      'to 35 days after that. Course material you added stays with the school, unless you ask ' +
      'us to remove it. The site does not record who added it, so tell us which it is. We keep ' +
      'your account, or your request to join, until you ask us to delete it, also if it was ' +
      'declined or you never finished signing up.',
    'Last updated: 30 December 2026',
  ];
}

const words = async () => {
  const heading = await screen.findByRole('heading', { level: 1, name: 'Privacy' });
  return [...heading.nextElementSibling!.querySelectorAll('h2, p, li')].map((one) =>
    one.textContent?.replace(/\s+/g, ' ').trim(),
  );
};

describe('the privacy page on each copy of the site', () => {
  const answerConfig = (reply: () => Promise<Response>) =>
    vi
      .mocked(fetch)
      .mockImplementation(async (input) =>
        String(input).includes('/api/me') ? json(me()) : reply(),
      );

  it.each(['dev', 'prod'] as const)('has these words, all of them, on %s', async (environment) => {
    answerConfig(async () => json({ ...config, environment }));
    open('/privacy');
    await vi.waitFor(async () => expect(await words()).toEqual(wholePage(environment)));
  });

  it('says nothing that is true of only one while the settings load', async () => {
    answerConfig(() => new Promise<Response>(() => {}));
    open('/privacy');
    expect(await words()).toEqual(wholePage());
  });

  it.each([
    ['cannot be fetched', () => json({}, 500)],
    ['are not valid', () => json({ ...config, environment: undefined })],
  ])('says the same when the settings %s', async (_how, reply) => {
    answerConfig(async () => reply());
    open('/privacy');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await words()).toEqual(wholePage());
  });
});

describe('the contact on the privacy page', () => {
  // It must work for someone who was never approved, so it needs no sign-in (FR-008).
  it('is a link that writes to the school', async () => {
    open('/privacy');
    const link = await screen.findByRole('link', { name: 'info@hs-ssom.org' });
    expect(link.getAttribute('href')).toBe('mailto:info@hs-ssom.org');
  });
});

describe.each([
  ['a public page', '/', false],
  ['a signed-in page', '/account', true],
  ['the privacy page', '/privacy', false],
])('the footer of %s', (_, path, signIn) => {
  it('links to the privacy page', async () => {
    if (signIn) signedIn();
    open(path);

    const footer = await screen.findByRole('contentinfo');
    const link = within(footer).getByRole('link', { name: 'Privacy' });
    expect(link.getAttribute('href')).toBe('/privacy');
  });
});
