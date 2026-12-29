# Verification: Installable App

## Part 1: installing

Built and released to dev on 2026-12-28 (T001 to T007). Not accepted: the owner's tries on real phones (T008) are open.

### Proof on the developer's computer (Windows, 2026-12-28)

| Command | Result |
|---------|--------|
| `npm run check` | Passed: formatting, lint, and types |
| `npm test` | 106 files, 4691 tests passed |
| `npm run build` | Passed. The built site holds the manifest and the four icons |
| `npm run test:browser` | 124 tests passed, with `install.spec.ts` and the present tests of the home page, the fast tracks, and courses |

The icons, made with `npm run icons`, were looked at: the dove is whole in each, and the maskable one has its margins. The
four files are about 51 KB together.

The note, and **Load again** by the sign-in, page, and book messages, were looked at on the local test site at 320, 390, and
1280 px wide. No picture was kept.

### Cost

No AWS resource, log, or alarm changed: nothing under `infra/`, `apps/api/`, `packages/`, or `.github/` differs, and nothing
in `apps/web/src/auth/`. No library was added. The cost stays as in [plan.md](plan.md#cost-impact), about USD 0.

### Existing tests that changed

One check was narrowed, as planned. None was removed.

| Test file | Change to what was there |
|-----------|--------------------------|
| `home.test.tsx` | "when sign-in is not available": every button was off. Now every button except **Load again** is off, and that one is on |
| `didache.test.tsx` | The "Your progress" paragraph has the new sentence |
| `delivery.test.ts` | Two more rows in each of two tables |
| `tests/browser/data.ts` | The text's ID is exported, as `TEXT_ID`, for the new browser test |
| `tests/browser/server.ts` | Two more file types |

`auth`, `fast-tracks`, `irenaeus`, and `account.test.tsx` only gained checks, with a helper in `support.ts`.

### Release to dev (T006, T007)

| What | Result |
|------|--------|
| Pull request 113 | `gate` passed. Merged as `5fb44f43e0cfc913c31813903619dd5a92495ea3` |
| Release to dev | Run 52415020604, with the fast marker: success |
| Plan | "No changes", so no new resource, log, or alarm |
| File types that dev serves | All correct, as reported after the release (SC-004) |

This release has the iPhone steps without "Leave Open as Web App on", which the owner approved afterward.

### Not checked

- The end-to-end tests: the fast marker skips them.
- Real phones: the icon, the bars, the notch and home bar, signing in inside the app, and the steps in the note (T008).
- Safari, Firefox, and screen readers: the browser tests use Chromium.

## Part 2: staying signed in

Built and released to dev on 2026-12-28 (T009 to T015). Not accepted. The owner looked at it on dev and asked for a page
after signing in instead of the box before it ([spec.md](spec.md#clarifications)). This record is about what was
released, with the box. The owner's tries (T016) wait for the change.

### Proof on the developer's computer (Windows, 2026-12-28)

| Command | Result |
|---------|--------|
| `npm run check` | Passed: formatting, lint, and types, the end-to-end tests among them |
| `npm test` | 107 files, 4778 tests passed. `auth.test.tsx` is not edited |
| `npm run build` | Passed |
| `npm run test:browser` | 130 tests passed. The 6 new ones also passed 5 times in a row |

New tests are in `kept-sign-in.test.tsx` and `tests/browser/kept-sign-in.spec.ts`, with additions to `home`, `account`,
and `privacy.test.tsx`. The home page, its two states of a kept sign-in, the expired and signed-out pages, and Your account
were looked at on the local test site at 320, 390, and 1280 px wide. No picture was kept.

### Cost

Nothing under `infra/` changed, nor the security policy, `package.json`, or the lock file. About USD 0.

### Existing tests that changed

Only for the header, as planned. None was removed or loosened.

| Test file | Change to what was there |
|-----------|--------------------------|
| `home.test.tsx` | "offers a visitor "Sign up" first": no button in the banner, and two main buttons, not three. "offers a visitor only "Sign in"": one **Sign in**, none in the banner. After each test, `localStorage` is cleared too |
| `tests/e2e/member.spec.ts`, `notes.spec.ts` | After signing out, **Sign in** is looked for in the headline panel. `member.spec.ts` has one new step |

### Release to dev (T014, T015)

| What | Result |
|------|--------|
| Pull request 115 | `gate` passed. Merged as `893f9bf76efa0b716f652919111b8a48156805b4` |
| Release to dev | Run 52425284915, in full: success |
| End-to-end tests | 9 passed, 1 skipped because notes are hidden. The new step in `member.spec.ts` shows that the real sign-in service refuses a revoked code |
| Plan | "No changes", so no new resource, log, or alarm |

### Not checked

- Real Cognito's answer to a token that is too old (try 10).
- Real phones, Safari, Firefox, and screen readers: the browser tests use Chromium.

## The question after signing in

Built (T017 to T019), reviewed, and merged without a marker as pull request 116 (6f63ca5). Released to dev in full on
2026-12-28, run 52446348545: every job passed, the plan showed "No changes", and 9 end-to-end tests passed, with 1 skipped
because notes are hidden. The owner then wrote: "all of the devices worked".

### Proof on the developer's computer (Windows, 2026-12-28)

| Command | Result |
|---------|--------|
| `npm run check` | Passed: formatting, lint, and types, the end-to-end tests among them |
| `npm test` | 107 files, 4790 tests passed |
| `npm run build` | Passed |
| `npm run test:browser` | 130 tests passed |

The question, also with its message, the home page, and the states with **Sign in again** were looked at on the local test
site at 320, 390, and 1280 px wide. No picture was kept.

`kept.ts` is not edited. Nothing under `infra/` changed, nor the security policy, `package.json`, or the lock file. About
USD 0.

### Tests changed or removed

As [plan.md](plan.md#tests-that-change) lists. Every removed check was about the box before signing in, or about passing
its tick through a sign-in, both of which the owner had removed.

| Test file | Changed | Removed |
|-----------|---------|---------|
| `auth.test.tsx` | Five tests that arrive on a page answer **Not now** first (three of them rows of one test). An account that cannot be read is said at `/signed-in`, not `/account` | None |
| `landing.test.tsx` | Two tests answer **Not now** first | None |
| `frame.test.tsx` | A row for `/signed-in` | None |
| `home.test.tsx` | The two header tests are as before pull request 115. The kept sign-in tests have no box, and no header button while checking or unreachable | The three tests of the box before signing in; one new test says there is none |
| `kept-sign-in.test.tsx` | A sign-in is kept with `setKept`. The address test is about connecting Amazon. A replaced sign-in is one case. No box by any message | The four tests of a choice that travelled: from the sign-up page, **Sign in again**, the notes page, and **Try again** |
| `privacy.test.tsx` | The two phrases of the privacy point | None |
| `tests/browser/kept-sign-in.spec.ts` | No box by a message | "offers the box before the buttons", replaced by the question by keyboard |
| `tests/e2e/sign-in.ts`, `member.spec.ts` | Sign-in answers the question, **Not now** unless told **Yes**. The kept step answers **Yes** instead of ticking | None |

**Found in the review and fixed**: a second person who finished signing in over a first one's working sign-in could be shown the
first one's account. What was read is now dropped at that moment, with two tests that failed before.

**Also fixed**: a token renewal for the first person that was answered after the second had signed in wrote the first
one's tokens back into the tab, so a reload signed in as them. The late answer now puts back the present tokens, and a
finished sign-in writes its own again; nothing waits for the old renewal. Four of the new tests failed before. With the
fix: `npm run check`, `npm test` (107 files, 4800 tests), `npm run build`, and `npm run test:browser` (130 tests) passed.

**Also fixed**: connecting Amazon with a kept sign-in could clear the tab while the old token was being revoked. The revoke now comes after the tab has changed over (`npm test`: 107 files, 4803 tests; browser sign-in tests passed).

### Not checked

- What happens 7 days after signing in (try 10), and whether a password reset ends a kept sign-in (try 11).
- Safari on a computer, Firefox, and screen readers.
