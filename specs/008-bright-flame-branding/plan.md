# Implementation Plan: Bright Flame Branding

**Branch**: `007-008-courses-and-branding` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Built with**: [spec 007](../007-courses-cleanup/plan.md), in one branch and one pull request.
007's design is unchanged.

## Summary

Restyle the site by changing the design tokens (the named colors and shapes every style refers
to), rebuild the home page, header, and footer, and give the sign-in pages the same colors. No
API, data, or permission changes.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19, Vite 8, plain CSS files

**Primary Dependencies**: none added

**Storage**: unchanged

**Testing**: Vitest (web), Playwright with axe on dev

**Target Platform**: current desktop and phone browsers, from 320 px wide

**Project Type**: web app (`apps/web`), plus one settings file in `infra/modules/auth`

**Performance Goals**: first visit to the home page stays under 500 KB (SC-005)

**Constraints**: the Content Security Policy is not changed; no inline styles

**Scale/Scope**: one new page layout, the shared frame, about ten style files

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: $0 added |
| II Infrastructure | Pass: one settings change in OpenTofu, applied by the release |
| III.5 New framework | Pass: none for 008. 007's [ADR 0022](../../docs/adr/0022-quill-editor.md) was approved on 2026-12-09 |
| IV DynamoDB | Pass: no new access pattern |
| V Resilience | Pass: no handler changes |
| VI Security | Pass: access checks and security policy unchanged |
| VII Quality | Pass: web tests and the existing browser journeys updated |
| VIII.6 Ask the owner | Pass: the owner approved the wording in [contracts/pages-and-text.md](contracts/pages-and-text.md) on 2026-12-09 (FR-009) |

Re-checked after design: same result.

## Design

Decisions and reasons are in [research.md](research.md).

**Order inside the one pull request**

1. Tokens and shared styles (`tokens.css`, `base.css`, `page-frame.css`).
2. Spec 007's editor and PDF reader, built on those tokens.
3. Home page, header, footer.
4. Restyle pass over the member pages.
5. Sign-in page settings, brand style document, tests.

**Pieces**

- `tokens.css`: the colors of FR-001; Ember and Mist go. Buttons get their own radius (fully
  round), cards a larger one, fields keep 8 px.
- `base.css`: heavier headings; on dark backgrounds, a white focus outline and inverted buttons.
- `page-frame.tsx` and `.css`: white header with the Flame line below; dark footer in columns.
- `home.tsx` and `home.css`: headline panel, quick-links bar, three cards, closing band.
- `member-links.tsx` (new): the list of links a member may use, taken from `signed-in.tsx` so
  the header and the quick-links bar cannot differ.
- `support.css`: the banner on Peach with a Deep flame border, so it still stands out.
- `courses.css`: 007's toolbar buttons override the round, 44 px button style, so the toolbar
  stays one compact row (007 SC-003).
- `infra/modules/auth/branding/settings.json`: the new colors and button corners.
- `docs/design/README.md`: describes this style (FR-015).

## Access patterns

None new. The home page reuses the read of a member's own account.

## Data model (keys, GSIs)

None: no stored data changes ([data-model.md](data-model.md)).

## API contract

None: no route or schema changes.

## Infra changes (OpenTofu modules touched)

`modules/auth`: the sign-in pages' style settings only. Expected plan: that one resource changed,
plus no other change from this feature.

## IAM changes

None: nothing new is accessed.

## Observability

None new: no server behavior changes. The existing page check loads the home page after release.

## Cost impact

$0 added at idle and at light load. No new services, fonts, or stored data. A signed-in visit to
the home page makes one account read, which the page already makes today.

## Scaling limits and failure modes

No server-side change.

- The account cannot be read: the home page shows, with a link to Account only.
- Sign-in cannot start: content shows, buttons are off, with today's notice.
- The sign-in service refuses a style value: the release stops at that step; lower the value
  and release again. The site's own pages are unaffected.

## Test strategy

- `tokens.test.ts`: new colors, and contrast of every pair in [research R2](research.md),
  including the focus outline on dark backgrounds.
- `home.test.tsx`: order of the parts; visitor and member; few permissions; account unreadable;
  sign-in unavailable.
- `frame.test.tsx`: header and footer links all lead to real pages.
- Existing page tests pass with the same control names (FR-012).
- Browser tests (`landing`, `brand`, `notes`): new home heading, and buttons found within
  their part of the page, because "Sign up" and "Sign in" now appear more than once.
- **Before the pull request**, run `landing` and `brand` against the local site. In spec 006 a
  browser test failed only after release; this catches that here.
- 007's tests are in [its plan](../007-courses-cleanup/plan.md#test-strategy).
- On dev: [quickstart.md](quickstart.md).

## Rollback

Revert the pull request and release. It undoes 007 and 008 together, which is the cost of one
pull request. No data to undo (a table a teacher removed by saving does not come back).

## Project Structure

```text
specs/008-bright-flame-branding/   spec, plan, research, data-model, quickstart,
                                   contracts/pages-and-text.md
apps/web/src/styles/     tokens.css, base.css, home.css
apps/web/src/ui/         page-frame.tsx, page-frame.css, member-links.tsx (new)
apps/web/src/routes/     home.tsx, signed-in.tsx
apps/web/src/features/   account, admin, courses, notes, support styles
apps/web/src/assets/     dove-white.svg (copied from docs/design/assets)
apps/web/tests/          tokens, home, frame
tests/e2e/               landing, brand, notes
infra/modules/auth/branding/settings.json
docs/design/README.md
```

**Structure Decision**: the existing monorepo; no new package.

## Complexity Tracking

No violations.
