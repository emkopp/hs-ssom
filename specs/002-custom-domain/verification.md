# Verification Record: Own Domain Name

Checks and owner confirmations. **Never record private values here** (emails, account IDs,
ARNs, the assigned address, certificate validation values, credentials, or tokens).

## Unproven items

The items are described in [plan.md](plan.md#unproven-items).

| ID | Item | Result |
|----|------|--------|
| U1 | The account accepts the certificate in `us-east-1` | Passed 2026-12-04: requested by bootstrap, then Issued |
| U2 | CI read actions are enough | Passed 2026-12-04: the preview and release of pull request #17 |
| U3 | CloudFront accepts the name, also after a rebuild | First part passed 2026-12-04: accepted while the `dev` record already pointed at the distribution. Rebuild not checked |
| U4 | Squarespace host field format | Passed 2026-12-04: enter the name without the `.hs-ssom.org` ending |
| U5 | Query strings survive the redirect | Not checked |
| U6 | No charge appears | Not checked |

## Success criteria

| ID | Criterion (short) | Result |
|----|-------------------|--------|
| SC-001 | Landing page at the domain with no warning, desktop and phone | Passed 2026-12-04 (owner, T022) |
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

### Attach the name (2026-12-04, T012-T019)

| Check | Result |
|-------|--------|
| New tests before the code | 8 failed, as expected |
| `npm run check`, `npm run build` | Passed |
| `npm test` | 738 passed |
| `npm run infra:check` | Passed: validate, 13 bootstrap rules, tflint, Trivy |
| Read-only dev plan, no lock, from the working copy | 0 to add, 3 to change, 0 to destroy: the distribution (name and certificate), the response headers policy (no subdomains), and the app client (callback and sign-out addresses at both sites, and localhost). The issued certificate was found |
| Public lookup of `dev.hs-ssom.org` | Points at the current assigned name |
| `npm run test:integration`, browser tests | Not run: no data access, API, or web code changed |

Cost: the plan's [cost impact](plan.md#cost-impact) is unchanged.

### Release of pull request #17 (2026-12-04, read-only)

| Check | Result |
|-------|--------|
| Release | Succeeded: 0 added, 6 changed, 0 destroyed |
| Smoke test | Passed, including the domain over HTTPS and its HTTP redirect |
| Browser tests, at the assigned address | 2 passed |
| `https://dev.hs-ssom.org` | 200 with a valid certificate; HTTP answers 301 to HTTPS; a page path answers 200; the API refuses a request without a token; the secure-connection rule does not cover subdomains; `config.json` is valid |
| Assigned address | Still answers 200 |
| `hs-ssom.org` and `www` | Unchanged |

### Make the name main (2026-12-04, T023-T028)

| Check | Result |
|-------|--------|
| New tests before the code | 12 failed, as expected |
| `npm run check`, `npm run build` | Passed |
| `npm test` | 755 passed |
| `npm run infra:check` | Passed: validate, bootstrap rules, tflint, Trivy |
| Read-only dev plan, no lock, from the working copy | 0 to add, 3 to change, 0 to destroy: the edge function (redirect), the app client (callback and sign-out addresses at the domain and localhost only), and the page checker's site and callback addresses |
| Redirect behavior | Checked only by running the function file in tests; not yet on CloudFront (U5) |
| `npm run test:integration`, browser tests | Not run: no data access, API, or web app code changed |

Cost: the plan's [cost impact](plan.md#cost-impact) is unchanged.

## Owner confirmations

| Date | Task | Confirmation |
|------|------|--------------|
| 2026-12-04 | T009 | Pull request #16 merged. The release it started was rejected at approval, so dev did not change |
| 2026-12-04 | T010 | Bootstrap applied and the validation record added at Squarespace |
| 2026-12-04 | T020 | `dev` record added at Squarespace; a public lookup returns the current assigned name |
| 2026-12-04 | T021 | Pull request #17 merged and its release approved |
| 2026-12-04 | T022 | Quickstart step 2 verified, including sign-in and notes at the domain and the phone check |

### Certificate (2026-12-04, T011, read-only)

- Two public resolvers and Squarespace's name server return the validation record with the
  expected value.
- The certificate in `us-east-1` changed to Issued a few minutes after the record was seen.
- The CI read policy holds the four ACM read actions.
- The apex address and text records and `www` still match the spec's starting point, and
  there is still no mail record.

## Cost checks

None yet.
