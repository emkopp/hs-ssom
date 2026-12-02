# ADR 0013: Note rules settled while writing the User Story 1 tests

- **Status**: Accepted (approved by the owner on 2026-11-30)
- **Date**: 2026-11-30

## Context

Writing the tests first needed answers that the design did not give.

## Decision

- **Refuse broken Unicode.** Note text with an unpaired surrogate (half of a two-part
  character, such as half an emoji) is rejected. It could not be stored unchanged.
- **No cursor when nothing follows.** If the notes exactly fill a page, the API returns a
  null cursor, so "Load more" appears only when there is more. Storage must find out whether
  another note exists, for example by reading one extra.
- **503 counts as a failure.** `retry_later` increments the add failure metric, following
  "any server failure" in the plan. A rare collision can therefore raise the
  `note-add-failures` alarm.

## Alternatives

Storing broken text with replacement characters; accepting an empty last page; leaving
retryable errors out of the metric (the gateway 5xx alarm would still count them).
