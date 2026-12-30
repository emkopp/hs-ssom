# Tasks: Profile and Completions, Parts 2 and 3

From [the plan](plan-parts-2-and-3.md) (decisions D1 to D18), the [screens](contracts/screens.md), and the
[pictures](contracts/pictures.md). Part 1 has [its own tasks](tasks.md), T001 to T018.

**Who**: `engineer`, `minion`, `senior-engineer`, `product-expert`, **OWNER**. All four pull requests are high-risk.

**Can start now**: T101 to T103, and T111 to T115, by two engineers. **Blocked**: T201 and later, on the owner's steps (T105).

## A. Rights for the Shared Place (`[fast ci]`)

- [x] T101 `engineer` **The rights** (contract, "Rights"; ADR 0032). `infra/modules/ci-access/main.tf` and `outputs.tf`: a
  pattern for `<prefix>-shared-*`; the ceiling; reading and managing settings; and the denial of every object, as `files` has
  them. No listing in the ceiling.
  **Check**: `infra/bootstrap/tests/ci.tftest.hcl` and `ci_access.tftest.hcl`, for both environments: allowed, denied, not
  the other environment's, and every policy under 6,144 characters
- [x] T102 `engineer` **The separation check** (D16). `scripts/separation-check.ts` and `separation-actions.json`: the shared
  bucket as a kind of its own; in part B the ceiling's object actions for each function too; in part A settings and listing,
  as for `files`, found in the security policy. Not there: a made-up name in part B, no attempt in part A, and one line "not
  there yet" in both. An unreadable answer stays a failure.
  **Check**: `scripts/tests/separation-check.test.ts`: neither bucket there, only dev's, both; a wrong right is found also
  under the made-up name; a policy that cannot be read fails
- [x] T103 `engineer` **The guides and the clean folder**. `docs/production.md` ("The separation check": after the release that
  adds the bucket, part B once more), and `.claude/worktrees/` in `.gitignore`, or the bootstrap script refuses the owner's
  folder. Open the pull request, with the marker, its reason, and the text of each changed policy.
  **Check**: `gate` passes. The preview of `infra/bootstrap` shows 4 policies to change and nothing else
- [ ] T104 `senior-engineer` **One review, merge, and release to dev.** After part 1 is merged, with the approval of ADR 0032 on
  the branch.
  **Check**: the plan on dev says **No changes**
