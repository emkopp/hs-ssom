# Verification: School Branding

Results and owner confirmations for this feature. No private values.

## Unproven items

| ID | Item | Result |
|----|------|--------|
| U1 | The sign-in style changes in place, both ways | Not yet checked (change C) |
| U2 | Partly stated settings do not show as changes in every later plan | Not yet checked (change C) |
| U3 | CI needs no new permission | Not yet checked (change C) |
| U4 | The logo and colors look right on the sign-in pages, and release tests still sign in | Not yet checked (change C) |

## Success criteria

| ID | Criterion | Result |
|----|-----------|--------|
| SC-001 | School name and sign-in found within 5 seconds | Not yet checked |
| SC-002 | No serious or critical accessibility finding; keyboard-only journey | Not yet checked |
| SC-003 | No sideways scrolling at 320 px | Not yet checked |
| SC-004 | First visit at most 500 KB; text within 2 seconds | Not yet checked |
| SC-005 | No request to any other company | Not yet checked |
| SC-006 | Sign in, add, refresh, delete, sign out passes after release | Not yet checked |
| SC-007 | Owner approves the look | Not yet checked |
| SC-008 | Cost before credits at most USD 1 for the month | Not yet checked |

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

## Owner confirmations

- 2026-12-05: approved the home page text and ADR 0018.

## Cost checks
