# Quickstart: Checking Approval, Roles, and Admin

Owner steps on dev, after each release. Use test addresses, not real students.

## Release A: records only

1. `aws login --profile hs-ssom`, set `AWS_PROFILE`, then `npm run people -- dev import`.
   **Expect**: a count of accounts added; run again, it adds none.
2. `npm run people -- dev make-admin <your address>`.
3. Sign up with a new approved address. **Expect**: notes work as before (nothing is enforced
   yet), and `npm run people -- dev show <address>` shows a record.

## Release B: queue and open sign-up

1. Existing account: notes are all there.
2. Sign up with any other address, give a name. **Expect**: the waiting page; `/notes` and
   `/admin` refused.
3. As administrator, open `/admin`, approve as guest. **Expect**: that person can use notes
   within a minute. Decline a second one.
4. Check the home page text.

## Release C: roles

Change a role, suspend and restore; try removing your own administrator role (**refused**).
Check the person's change records.

## Release D: classes and years

Add a class and a year, place a student and a teacher (two placements), filter by them.

## Release E: support

Give a test person support. As them: view as guest, then impersonate a member. **Expect**:
banner, no note text, every change refused, Stop works, and both appear in the records.
