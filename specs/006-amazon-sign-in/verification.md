# Verification: Sign In with Amazon

## Pull request 1: privacy page and groundwork (2026-12-09)

Built on this computer:

| Check | Result |
|-------|--------|
| `npm run check` | Passed |
| `npm test` | 1,991 tests passed |
| `npm run test:integration` | 121 tests passed. A first run, made while the local database was still starting, failed to set up one file |
| `npm run build` | Passed |
| `npm run infra:check`, including bootstrap tests | Passed; no security findings |
| Read-only plan, dev | 2 to add (the two Parameter Store entries), 0 to change, 0 to destroy |
| Read-only plan, bootstrap | 0 to add, 5 to change, 0 to destroy: the permissions boundary and four CI policies |

The owner changed two sentences of the privacy wording: technical records are deleted
"within 30 days" (traces are kept longer than logs), and support staff are named with
administrators as able to see a person's details.

**Cost note**: two standard Parameter Store entries, no charge. The plan's estimate stands
(under USD 0.01 a month for the whole feature).

### After the merge

| Check | Result |
|-------|--------|
| Merged 2026-12-09 | Pull request 50; its checks passed |
| Release | Succeeded |
| Bootstrap | Applied by the owner: a read-only plan afterwards showed no changes |
| `/privacy` on dev | Answers 200. The page's content was not looked at by an agent |
| ID and secret | Both entries were updated after the release (their values were not read) |

## Pull request 2: sign in with Amazon (2026-12-09)

Built on this computer:

| Check | Result |
|-------|--------|
| `npm run check` | Passed |
| `npm test` | 2,216 tests passed |
| `npm run test:integration` | 129 tests passed |
| `npm run build` | Passed |
| `npm run infra:check`, including bootstrap tests | Passed; no security findings |
| Read-only plan, dev | 8 to add, 9 to change, 0 to destroy |
| User pool in that plan | **Updated in place, not replaced**: one new attribute and the pre sign-up trigger |
| Secret in that plan | Not shown: the ID and secret read "(sensitive value)" |

The 8 added: the sign-in provider, five API routes, and two permissions for the API to call
the function. The 9 changed: the user pool, its app client, two functions' permissions, and
five functions' code or settings.

Not shown by any of this, because it needs real Amazon sign-in
([research](research.md#not-proven-until-the-first-release)): that Cognito creates the
Amazon user without a standard email address, that the button appears, that connecting
works, and that a second plan shows no change to the provider.

One gap found while building: if the temporary account that checks an address cannot be
deleted, the person is offered the password way in, but that account has no record, so
connecting is refused until the owner runs `npm run people -- dev import`
([operations](../../docs/operations.md#people)).

**Cost note**: no new function, table, alarm, or service. The plan's estimate stands (under
USD 0.01 a month).

### On dev (recorded 2026-12-20)

The owner reported that signing in with Amazon works on dev. Checked then, read-only:

| Check | Result |
|-------|--------|
| The Amazon provider on dev | Present, and not changed since it was made on 2026-12-09 |
| Later release plans | No change to the provider (the last was pull request 66), so research item 4 is proven |
| Password accounts with Amazon connected | 2, so connecting works |
| Accounts made by Amazon alone | None at present |

The owner then confirmed that all ten rows of the
[quickstart](quickstart.md#after-pull-request-2-owner-on-dev) had passed (T013), including a person new
to the site signing up with Amazon, and that `/privacy` opens signed out (T005). The owner closed the
spec the same day. The time for SC-001 and the month's cost (SC-006) were not recorded.
