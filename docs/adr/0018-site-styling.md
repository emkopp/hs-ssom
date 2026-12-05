# ADR 0018: Site styling, fonts, and accessibility checks

- **Status**: Accepted (approved by the owner on 2026-12-05)
- **Date**: 2026-12-05

## Context

Spec 003 gives the site the school's brand. The site may load files only from its own
address, and the constitution fixes the stack (III.5).

## Decision

- Style with plain CSS files and one file of design values. No styling or component
  framework.
- Bundle Montserrat and Source Sans 3 from the `@fontsource-variable` packages (OFL-1.1),
  and publish their licenses with the site.
- Keep the build from inlining files, so the Content Security Policy needs no change.
- Define the sign-in pages' style in OpenTofu, using setting names read from the pool's
  current style rather than designing in the console.
- Add `@axe-core/playwright` (MPL-2.0, tests only) for accessibility scans after release.

## Consequences

- Little to learn or update, and nothing fetched from other companies.
- Styles are written by hand; if the site grows many screens, revisit.
- Colors are stated twice, in the app and in the sign-in settings; a test compares them.
- Automated scans find only some accessibility faults; the owner still checks by hand.

## Alternatives

A utility or component framework; Google's font service; styling the sign-in pages in the
console.
