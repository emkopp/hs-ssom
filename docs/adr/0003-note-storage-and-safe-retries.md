# ADR 0003: Note storage and safe retries

- **Status**: Accepted (approved by the owner on 2026-11-28)
- **Date**: 2026-11-28
- **Detail**: research R5 and R6; [data model](../../specs/001-walking-skeleton/data-model.md)

## Context

Every note access belongs to one user and lists run newest first. A retried create or delete
must not change the result (V.1).

## Decision

- Two on-demand tables: `notes`, keyed by user and a time-ordered note ID (UUIDv7), and
  `approved-emails`. No GSI. List reads are strongly consistent.
- Create takes an `Idempotency-Key`. The note and a key record, which expires after about
  24 hours, are written in one transaction.
- For delete, the note ID is the idempotency key, and delete always succeeds.

## Consequences

- IV.2's single-table preference is not followed, for readability and so each function can
  be limited to its own table.
- A refresh right after a save shows the note.
- Transactional writes use twice the write units.

## Alternatives

A single table; a GSI on creation time; the approved list in Parameter Store; a retry
library; client-chosen note IDs.
