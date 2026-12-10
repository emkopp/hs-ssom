# Implementation Plan: Courses Cleanup (Editor and PDF Reader)

**Branch**: `007-008-courses-and-branding` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Built with**: [spec 008](../008-bright-flame-branding/plan.md), in one pull request. Its shared
styles go in first.

## Summary

A web-only change. Swap TipTap for Quill, converting to and from the stored text format so no data
changes. Put the PDF pages in a fixed-height scrolling box with page and zoom controls. One task,
one pull request.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19, Vite 8

**Primary Dependencies**: add `quill` 2.0.2; remove `@tiptap/extension-table`, `@tiptap/pm`,
`@tiptap/react`, `@tiptap/starter-kit`; keep `pdfjs-dist`

**Storage**: unchanged

**Testing**: Vitest with jsdom (web tests); manual check on dev

**Target Platform**: current desktop and phone browsers

**Project Type**: web app in the existing monorepo (`apps/web` only)

**Performance Goals**: PDF pages are drawn only as they come near view

**Constraints**: the site's Content Security Policy is not changed

**Scale/Scope**: two components, one conversion module

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: $0 added |
| II Infrastructure | Pass: no changes |
| III.5 New framework needs an approved ADR | Pass: [ADR 0022](../../docs/adr/0022-quill-editor.md), approved by the owner on 2026-12-09 |
| IV DynamoDB | Pass: no new access patterns |
| V Resilience | Pass: no handler or flow changes |
| VI Security | Pass: schema check, access checks, and security policy unchanged |
| VII Quality | Pass: unit and web tests below. No new Playwright test: no new journey |
| VIII Workflow | Pass: deployable end to end. The owner asked for one task, so test and cost checks are part of it; there is no infrastructure or observability work to list |

Re-checked after design: same result.

## Design

Decisions and reasons are in [research.md](research.md); wording and controls in
[contracts/pages.md](contracts/pages.md).

**Editor**

- `text-editor.tsx`: rewrite around Quill, same props (`initial`, `onChange`), so `text-form.tsx`
  does not change.
- `text.ts`: replace `storable` with the two conversions in [data-model.md](data-model.md).
- `text-page.tsx`: ask for confirmation before editing a text with a table.

**PDF reader**

- `pdf-viewer.tsx`: add the controls and scrolling box; make every page's canvas first, draw each
  when near view.
- `pdf-settings.ts`: scale 1.25 → 1.5.

`courses.css` holds the styles for both. `document-page.tsx` does not change.

## Access patterns

None new (spec.md).

## Data model (keys, GSIs)

None: no stored data changes. Conversion rules are in [data-model.md](data-model.md).

## API contract

None: no route or schema changes.

## Infra changes (OpenTofu modules touched)

None: static files only, released by the existing pipeline.

## IAM changes

None: nothing new is accessed.

## Observability

None new: no server behavior changes. Existing course alarms still apply. Browser errors are not
collected today, so the dev check watches the console.

## Cost impact

$0 added at idle and at light load. No new services, storage, or requests. The downloaded code for
the editor changes size slightly and stays within CloudFront's free allowance.

## Scaling limits and failure modes

No server-side change, so Lambda and DynamoDB limits are as before.

- Very long PDF on a phone: pages already viewed stay in memory. Better than today, which draws
  all of them.
- PDF cannot be read: the current message; Download still works.
- A conversion fault could change a saved text: covered by round-trip tests.

## Test strategy

- Unit: stored → editor → stored for each row of the conversion table, and the result passes
  `textBodySchema`.
- Web, editor (`course-text.test.tsx`): each toolbar button; unsafe paste is removed; bad link
  refused; no inline styles added; table warning, both answers.
- Web, PDF (`pdf-viewer.test.tsx`): previous, next, jump, out-of-range, zoom limits, fit to
  width; draws only near pages; frees the worker.
- Existing build and security policy tests pass unchanged.
- On dev: [quickstart.md](quickstart.md).

## Rollback

Revert the pull request and release. No data to undo: texts saved with the new editor use the same
format. A table removed by a teacher's save does not come back.

## Project Structure

```text
specs/007-courses-cleanup/   spec, plan, research, data-model, quickstart, contracts/pages.md
docs/adr/0022-quill-editor.md
apps/web/package.json
apps/web/src/features/courses/   text-editor.tsx, text.ts, text-page.tsx,
                                 pdf-viewer.tsx, pdf-settings.ts, courses.css
apps/web/tests/                  course-text.test.tsx, pdf-viewer.test.tsx
```
