# ADR 0006: Observability and flow alarms

- **Status**: Accepted (approved by the owner on 2026-11-28)
- **Date**: 2026-11-28
- **Detail**: research R8 and R9; [plan, Observability](../../specs/001-walking-skeleton/plan.md#observability)

## Context

Logs need correlation IDs, the API needs tracing, and every user flow needs an alarm.
Cognito runs the sign-up, sign-in, and reset pages. The services are approved in
[ADR 0001](0001-supporting-aws-services.md).

## Decision

- A small in-repo JSON logger, the API Gateway request ID as correlation ID, Lambda active
  tracing without a tracing SDK, and 14-day log retention.
- A scheduled function checks public pages. Sign-in uses a failure-ratio alarm and sign-up
  an alarm on unexpected pre sign-up errors.
- Ten alarm metrics and six custom metrics.

## Consequences

- Traces do not show database calls separately; their timing is logged.
- Password reset and sign-up alerts have limits the owner accepted (FR-020).
- All free alarm metrics are used.

## Alternatives

OpenTelemetry or Powertools; CloudWatch Synthetics; checks that need us-east-1 resources.
