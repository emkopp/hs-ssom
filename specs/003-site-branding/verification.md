# Verification: School Branding

Results and owner confirmations for this feature. No private values.

## Unproven items

| ID | Item | Result |
|----|------|--------|
| U1 | The sign-in style changes in place, both ways | **Failed** 2026-12-05: adding the image files replaces it. The owner accepted the replacement (below) |
| U2 | Partly stated settings do not show as changes in every later plan | Passed 2026-12-08: the preview plan of pull request #25 read the sign-in style and showed no change to it |
| U3 | CI needs no new permission | Passed: the release of change C succeeded (2026-12-05) |
| U4 | The logo and colors look right on the sign-in pages, and release tests still sign in | Passed: release browser tests (2026-12-05) and the owner's check (2026-12-08) |

## Success criteria

| ID | Criterion | Result |
|----|-----------|--------|
| SC-001 | School name and sign-in found within 5 seconds | Passed (owner, 2026-12-08) |
| SC-002 | No serious or critical accessibility finding; keyboard-only journey | Passed: release browser tests and the owner (2026-12-08) |
| SC-003 | No sideways scrolling at 320 px | Passed: release browser tests and the owner (2026-12-08) |
| SC-004 | First visit at most 500 KB; text within 2 seconds | Passed: 227 KB, first text after 128 ms in the release (2026-12-05) |
| SC-005 | No request to any other company | Passed: release browser tests (2026-12-05) |
| SC-006 | Sign in, add, refresh, delete, sign out passes after release | Passed: release browser tests and the owner (2026-12-08) |
| SC-007 | Owner approves the look | Passed (owner, 2026-12-08) |
| SC-008 | Cost before credits at most USD 1 for the month | No reading recorded at close |

## Local checks

### Change A: brand and home page (2026-12-05, T001-T015)

| Check | Result |
|-------|--------|
| New tests before the code | Failed as expected: tokens, build settings, page frame, publishing file types, home page |
| `npm run check` | Passed |
| `npm test` | 812 passed |
| `npm run build` | Passed. Fonts, images, and licenses are separate files; the build without the local `config.json` is 867 KB |
| `npm run infra:check` | Passed. No infrastructure file changed, so no plan was needed |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `tests/e2e/brand.spec.ts` against the build served locally with the site's security policy and a made-up sign-in configuration | 7 passed; first visit 231 KB, nothing refused by the policy, nothing requested elsewhere |
| Pictures of the home page at 1280 px and 320 px, from the same local server (used instead of `npm run dev`) | Layout as planned; no sideways scrolling |
| Text at twice its size | Found "Supernatural" running past its column; fixed. At 640 px it now wraps between words. At 320 px with doubled text, which is beyond FR-017, that word breaks across two lines; nothing is cut off |
| `tests/e2e/landing.spec.ts`, `npm run test:integration` | Not run: the first needs the released site; no data access or API changed |

Cost note: the [plan estimate](plan.md#cost-impact) stands. The stored files are under 1 MB
and no billable resource is added.

### Change B: notes page (2026-12-05, T018-T020)

| Check | Result |
|-------|--------|
| New tests before the code | Failed as expected: 6 tests for the title line, main action, save message, date and "Delete", and header "Sign out" |
| `npm run check`, `npm run build` | Passed |
| `npm test` | 821 passed |
| Notes page in a browser, from the build served locally with the site's security policy, a made-up sign-in, and made-up API answers: list, empty, list failed, delete failed, sign-in expired, at 1280 px and 320 px | No serious or critical accessibility finding, no sideways scrolling, nothing refused by the policy |
| Tab key through the list | Header link, "Sign out", "New note", "Add", each "Delete", "Load more", in that order, each with a visible outline |
| Home page brand checks, repeated | 7 passed |
| Fault found and fixed | The general style file loaded after the page style files and overrode some of their spacing, including on the home page of change A. It now loads first, and a test holds that order |
| `tests/e2e/notes.spec.ts`, including its new accessibility and narrow-screen step | Not run: needs the released site |
| `npm run infra:check`, `npm run test:integration` | Not run: no infrastructure, data access, or API changed |

Cost note: unchanged.

### Change C: other screens and sign-in pages (2026-12-05, T023-T028)

| Check | Result |
|-------|--------|
| New tests before the code | Failed as expected: 5 web tests and the 38 sign-in style tests |
| `npm run check`, `npm run build`, `npm run infra:check` | Passed |
| `npm test` | 867 passed |
| Read-only dev plan with settings and both image files | **U1 failed**: the sign-in style would be replaced (1 to add, 1 to destroy), nothing else changes |
| The same plan with the image files left out (temporary local edit, then restored) | Updated in place (1 to change), so adding an `asset` block is what forces replacement |
| Brand style moved to `docs/design/` | Done; the draft's `tokens.css` was removed, so values are set only in the app's token file |

T026 and T027 were completed once the owner accepted the replacement.

The files use only the `svg`, `title`, and `path` elements. The AWS list of allowed SVG
attributes writes `viewbox` in lowercase, while the files use `viewBox`; whether Cognito
accepts them is part of U4.

Cost note: unchanged.

## Owner confirmations

- 2026-12-08: reported that all checks for this feature pass and asked to close it. Pull
  requests #22 and #24 were merged and their releases succeeded.
- 2026-12-05: chose to replace the sign-in style (option A), accepting that sign-in and
  sign-up pages do not work for a short time during that release, and stay broken until a
  fix or revert if Cognito rejects the new style. Chose to release the home and notes pages
  first (pull request #22).
- 2026-12-05: approved the home page text and ADR 0018.
- 2026-12-05: asked for the home page logo without its card or border. Done: the logo file was
  already a transparent vector (SVG), so only the card was removed. 822 tests and the 7 local
  brand checks passed.

## Cost checks

## Close (2026-12-08)

Closed by the owner. Not done: the alarm check (T034), because the AWS session had expired,
and a cost reading (T035, SC-008).
