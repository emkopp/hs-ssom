# Verification Record: Own Domain Name

Checks and owner confirmations. **Never record private values here** (emails, account IDs,
ARNs, the assigned address, certificate validation values, credentials, or tokens).

## Unproven items

The items are described in [plan.md](plan.md#unproven-items).

| ID | Item | Result |
|----|------|--------|
| U1 | The account accepts the certificate in `us-east-1` | Not checked |
| U2 | CI read actions are enough | Not checked |
| U3 | CloudFront accepts the name, also after a rebuild | Not checked |
| U4 | Squarespace host field format | Not checked |
| U5 | Query strings survive the redirect | Not checked |
| U6 | No charge appears | Not checked |

## Success criteria

| ID | Criterion (short) | Result |
|----|-------------------|--------|
| SC-001 | Landing page at the domain with no warning, desktop and phone | Not checked |
| SC-002 | Every address form ends on the main address and page | Not checked |
| SC-003 | Full journey passes at the main address after a release | Not checked |
| SC-004 | Domain works within 60 minutes of a rebuild | Not checked |
| SC-005 | A failure of the main address raises an alert | Not checked |
| SC-006 | Cost before credits at or below USD 1 for the month | Not checked |

## Check runs

### Certificate change (2026-12-04, T001-T008)

| Check | Result |
|-------|--------|
| New tests before the code | Failed as expected: 3 script tests, and the first certificate rule in `tofu test` |
| `npm run check` | Passed |
| `npm test` | 730 passed |
| `npm run infra:check` | Passed: validate, 13 bootstrap rules (including policy size limits), tflint, Trivy |
| Read-only bootstrap plan, no lock, from the working copy | 1 to add (the certificate), 1 to change (the CI read policy), 0 to destroy |
| `npm run test:integration`, browser tests | Not run: no data access, API, or web code changed |

Cost: the plan's [cost impact](plan.md#cost-impact) is unchanged.

## Owner confirmations

None yet.

## Cost checks

None yet.
