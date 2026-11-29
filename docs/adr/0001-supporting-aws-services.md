# ADR 0001: Supporting AWS services for operations

- **Status**: Accepted (approved by the owner on 2026-11-28, as constitution III.5 requires)
- **Date**: 2026-11-28

## Context

The fixed stack does not name services needed to meet the alarm, tracing, and monitoring
rules (V.3, V.4, FR-020). CloudWatch, Parameter Store, and CloudFront are already listed in
the constitution, and the budget is required by I.4.

## Decision

Add:

| Service | Use |
|---------|-----|
| Amazon SNS (notification service) | Email alarm notifications |
| AWS X-Ray (request tracing) | Lambda active tracing |
| Amazon EventBridge Scheduler (managed timer) | Run the page check every 5 minutes |

## Consequences

- All are pay-per-use with no always-on resource. Expected usage is within published free
  allowances (cost is estimated in the plan).
- Three more services to configure and remove at teardown.
- Password reset and sign-up alerts remain partial. The owner accepted these gaps; see the
  plan's "Coverage limits".

## Alternatives

- CloudWatch Synthetics instead of a scheduled function: another service, billed per run
  beyond a small allowance.
- No page check: landing and password reset failures would have no alarm.
- Log correlation only, without X-Ray: may count as "equivalent tracing", but gives less to
  practice with.
