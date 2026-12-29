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
