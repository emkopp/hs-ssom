# Implementation Plan: School Branding

**Branch**: `003-site-branding` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

## Summary

Give the existing site the school's brand and turn the welcome page into a simple home page.
The work is plain style files and a shared page frame in the web app, two self-hosted fonts,
the logo files, and a style for the sign-in pages in OpenTofu. No API, data, or behavior
change. The owner approved the [home page text](contracts/home-page.md) and
[ADR 0018](../../docs/adr/0018-site-styling.md) on 2026-12-05.

## Technical Context

**Language/Version**: TypeScript 6.0.3 (strict), React 19, CSS; OpenTofu 1.13

**Primary Dependencies**: existing web app (Vite 8, TanStack Router and Query). New: two
font packages, and `@axe-core/playwright` for tests only
([research](research.md#r2-fonts))

**Storage**: N/A (no data change)

**Testing**: Vitest (web and unit), Playwright against dev after release

**Target Platform**: current desktop and mobile browsers; dev only

**Project Type**: web application in the existing monorepo

**Performance Goals**: first visit to the home page at most 500 KB, text within 2 seconds

**Constraints**: Content Security Policy unchanged; no requests to other companies; WCAG 2.2
AA; usable from 320 px wide; cost before credits within USD 1 a month for the project

**Scale/Scope**: four page layouts and the sign-in pages' style

## Constitution Check

| Rule | Result |
|------|--------|
| I. Cost | Pass: a few small files; [cost impact](#cost-impact). No billable resource added |
| II. Infrastructure as code | Pass: sign-in style in OpenTofu; no console design; agents only plan and read |
| III. Fixed stack | Pass: no new framework, database, or managed service. New packages are font files and a test tool, recorded in [ADR 0018](../../docs/adr/0018-site-styling.md) |
| IV. DynamoDB | Pass: no change |
| V. Scalability and resilience | Pass: static files; existing alarms cover the home and sign-in pages |
| VI. Security | Pass: policy not loosened; no new input; nothing secret |
| VII. Testing | Pass: tests first; contract and integration tests unaffected |
| VIII. Workflow | Pass: the owner approved the home page text on 2026-12-05 |
| IX. Plan contents | Pass: all ten sections below |

Re-checked after design: unchanged.

**Update 2026-12-05**: the dev plan showed that adding the image files replaces the sign-in
style (U1). The owner accepted that, and chose to release changes A and B together first
(pull request #22), with change C after.

New conventions (VIII.7): *design tokens* are named colors and sizes that all styles use. A
*variable font* holds every weight in one file; `woff2` is its compressed web format. *OFL*
is a license that allows using and bundling a font. *axe* is a tool that scans a page for
common accessibility faults.

## Project Structure

```text
specs/003-site-branding/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/brand.md, contracts/home-page.md
└── tasks.md            # made by /speckit-tasks

apps/web/
├── public/             # favicon.svg, font licenses
├── src/
│   ├── styles/         # tokens.css, base.css, page styles
│   ├── assets/         # logo files
│   ├── ui/             # page frame (header, main, footer), tab title
│   ├── routes/         # restyled pages; new home page content
│   └── features/notes/ # restyled notes page
└── tests/
scripts/publish-web.ts  # file types for svg and woff2
infra/modules/auth/     # sign-in style: settings and assets
tests/e2e/              # updated headings; brand checks
docs/design/            # settled brand style, moved out of "wip"
docs/adr/0018-site-styling.md
```

**Structure Decision**: the existing monorepo; changes stay in the web app, one script, one
module, tests, and documents.

## Delivery

| Change | Story | Holds |
|--------|-------|-------|
| A | US1 | Tokens, fonts, logo, page frame, home page, tab titles and icon, publishing types, brand checks |
| B | US2 | Notes page |
| C | US3 | Not-found, callback, waiting and failure screens; sign-in style; brand documentation |

Each is its own pull request and approved release.

## Access patterns

None new ([spec](spec.md#access-patterns)).

## Data model (keys, GSIs)

None: no table or key changes ([data-model.md](data-model.md)).

## API contract

None changed. Page behavior and names: [contracts/brand.md](contracts/brand.md).

## Infra changes (OpenTofu modules touched)

- **`infra/modules/auth`**: `aws_cognito_managed_login_branding` changes from Cognito's
  default look to `settings` and `asset` blocks, with the image files kept in the module.
- No other module changes. The Content Security Policy stays as it is.

## IAM changes

None expected: the CI release role may already create and update the sign-in style (U3).

## Observability

None new: the page checker and the `landing` and `auth-pages` alarms already load the home
and sign-in pages. The release's browser tests gain the brand checks.

## Cost impact

| Item | Idle | Light load |
|------|------|-----------|
| Fonts and images stored in S3 (under 1 MB) | Under USD 0.01 | Under USD 0.01 |
| Extra data sent by CloudFront (about 100 KB per first visit) | USD 0 | Within the first feature's CloudFront estimate |
| Sign-in page style | USD 0 | USD 0 |
| **Added** | **About USD 0** | **About USD 0** |

The project total stays within USD 1 a month before credits. No paid font, image, or design
service. No pricing page was newly read for this plan.

## Scaling limits and failure modes

Lambda concurrency, DynamoDB throttling, and cold starts are unchanged: no request path to
them is added.

| Failure | Effect | Handling |
|---------|--------|----------|
| A font does not load | Fallback font | Text shows at once either way |
| The policy blocks a style or file | Unstyled part of a page | No inline or `data:` files; tests; owner check |
| Sign-in style replaced during the release (U1) | Sign-in and sign-up pages do not work for a short time | Accepted by the owner, 2026-12-05 |
| Sign-in style rejected by Cognito after the old one is deleted | The release fails at apply; sign-in pages stay broken | Release a corrected style, or a revert |
| Sign-in style change breaks the sign-in form | Members cannot sign in | Release browser tests sign in; revert |
| Changed headings or names break release tests | Release marked failed after publishing | Tests change in the same pull request |

## Test strategy

- **Unit and web (Vitest)**, written first: page frame, headings, tab titles, home page
  sections and actions for signed-in and signed-out visitors; notes states; contrast of the
  token pairs; no inline files in the build; publishing file types; sign-in colors match the
  tokens.
- **Checks**: `npm run check`, `npm test`, `npm run build`, `npm run infra:check`; for change
  C, a read-only dev plan.
- **After release (Playwright)**: the existing journey; an accessibility scan; 320 px width;
  page weight; no requests elsewhere.
- **Owner**: [quickstart.md](quickstart.md).
- Integration and contract tests are unchanged: no data access or API change.

## Rollback

Revert the pull request and approve the release. The web files are rebuilt from source. For
change C, reverting returns the sign-in pages to Cognito's default look; removing the image
files may replace the style again.

## Unproven items

| ID | Item | Check | Fallback |
|----|------|-------|----------|
| U1 | The sign-in style changes in place, both ways | Read-only dev plan for change C | If it would be replaced, ask the owner: sign-in pages may be unavailable briefly |
| U2 | Partly stated settings do not show as changes in every later plan | Plan after change C's release | State the full settings |
| U3 | CI needs no new permission | Release of change C | Add the named action through bootstrap |
| U4 | The logo and colors look right on the sign-in pages, and the release tests still sign in | Release of change C; owner check | Adjust settings; revert |

If a check fails and its fallback would change the design, ask first (VIII.6).

## Complexity Tracking

No violations.
