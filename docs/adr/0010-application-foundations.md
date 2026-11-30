# ADR 0010: Application foundations

- **Status**: Accepted (confirmed by the owner on 2026-11-28; the web settings rule below
  was added the same day at the owner's direction)
- **Date**: 2026-11-28

## Context

Building the shared API and web groundwork required choices that the plan did not cover.
[ADR 0006](0006-observability-and-flow-alarms.md) already chose an in-repo logger.

## Decision

- **Log safety by allow-list**: the logger writes only named fields, redacts token and email
  shapes inside them, and logs an error's name and stack frames but never its message.
- **Metrics**: namespace `HsSsom`, with an `Environment` dimension on every metric.
- **Lambda zips**: written by a small function in `scripts/build.ts`, with fixed timestamps
  and permissions, so unchanged code gives identical bytes.
- **Web routes**: declared in code, not generated from file names.
- **Unauthenticated and unknown routes**: the API answers with `{"message": …}`, the shape
  API Gateway uses, because the shared error codes have no value for these cases.
- **Web settings before sign-in exists**: `config.json` keeps all four values required. A
  release skips it while no sign-in outputs exist, fails if only some exist, and requires
  it from the User Story 1 release on. The alternative, optional sign-in settings, would
  make the web app handle incomplete configuration.

## Consequences

- Error messages are not available in logs. Diagnosis relies on the name, stack, and
  correlation ID. A new log field must be added to the allow-list on purpose.
- Pattern redaction cannot recognize every secret; the allow-list is the main protection.
- Dev and prod never share a metric. Alarms must name the `Environment` dimension, and each
  environment's metrics count separately toward the free allowance.
- Lambda functions must keep the text log format, so that the metric lines are read.
- The zip writer is project code to maintain. It handles only what Lambda needs.

## Alternatives

Logging error messages with redaction; a logging library; one set of metrics for all
environments; a zip library or the OpenTofu `archive` provider; file-based routing.