- [x] T105 **OWNER** **[The six steps](plan-parts-2-and-3.md#the-owners-steps-between-a-and-c)**, in their order. No release to
  dev is approved from step 2 until step 5 has passed.
  **Check**: part B "passed", and every attempt of part A "refused". Done: the owner said "part B passed and I approved the
  dev job" (2026-12-30)

## B. Part 3: Completions (no marker)

The service (T111 to T115) needs nothing from part 1. The pages (T116 to T119) come after part 1 is merged.

- [x] T111 `engineer` **Shapes** (plan, 2 and 3; D3, D9, D10). `packages/shared/src/people.ts`: the completion, its request and
  answers, the two history actions, and the optional `completions` of one person.
  **Check**: unit tests of dates (no 30 February; one day after today in UTC+14 refused) and semester (trimmed, 1 to 40)
- [x] T112 `engineer` **Keeping them** (D8, D9; FR-018, FR-019). `apps/api/src/data/people.ts`: add, remove, and read, as one
  item, in the transaction of `changeMember`. Names come from the class and year level, retired ones too.
  **Check**: `apps/api/tests/integration/completions.test.ts`: approved only for adding; any status for removing; the same one
  twice, also at the same moment; a renamed and a deleted class; number 101 refused; a key repeated
- [x] T113 `engineer` **Routes** (FR-018, FR-020, FR-025; D12). `routes/me/app.ts`, `routes/admin/app.ts`, and the three routes in
  `infra/modules/api/main.tf`.
  **Check**: `access-matrix.test.ts` and new contract tests: every kind of person, both kinds of view, a role view that shows
  nothing of the support person's own; the old shapes accept someone without completions; no completion in a log line
- [x] T114 `engineer` **Deletion** (FR-022). `apps/api/src/data/person-delete.ts` and `scripts/people.ts`: `completions` as a kind
  of its own, no longer counted as history. An empty item still counts as something left.
  **Check**: `person-delete.test.ts` and `scripts/tests/people.test.ts`: counted before, gone after, and with no record
- [x] T115 `engineer` **Restore** (D13; FR-023). `scripts/restore.ts`: the general rule for everything under a person without a
  record, and `completions` in the counts.
  **Check**: `scripts/tests/restore.test.ts` and `integration/restore.test.ts`: back for someone with a record; none without
  one, also after an owner's "no", and what is there now goes
- [X] T116 `engineer` **The account's two pages** (contract, "The Pages of the Account"). The bar "Account pages"; new
  `/account/devices` with "Staying signed in" and the phone note, moved with their words and rules; the ring on both. Small
  lines as for part 3 alone.
  **Check**: web `account`, `kept-sign-in`, and browser `kept-sign-in` and `install`, **moved, not loosened**; staff on
  production inside the installed app: no bar, and the one sentence
- [X] T117 `engineer` **Completed, on Your account** (contract, "Part 3"; FR-020).
  **Check**: web tests for some, none, failed with **Retry**, someone not approved with and without, and a person view
- [X] T118 `engineer` **Completed and its form, in Admin** (contract, "One Person, in Admin"; FR-018).
  **Check**: web tests for each row of the table of words, support staff without buttons, retired ones last, and the focus.
  Browser: recording takes one press for a person with one class; 320 px, 200% text, and the accessibility check
- [X] T119 `engineer` **Words and guides** (FR-024, FR-026). `routes/privacy.tsx`: the two sentences "With Part 3", **exactly** as
  in the spec, and the date. `docs/production.md` and `docs/operations.md`: what is kept, deleted, and restored.
  [The deletion contract](../015-open-sign-up/contracts/deleting-a-person.md), place 4.
  **Check**: `privacy.test.tsx` has both sentences word for word
- [ ] T120 `senior-engineer` **One review, merge, and release to dev.** Look for: a moved test that proves less, and D12.
  **Check**: 3 routes and 1 permission to add and nothing destroyed (the cost check: under USD 0.01); the tests on dev pass
- [ ] T121 **OWNER** Check 6 of the spec, on dev

## C. The Shared Place (no marker). **Blocked** on T105

- [x] T201 `engineer` **The bucket** (contract, "The Bucket"; ADR 0032). `infra/modules/data`, `web` (a variable of its own, in
  `img-src` only), `api` (rights on `people/*` and the name, for `people` and `admin`), and `infra/envs/dev` and `prod`.
  `level` 3 in `compatibility.json` (D17). It can be prepared earlier, but is not merged before T105.
  **Check**: `tofu test` as the contract lists; `csp.test.ts` and `tests/browser/security-headers.ts` know the new address, and
  it is **not** in `connect-src`
- [x] T202 `engineer` **The plan guard** (D17). `scripts/plan-guard.ts`: the bucket, its versions, and the time that `people/` is
  kept.
  **Check**: `plan-guard.test.ts`: delete, replace, forget, versions off, and a shorter time are each refused
- [x] T203 `engineer` **Deletion** (contract, "Deleting a Person"; D15; FR-022). `person-delete.ts` and `scripts/people.ts`: the
  object by its code, as `pictures`; the wait of 15 seconds after closing, once for each run of `delete` and for each person in
  `without-account`; and `LINKS`, as `profileLinks` (`links` is taken by requests to connect Amazon).
  **Check**: a picture with and without a record; no bucket and no picture goes on; no bucket and a record that names one
  stops; the wait comes before the first erasure
- [x] T204 `engineer` **Restore** (contract, "Restoring"; D14, D15; FR-023). `scripts/restore.ts`: the prefix `people/`, the
  contract's two cases, both worked out again after the answers, `private` as in D14 with its line, and the bucket in the
  comparison. Guides: a removed picture or link may return.
  **Check**: added, replaced, removed since; no record; a record without its object; a "no"; private now and not then; no item
  now; run twice; no bucket yet
- [x] T205 `senior-engineer` **One review, merge, and release to dev.** First: has the owner said that T105 passed?
  **Check**: the bucket and settings to add, the header policy changed **in place**, nothing destroyed; the site and course
  pictures work on dev. Done: merged as 6d94055, release run 52850968197

## D. Part 2: Picture and Links (no marker). After B and C

- [x] T211 `engineer` **The rules for links** (plan, 2; FR-014). New `packages/shared/src/profile-links.ts`.
  **Check**: a table of right addresses with what is kept, and of wrong ones: `http:`, `javascript:`, other sites, look-alikes
  (`facebook.com.example`, `x.com@example`, letters of other alphabets), ports, and the sites' own pages (SC-007)
- [x] T212 `engineer` **The links' service** (D1 to D7; FR-013, FR-017, FR-029). New `apps/api/src/data/profile-links.ts`; the
  routes in `me/app.ts`, `admin/app.ts`, and `infra/modules/api/main.tf`.
  **Check**: contract tests for every kind of person and both views. **Byte for byte the same**: one person in Admin, and
  `/api/me/links` in a view, for no item, an empty item, and private links; the 409 for none and private. The record and
  history are untouched by the person's own changes. Integration: the box against a save, two windows, private turned off
  elsewhere
- [x] T213 `engineer` **The picture's service** (contract, "The Routes" and "The Order of Writing"; D3, D11, D12; FR-009, FR-011,
  FR-012, FR-017). New `apps/api/src/data/person-pictures.ts`; `storedPictureSize` takes its limits as input, and course
  pictures keep theirs; the routes; `apps/api/src/local/server.ts` and `tests/browser/server.ts`.
  **Check**: the contract's list of tests; course pictures' tests unchanged; the old shape of `/api/me` accepts someone
  without a picture; no link in a log line
