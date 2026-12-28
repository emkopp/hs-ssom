# Verification: Fast Tracks and an Architecture Page

## Trial of the guide for adding a fast track (T011, SC-009), 2026-12-27

A trial fast track was added by following
[the guide](../../../apps/web/src/features/fast-tracks/README.md): **1 new folder** (one page file) and **1 new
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

## The diagrams against the infrastructure (T018, FR-019, FR-020), 2026-12-27

Both models, the guide, and `system-design.svg` were compared with [infra/](../../../infra/) and, for what the
infrastructure cannot show, with the service's code.

**Compared and unchanged**: the addresses and regions, the 60-minute tokens, the limit of 20 requests a second with
bursts of 40, the 5-minute signed links, the 10 MB file limit, the 5-minute page check, the USD 5 budget, the alarms in
the whole-site model, and every part and number of the analytics model (run times, retries, how long data is kept, the
100 MB query limit, the six saved queries, the two tables and six views).

**Differences, now corrected**:

| Where | Was | Now |
|-------|-----|-----|
| Model, guide, and picture | No line from the People function to Cognito | Added: it can connect an Amazon sign-in to an account |
| Model: description, and guide | Production "not set up yet" | Production has run since 2026-12-27 |
| Model: Owner | "Approves each release" | An agent may approve a release to dev |
| Model: course files, and picture | "PDF and Word" | "PDF, Word, pictures" |
| Model: two pattern checks | Said what was to be confirmed | Say what is true: each function has reserved concurrency; production is a second copy |
| Guide | 9 alarms | 10 alarms |
| Guide, step 7 | People and Admin update the People table | So does class deletion |
| Guide, step 9 | Course files | Course files and pictures |
| Picture | No class deletion function; four functions | Added, with its arrows; five functions |

The document pages were rebuilt with the `cloud-reference-architecture` skill, and its check reports no layout issues for
both. A search of `docs/architecture/` found no account number, resource identifier, or email address.

## Size of the new web files (T025, VIII.3), 2026-12-27

From `npm run build`, pull request 2:

| File | Size | Fetched |
|------|------|---------|
| The Architecture page's script, with its diagrams, patterns, and steps | 66 kB (21 kB compressed) | Only when the page is opened |
| Its style | 5 kB (1 kB compressed) | Only when the page is opened |

Under the 1 MB of [plan.md](plan.md#cost-impact), so the cost note stands. No AWS resource, log, metric, or alarm
changed, and nothing under `infra/` did.

## Checks on the owner's computer (pull request 2)

`npm run check`, `npm test`, `npm run build`, and `npm run test:browser` passed. The addition to the member journey in
`tests/e2e/member.spec.ts` (T024) passes lint and types; it runs on dev in the release, and has not run yet.
