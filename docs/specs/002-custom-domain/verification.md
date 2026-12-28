# Verification Record: Own Domain Name

Checks and owner confirmations. **Never record private values here** (emails, account IDs,
ARNs, the assigned address, certificate validation values, credentials, or tokens).

## Unproven items

The items are described in [plan.md](plan.md#unproven-items).

| ID | Item | Result |
|----|------|--------|
| U1 | The account accepts the certificate in `us-east-1` | Passed 2026-12-04: requested by bootstrap, then Issued |
| U2 | CI read actions are enough | Passed 2026-12-04: the preview and release of pull request #17 |
| U3 | CloudFront accepts the name, also after a rebuild | First part passed 2026-12-04: accepted while the `dev` record already pointed at the distribution. Rebuild not checked: the owner dropped the rebuild test (2026-12-05) |
| U4 | Squarespace host field format | Passed 2026-12-04: enter the name without the `.hs-ssom.org` ending |
| U5 | Query strings survive the redirect | Passed 2026-12-04 with one limit: every name and value arrives unchanged, including repeated, valueless, and encoded ones, but the order of different names can change |
| U6 | No charge appears | Not finally confirmed: closed on an early reading ([cost checks](#cost-checks)) |

## Success criteria

| ID | Criterion (short) | Result |
|----|-------------------|--------|
| SC-001 | Landing page at the domain with no warning, desktop and phone | Passed 2026-12-04 (owner, T022) |
| SC-002 | Every address form ends on the main address and page | Passed 2026-12-04 (owner, T030; also read-only checks) |
| SC-003 | Full journey passes at the main address after a release | Passed 2026-12-04: release browser tests, and the owner (T030) |
| SC-005 | A failure of the main address raises an alert | Passed 2026-12-05: the owner forced the `landing` alarm (T036) |
| SC-006 | Cost before credits at or below USD 1 for the month | Not finally confirmed: USD 0.002 to date on an early reading, accepted by the owner at close ([cost checks](#cost-checks)) |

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

### Release of pull request #18 (2026-12-04, read-only)

| Check | Result |
|-------|--------|
| Release | Succeeded: 0 added, 5 changed, 0 destroyed |
| Smoke test | Passed, including the redirect from the assigned address |
| Browser tests, at the domain | 2 passed |
| Assigned address over HTTPS | 302 to the same path on the domain, for the home page, a page path, the sign-in callback path, and `config.json` |
| Assigned address over HTTP | 301 to HTTPS on the assigned address |
| Query strings through the redirect | Repeated, valueless, and encoded values arrive unchanged. `a=1&b=2&a=3` arrives as `b=2&a=1&a=3`: values of one name keep their order, different names may not |
| `/api/*` | Not redirected; refuses a request without a token on both addresses |
| `https://dev.hs-ssom.org` | 200; HTTP answers 301 to HTTPS with the path and query |
| `hs-ssom.org` and `www` | Unchanged |

### Teardown and rebuild steps (2026-12-04, T031-T034)

| Check | Result |
|-------|--------|
| New tests before the code | 5 failed, as expected |
| `npm run check` | Passed |
| `npm test` | 762 passed |
| `npm run infra:check`, dev plan | Not run: no infrastructure files changed |
| Teardown, rebuild, and alarm commands | Not run: owner only |
| `npm run test:integration`, browser tests | Not run: no data access, API, or web code changed |

Cost: the plan's [cost impact](plan.md#cost-impact) is unchanged.

The registrar of `hs-ssom.org` is Squarespace (owner, 2026-12-04).

### Release of pull request #19 (2026-12-05, read-only)

| Check | Result |
|-------|--------|
| Release | Succeeded: 0 added, 3 changed, 0 destroyed. The three changes are the settings of the three functions, which the CI plan lists on every change because its role cannot read them |
| Smoke test | Passed on the domain, including both redirects |
| Browser tests, at the domain | 2 passed |
| `https://dev.hs-ssom.org` afterwards | 200 |

### Close-out checks (2026-12-05, T039-T040)

| Check | Result |
|-------|--------|
| Apex address and name servers, by two public resolvers | Squarespace, unchanged |
| `www` | Still the Squarespace alias; it and the apex show "Coming Soon" |
| Mail records | No mail (MX) record; the text records still declare that the domain sends no mail |
| Private values in tracked files | None found. The account-shaped matches are all-zero placeholders in tests |
| Private values in pull request text and comments (#1 to #19) and commit messages | None found |
| Alarms, read-only | All eight OK |
| Certificate, read-only | Issued, in use, eligible for renewal |

Dropped on 2026-12-05 at the owner's request: the timed rebuild (task T037, success
criterion SC-004, and quickstart step 5). The teardown and rebuild commands, their domain
reminders, and the guides stay.

## Owner confirmations

| Date | Task | Confirmation |
|------|------|--------------|
| 2026-12-04 | T009 | Pull request #16 merged. The release it started was rejected at approval, so dev did not change |
| 2026-12-04 | T010 | Bootstrap applied and the validation record added at Squarespace |
| 2026-12-04 | T020 | `dev` record added at Squarespace; a public lookup returns the current assigned name |
| 2026-12-04 | T021 | Pull request #17 merged and its release approved |
| 2026-12-04 | T022 | Quickstart step 2 verified, including sign-in and notes at the domain and the phone check |
| 2026-12-04 | T029 | Pull request #18 merged and its release approved |
| 2026-12-04 | T030 | Quickstart step 3: all tests passed |
| 2026-12-05 | T035 | Pull request #19 merged and its release approved; the domain served the new version with no manual step |
| 2026-12-05 | T036 | Quickstart step 4 passed, including the forced alarm and its email |
| 2026-12-05 | T038 | Nothing billed or paid so far. Closed on the early cost reading, without waiting a day after the release of #18 |

### Certificate (2026-12-04, T011, read-only)

- Two public resolvers and Squarespace's name server return the validation record with the
  expected value.
- The certificate in `us-east-1` changed to Issued a few minutes after the record was seen.
- The CI read policy holds the four ACM read actions.
- The apex address and text records and `www` still match the spec's starting point, and
  there is still no mail record.

### Alert test (2026-12-05, T036, read-only)

The alarm history shows `landing` changing from OK to ALARM, the action to the alert topic
succeeding, and the alarm returning to OK about 20 seconds later. All eight alarms were OK
afterwards.

### Release of pull request #20 (2026-12-05, read-only)

| Check | Result |
|-------|--------|
| Release | Succeeded: 0 added, 3 changed (the three functions' settings), 0 destroyed |
| Smoke test and browser tests, on the domain | Passed; 2 browser tests |

## Cost checks

| Read on | Cost before credits, December to date | Budget | Note |
|---------|----------------------------------------|--------|------|
| 2026-12-05 (read-only, T038) | USD 0.002 | USD 1, healthy | The budget was last updated before the release of #18, and billing data is delayed a day or more, so read it again later. Amount paid: nothing, as the owner reported |

Spec 002 was closed on 2026-12-05. To confirm SC-006 and U6 later, read the budget again
once the month ends. The budget emails the owner if cost passes USD 1.
