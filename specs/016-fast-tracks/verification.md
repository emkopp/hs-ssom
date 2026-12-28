# Verification: Fast Tracks and an Architecture Page

## Trial of the guide for adding a fast track (T011, SC-009), 2026-12-27

A trial fast track was added by following
[the guide](../../apps/web/src/features/fast-tracks/README.md): **1 new folder** (one page file) and **1 new
entry** in the list. No route, role, navigation, or infrastructure changed. With it, the home page's banner featured
the trial and had **All fast tracks**, the list showed both with the trial first, and the trial's page opened, all in
a browser under the real security headers. The trial was then removed and is not in the repository.

The trial first showed that three tests assumed there would only ever be one fast track. They now read the newest
entry, so that adding one changes no test.

## Size of the new web files (T013, VIII.3), 2026-12-27

From `npm run build`, pull request 1:

| File | Size | Fetched |
|------|------|---------|
| The Didache's script, with its text | 69 kB (25 kB compressed) | Only when the Didache is opened |
| The Didache's style | 8 kB (2 kB compressed) | Only when the Didache is opened |

The list, banner, and links are a few kB inside the site's main files. Each page is far under the 1 MB of
[plan.md](plan.md#cost-impact), so the cost note stands: about USD 0 a month added.

No AWS resource, log, metric, or alarm changed, and nothing under `infra/` or `.github/` did
([plan.md](plan.md#observability)).

## Checks on the owner's computer (pull request 1)

`npm run check`, `npm test`, `npm run build`, and `npm run test:browser` passed. The addition to the member journey
in `tests/e2e/member.spec.ts` (T012) passes lint and types; it runs on dev in the release, and has not run yet.
