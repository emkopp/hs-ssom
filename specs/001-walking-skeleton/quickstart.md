# Quickstart: Validate the Walking Skeleton

Use this after implementation to prove the feature works. **Nothing here can run yet.**
Commands are defined in [contracts/operations.md](contracts/operations.md).

## Prerequisites

- Node.js 24, npm, Git
- OpenTofu 1.12 or later, tflint, Trivy, k6, GitHub CLI (optional)
- A container runtime such as Docker, for DynamoDB Local
- An AWS sign-in with `aws login` (no access keys)
- A public GitHub repository, and mailboxes for the owner and two test users

## A. Local

1. `npm ci`
2. `npm run check && npm test && npm run test:integration && npm run build`
3. `npm run infra:check`

**Expected**: all pass. `npm run dev` serves the site at `http://localhost:5173`. Local
sign-in works only once the dev user pool exists. Then put its public settings in
`apps/web/public/config.json`, which Git ignores (format: "Runtime configuration" in the
[web contract](contracts/web-and-auth.md)), and set `AUTH_ISSUER` and `AUTH_CLIENT_ID` for
the local API.

## B. First deployment

Follow "First-time setup order" in the operations contract.

**Expected**: the budget exists before every other resource; its limit is USD 1 with credits
excluded and alerts for actual and forecast cost. After release, the site loads over HTTPS.

## C. Acceptance checks on dev

Some checks wait for later stories. Time the "Sign up" check (SC-001) once the landing page
is released (User Story 4). Run the delete part of "Isolation" once delete is released
(User Story 3).

| Check | Steps | Expected | Covers |
|-------|-------|----------|--------|
| Landing | Open the site in a private window, then use its `http://` address | Page loads without sign-in; HTTP redirects to HTTPS | US4, SC-005 |
| Sign up | Sign up with an approved address and enter the code. Time from landing to first saved note | Under 3 minutes, excluding the wait for email | US1, SC-001 |
| Not approved | Sign up with another address | Refused; no usable account | FR-004 |
| Bypass | Call Cognito sign-up directly with an unapproved address | Refused | FR-004 |
| Manage list | Add an address, sign up; add another, remove it unused, try it | First works without a release; second is refused | US5 |
| Persist | Add notes including emoji and `<script>` text; refresh; sign out and in | Newest first, shown as plain text, all present | SC-002 |
| Limits | Submit spaces only, then 501 characters | Clear message; text kept | FR-007 |
| Isolation | As user B, list, then delete user A's note ID through the API | B never sees it; 204; A still has it | SC-003 |
| Token | Call the API with no token, then an ID token | 401 | FR-011 |
| Retry | Send the same create twice with one key; then change the text | One note; then 409 | FR-012 |
| Delete | Delete in one tab, then again in another | Gone, no confusing error | US3 |
| Reset | Use "Forgot password"; try the old and new passwords; try an unknown address | Only new works; notes unchanged; across 10 tries each, known and unknown addresses look the same | FR-005 |
| Direct path | Refresh on `/notes`, signed in and signed out | Page, or sign-in, as appropriate | FR-006 |
| Trace | Force a validation error, then follow its correlation ID | Request found; no passwords, tokens, or note text in records | FR-019 |
| Load | `npm run test:load` (10 virtual users sharing two accounts, 5 minutes) | 95% within 2 seconds, under 1% failures | SC-004 |
| Cold start | After 30 minutes idle, time one action, with no recent requests | Within 5 seconds. Confirm the log shows a cold start | SC-004 |

The probe does not call the notes function, so it does not keep it warm.

## D. Delivery

1. Open a pull request with a visible change. **Expected**: checks and a plan run; dev is
   unchanged.
2. Break a test. **Expected**: merge is blocked.
3. Fix, merge, and do not approve yet. **Expected**: dev is unchanged.
4. Approve. **Expected**: the change appears (SC-006).
5. Try to release from another branch. **Expected**: refused.

## E. Alarms (owner)

For each alarm in [plan.md](plan.md#observability), force its alarm state with
`aws cloudwatch set-alarm-state` and confirm the email arrives (SC-010). This tests delivery,
not detection. Test detection with unit tests of each metric signal. Record which alarms
were checked.

## F. Rebuild (owner)

1. Note the time. Run `npm run infra:destroy -- dev`.
2. **Expected**: only the items listed under "Kept by teardown" remain. Check by read-only
   inventory in us-east-2, plus CloudWatch Logs in us-east-1.
3. Run `npm run infra:rebuild -- dev`, then "After a rebuild".
4. Repeat the Sign up and Persist checks.

**Expected**: under 60 minutes in total, including the inventory, with no resource created by
hand (SC-007).

## G. Cost

Check cost before credits, remaining credits, and plan expiry in AWS Settings and the Billing
console. **Expected**: USD 0 paid and USD 1 or less before credits (SC-008). Billing data
is delayed, so check again after a day or more.
