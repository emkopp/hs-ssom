# ADR 0022: Quill for writing course text

- Status: Accepted (approved by the owner on 2026-12-09)
- Date: 2026-12-09

## Context

The owner wants a cleaner course text editor (spec 007). ADR 0020 chose TipTap. The constitution
requires an approved ADR for a new framework (III.5).

## Decision

Replace TipTap with Quill, pinned at 2.0.2 (2.0.3 has a low-severity XSS advisory). Text is still
stored as the same structured document and checked by the same schema, converted in the browser.
This replaces point 1 of ADR 0020; its other points stand.

## Consequences

- A cleaner toolbar, and four packages become one.
- Tables can no longer be written. Saved tables still display; editing such a text removes the
  table after a warning.
- We own a conversion between the stored document and Quill's format.
- Quill releases are infrequent (the newest is from January 2025).

## Alternatives

Restyle TipTap's toolbar (smaller change, but not what the owner asked for); keep both editors for
tables (two of everything).