- [ ] T214 `engineer` **The picture on the site** (contract, "Part 2: The Picture"; FR-012). One component for circle, initials,
  and picture; the pencil; the initials until it has loaded; one new try; the present picture stays until the next has
  loaded.
  **Check**: browser, under the real security rules: shown, failed, an old link, a second person after the first, a role view
- [ ] T215 `engineer` **Your picture** (contract; FR-009, FR-010). The square copy in new `features/account/`, made as
  `teach/redraw.ts` makes its own, and shared with it where it is the same.
  **Check**: web tests for each state and problem. Browser: a photo with a place and turned on its side is saved upright, at
  most 256 px and 40 KB, with no details (SC-006)
- [ ] T216 `engineer` **Your links** (contract, "Part 2: The Links"; FR-013, FR-015, FR-016, FR-029). `ui/keep.tsx` gets its label
  from outside.
  **Check**: web tests for each row of the tables; the box does not change what is typed; focus. Browser: 320 px, 200% text,
  and the accessibility check. Nothing is sent to the four sites before a press (the test sees every request)
- [ ] T217 `engineer` **Picture and links, in Admin** (contract, "One Person, in Admin"; FR-017).
  **Check**: "No links to show." for none and private; support staff without buttons; each word and focus
- [ ] T218 `engineer` **Words and guides** (FR-024, FR-026). `privacy.tsx`: every sentence "With Part 2", **exactly**, and the date.
  Small lines of the account's bar for both parts. The guides of T119, the daily copies on dev, the deletion contract, and
  `docs/design/README.md` (the picture).
  **Check**: `privacy.test.tsx`, word for word
- [ ] T219 `senior-engineer` **One review, merge, and release to dev.** Look for: risk 1 of the plan, `PUT` and `DELETE` in a view,
  and an address in a log.
  **Check**: 8 routes to add and nothing destroyed (the cost check: about USD 0.01); the tests on dev pass
- [ ] T220 **OWNER** Checks 3 to 5 of the spec, on dev
- [ ] T221 `product-expert` Accepts the whole spec once, in `verification.md`
- [ ] T222 **OWNER** The production release of all three parts, then `npm run separation:check`

## Order

- **A** beside everything. **B** service now, pages after part 1. **C** after T105 and after B, because both change deletion and
  restore. **D** last.
- T111, T112, T113 in this order; T114 and T115 after T112. T116 before T117. T201 and T202 can be prepared while B is built.
- In D: T211, T212, T213, then T214 before T215 to T217.
