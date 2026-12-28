# Quickstart: Checking Sign In with Amazon

## Before a release (anyone)

```
npm run check
npm test
npm run test:integration
npm run build
npm run infra:check
```

All pass. Amazon itself is not contacted: tests use a stand-in for the sign-in service. The
local development server has no Amazon button.

## After pull request 1

1. Signed out, open `/privacy`: the approved wording shows, and every page's footer links
   to it.
2. Follow [the setup steps](contracts/amazon-setup.md) through step 4.

## After pull request 2 (owner, on dev)

Needs an Amazon account. Never write addresses, names, or screenshots into the repository.

| # | Do | Expect | Covers |
|---|----|--------|--------|
| 1 | Open the sign-in and sign-up pages | **Continue with Amazon** on both; email still there | FR-001 |
| 2 | Continue with an Amazon account whose address is new to the site | Asked to confirm the address; no Notes or Courses | US1 |
| 3 | Ask for the code and enter it | "Waiting" (or asked for a name first); one entry in the queue | US1, SC-001 |
| 4 | Approve it; sign out; continue with Amazon again | Same account, approved; no second entry | US1 |
| 5 | Sign out, then visit amazon.com | Still signed in to Amazon | FR-007 |
| 6 | Try to sign up with a password using that address | Refused, told to use Amazon | FR-008 |
| 7 | Make a password account whose address matches a second Amazon account; approve it; add a note. Sign out and continue with that Amazon account | Asked to sign in with the password; nothing of the account shows | US2 |
| 8 | Sign in with the password and choose **Connect Amazon** | The note is there; one entry in People; history shows "Connected Amazon sign-in" | US2, SC-002 |
| 9 | Sign out; continue with Amazon | The same account, with the note | US2 |
| 10 | Suspend that person; sign in each way | Paused both ways | FR-006 |

If you have only one Amazon account, do rows 7 to 10 first, then delete that person's
sign-in and record (or use a second address) for rows 2 to 6.

**Also check**: a second `plan` shows no change to the Amazon provider, and the operating
logs contain no names or addresses.

Results are recorded as a comment on pull request 2, because the spec allows no third pull
request.
