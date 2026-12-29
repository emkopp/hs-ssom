# Verification: Installable App

## Part 1: installing

Built on 2026-12-28 (T001 to T005). Not released or accepted.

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

### Not checked

- The pull request's `gate` check.
- What CloudFront really sends on dev (T007).
- Real phones: the icon, the bars, the notch and home bar, signing in inside the app, and the steps in the note (T008).
- Safari, Firefox, and screen readers: the browser tests use Chromium.
