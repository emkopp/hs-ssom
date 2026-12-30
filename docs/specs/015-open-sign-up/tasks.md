---
description: "Task list for open sign-up on production"
---

# Tasks: Open Sign-up on Production

**Input**: [plan.md](plan.md) (D1 to D14), [spec.md](spec.md), [deleting a person](contracts/deleting-a-person.md), [text for
the decision records](contracts/decision-records.md)

**Grouping**: by pull request, because each is released and undone by itself. `[US1]` to `[US3]` name the story in spec.md.
**[P]**: can be done at the same time as the other tasks marked so in its phase.

**Who**: `engineer`, `minion`, `senior-engineer`, `product-expert`, or **OWNER**, at the start of each task.

## Rules

- Never write a name, address, ID, or the contact into a file, test, commit, or pull request before the owner has clearly
  allowed it for this repository. Tests use `example.com`.
- The approved words are in spec.md "Wording", letter for letter. The message to students and the note for the
  administrators are **not** approved: put neither anywhere.
- Write nothing about the AWS plan's kind, dates, or credit.
- Agents never run `people`, `restore`, or a release of production, and never touch a `release-prod` run.
- On Windows, run the tests from a folder path with a capital drive letter (`C:`).

## Phase 0: Before the build

- [x] T001 **OWNER** Approve the text in `contracts/decision-records.md`. It holds up the **merge** of pull requests 1, 2, and 4,
  not their building. **Check**: `minion` writes the date into that file, only after the owner's own words

## Phase 1: Pull request 1, delete a person, and restores with real people

- [x] T002 `engineer` Add `isStaff(roles)` to `packages/shared/src/access.ts`, and use it in `supportTarget` (D2). Its own commit,
  first on the branch: pull request 2 starts from it. **Check**: `apps/api/tests/unit/access.test.ts`, the five roles, and
  two roles together
- [x] T003 [US2] `engineer` In `apps/api/src/data/people.ts`: `allByEmail` keeps only `PROFILE` items (plan, "Data Model"), and
  `retire` can be told to refuse staff, by the same read as its write. Meets: FR-011. **Check**:
  `apps/api/tests/integration/people-roles.test.ts`: with a link request for the same address, `findByEmail` finds the person;
  a staff record is refused and unchanged; `create-owner`'s use of `retire` is as before
- [x] T004 [US2] `engineer` Write `apps/api/src/data/person-delete.ts` (D8, D9): look, then the contract's steps 1, 3, 4, and the
  tables' part of 5, for places 4 to 9. Needs T003. Meets: FR-010, FR-012. **Check**: new
  `apps/api/tests/integration/person-delete.test.ts`: every place is empty after it; stopped after each step and run again, it
  finishes; another person with the same address, their mark, and other people's history stay; a record changed meanwhile is
  not deleted
- [x] T005 [P] [US2] `engineer` Write `scripts/person-accounts.ts`: read all accounts, choose those of one person (the contract's
  rules 2 and 3), remove the connection, delete, and ask again (D10, D11). Meets: FR-010. **Check**: new
  `scripts/tests/person-accounts.test.ts`: password, Amazon, both, and unfinished; more than one page of accounts; an account
  of someone else that shows this address from Amazon is named and not touched; "not found" counts as done
- [x] T006 [US2] `engineer` In `scripts/people.ts`: `delete` and `without-account` as in the contract, `import` on production as
  `new` (D7), the usage text, and the comment at the top. Needs T002, T004, T005. Meets: FR-006, FR-009 to FR-011, FR-014.
  **Check**: `scripts/tests/people.test.ts`: nothing is changed without the typed word, in CI, or without a terminal; staff
  are refused in both commands; what is left gives exit code 1; `without-account` never deletes an account. The present test
  "adds accounts as waiting" changes to `new`. `apps/api/tests/integration/people-queue.test.ts`: a person with such a record
  gives a name and is in the queue
- [x] T007 [P] [US2] `engineer` In `scripts/restore.ts`: write back nothing about a person who gets no record (D13), and name the next
  two commands at the end. Meets: FR-014, SC-004. **Check**: `scripts/tests/restore.test.ts`: after a "no", no history and no
  reserved address come back, and the counts and the comparison are right; after a "yes", all of it does
- [x] T008 [P] [US2] `engineer` The guides and records of this part. Meets: FR-006, FR-012 to FR-015. **Check**: `gate`; every command in them is in the usage text
  - `docs/production.md`: a section "Deleting a person" (check the request by writing to the account's address, run it, what
    stays, answer within 30 days, no name or address in the repository), and "Restoring data" in the order of FR-015
  - `docs/operations.md` "People": the two commands on dev, and that the daily copies hold a deleted person for up to 31 days
  - `docs/adr/0028-recovery-by-export-and-file-versions.md`: the approved text. **Blocked by T001**
  - `docs/specs/014-production/`: the sentence about closing the site in `plan.md` and `research.md` (R12), and the rows of
    `import` and `restore` in `contracts/commands.md`
- [x] T009 `engineer` Open pull request 1, with everything in this folder. High-risk, `[fast ci]`, with the reasons from plan.md
  "Delivery". **Check**: `gate`
- [x] T010 `senior-engineer` One review: whom `delete` can reach, D10, stopping halfway, staff, what `restore` leaves out, and
  private details. Merge, and release to dev. **Check**: "No changes" but for the functions' code
- [x] T011 [US2] **OWNER** Try deletion on dev, with people made for it: one with a password, one with Amazon, one with both, and one who
  never entered the code. For each: `show`, `delete`, `delete` again, look under **People**, and sign in. Sign up again with
  the one that had both, by Amazon. **This is the only proof of D11.** Meets: SC-003, story 2. **Check**: "Nothing is left"
  four times, and a new person who waits. `minion` records the results in `verification.md`, with no address

## Phase 2: Pull request 2, production's pages, the staff rule, and the live check

Can be built at the same time as Phase 1, from T002's commit. It is merged after pull request 1.

- [x] T012 `engineer` The field `environment` (D1): `packages/shared/src/config.ts`; `scripts/publish-web.ts` from its argument, and
  `scripts/status.ts`; `useEnvironment()` in `apps/web/src/auth/use-auth.ts`; the settings in the tests, and in
  `tests/browser/server.ts` a way to choose it, as `/test/sign-up/:setting` does. **Check**: `scripts/tests/delivery.test.ts` and
  `publish-web.test.ts`: `dev` and `prod` come from the argument; `apps/web/tests/config.test.ts`: without the field the file
  is not valid
- [x] T013 [P] [US3] `engineer` The staff rule (D3), in `apps/web/src/routes/stay-signed-in.tsx`, `routes/signed-in.tsx`,
  `routes/public-header.tsx`, and `features/account/account-page.tsx`. Change nothing in `auth.ts` or `kept.ts`. Needs T002 and
  T012. Meets: FR-016, FR-020, SC-005. **Check**: `apps/web/tests/kept-sign-in.test.tsx` and `account.test.tsx`: five roles in
  both environments; teacher and administrator together; a support view; a kept sign-in of new staff is dropped at the home
  page and at an inner page, and the tab stays signed in. One test in `tests/browser/kept-sign-in.spec.ts`
- [x] T014 [P] [US1] [US2] `engineer` The words. Meets: FR-007, FR-008, FR-019. **Check**: `apps/web/tests/privacy.test.tsx`: the whole
  text for dev, for production, and while the settings load or fail (D4); no placeholder. `home.test.tsx`: the sentence while
  open, and not while closed
  - `apps/web/src/routes/privacy.tsx`: only the first paragraph and the two sentences about notes differ between dev and
    production. **The first paragraph of "Your choices" stays as today**; the approved second paragraph comes after it
  - `apps/web/src/routes/home.tsx`: the sentence about the code
  - `docs/specs/006-amazon-sign-in/contracts/pages-and-text.md`, and the home page's words in 014's `contracts/sign-up.md`
- [x] T015 [P] [US1] `engineer` The live check for both settings (D5), in `scripts/live-check.ts`. Meets: FR-005, SC-007. **Check**:
  `scripts/tests/live-check.test.ts`: every present case for `closed` stays as it is; with `open`, the only sign-up request
  has a password under 12 characters, `InvalidPasswordException` passes, and `NotAuthorizedException`, an accepted sign-up, and
  a `config.json` that says closed each fail; an unknown or missing setting fails
- [x] T016 [P] [US1] `engineer` The alarm follows the setting (D6), in `infra/envs/prod/main.tf`. **`sign_up` stays `closed`.** Meets:
  FR-004. **Check**: `infra/envs/prod/tests/prod.tftest.hcl` unchanged and passing, and the plan has no change
- [x] T017 [P] [US1] [US3] `engineer` The guide and records of this part. Meets: FR-003, FR-004, FR-017, FR-018. **Check**: every link works,
  and nothing in it is only true once sign-up is open, unless it says so
  - `docs/production.md`: closing sign-up, both ways, and what closing does not do; what to do at a sign-up alarm, with the
    case that is no fault (plan, "Observability"); where people who wait are found, each school day by both administrators, and
    that nobody is told; how to add the second administrator while closed (`create-owner`, sign in, `make-admin`)
  - `docs/adr/0031-keeping-a-sign-in-on-a-device.md`: the approved text (**blocked by T001**); FR-028 in spec 021
- [x] T018 `engineer` Open pull request 2. High-risk, no marker. "Last updated" is the day of the pull request. If the owner has given
  the contact, T020 is part of it, and Phase 3 falls away. **Check**: `gate`
- [x] T019 `senior-engineer` One review: D3, D5, that dev's behavior is the same, and private details. Merge after pull request 1, and
  release to dev in full. Tell the owner to run `npm run status -- dev` once, for `npm run dev`. **Check**: "No changes" in the
  plan, and the end-to-end tests pass

## Phase 3: Pull request 3, the contact

- [x] T020 [US2] **Done in pull request 2**: the owner gave the contact and their clear yes on 2026-12-29
  ([Open before the opening](spec.md#open-before-the-opening)), so there is no pull request 3. In it:
  the approved first paragraph of "Your choices" in `apps/web/src/routes/privacy.tsx`, the same in 006's contract, and "Last
  updated" as the day planned for the production release. Not high-risk, no marker. Meets: FR-008. **Check**:
  `apps/web/tests/privacy.test.tsx` with the whole paragraph
- T021 falls away: T019 merges and releases the contact too. It also gives the owner the full commit ID for T023, once the
  run is complete and the bundle is kept

## Phase 4: The owner prepares production, still closed

- [x] T022 **OWNER** Settle [what is open before the opening](spec.md#open-before-the-opening): whether all students are adults (answered
  on 2026-12-29: yes), the contact, who the second administrator is, that the AWS plan suits production together with row 5, and the four fast track
  reviews. A review that changes words is a pull request of its own, before T023. **Settled on 2026-12-29**; the second
  administrator is not set up (T024)
- [x] T023 **OWNER** [Release](../../production.md#releasing) the version of T021, or of T019 with the contact in it. Expect sign-up still
  closed, and only changed function code in the plan. **Check**: `product-expert` reads production's privacy page sentence by
  sentence (SC-006)
- [ ] T024 [US3] **OWNER** Set up the second administrator, and check that they open `/admin`. Neither of you is asked about staying
  signed in. Meets: FR-017. **Put off until after the beta** by the owner's decision of 2026-12-29
  ([Open before the opening](spec.md#open-before-the-opening)): not done, and it does not hold up the opening
- [x] T025 **OWNER** Get one [test alert](../../production.md#test-alerts) from production (014, T069)
- [x] T026 [US2] **OWNER** Practise one restore on production (014, T070), with the new steps: `without-account` and `import` after it.
  Before it, make a practice account with `create-owner`, and delete it with `delete`, so that the restore brings it back. If it
  asks about that account, answer `yes`.
  Meets: FR-014, SC-004. **Check**: `without-account` shows it, removes it, and then says that every record has an account
- [x] T035 `engineer` The words the owner accepted after the four fast track reviews, as a pull request of its own:
  [Accepted before the opening](spec.md#accepted-before-the-opening). Sign-up stays closed. **Check**: `gate`, with the
  whole privacy page, the text checksums, and the boxes at their chapters
- [x] T027 `minion` Record T022 to T026 in `verification.md` and in 014's tasks: dates and results, no name or address. It goes in with
  pull request 4

## Phase 5: Pull request 4, the opening

Every item under "Open before the opening" in spec.md was settled by the owner's own words on 2026-12-29.

- [x] T028 [US1] `engineer` `sign_up = "open"` in `infra/envs/prod/main.tf`, and its comment. In `prod.tftest.hcl`: open, and six alarms
  on seven metrics. No other code. Records: the approved text in `docs/adr/0029-closed-sign-up.md`; 014's
  `contracts/sign-up.md`; row 6 in 014's `contracts/access.md`, with the owner's acceptance of rows 5 and 6 and its date. Meets:
  FR-001, FR-002. **Check**: `gate`, and the plan preview is as in plan.md "Infra Changes"
- [ ] T029 `senior-engineer` One review: only the setting, the alarm, and their tests change. Merge with no marker, and release to dev in
  full. **Check**: "No changes" on dev. Give the owner the commit ID, the expected production plan, and the version that is the
  way back
- [ ] T030 [US1] **OWNER** Release it to production. Stop if the plan replaces or destroys anything. **Check**: the live check passes with
  "open", and there is no new account
- [ ] T031 [US1] **OWNER** [The check after opening](spec.md#the-owners-check-after-opening), all 8 tries. If one fails, return to the
  previous version. Meets: SC-001, SC-002, SC-005

## Phase 6: Close

- [ ] T032 `product-expert` Accept the spec against its success criteria and "Done When". The month's cost is read from AWS Billing
  (SC-008)
- [ ] T033 `minion` Pull request 5, `[skip ci]`: `verification.md`, the ticks here, the spec's status, `README.md`, and 014's
  mentions of spec 015
- [ ] T034 **OWNER** Approve and send the message to students, and the note for the administrators

## Dependencies

```text
T001 → merges of T010, T019, T029
T002 → T003 → T004 → T006 → T009 → T010 → T011
T005 → T006;  T007, T008 → T009
T002 → T012 → T013, T014, T015, T017 → T018 → T019 (after T010) → T020 → T021
T016 → T018
T011, T021, T022 → T023 → T024, T025, T026 → T027 → T028 → T029 → T030 → T031 → T032 → T033
```

## At the same time

- Two `engineer` agents, each in its own worktree: one for Phase 1, one for Phase 2, once T002 is committed.
- In Phase 1: T005, T007, and T008 beside T003 and T004. In Phase 2: T013 to T017 after T012, and T016 at any time.
- Both parts change `docs/production.md`, in different sections: pull request 2 is brought up to date after 1 is merged.
- The owner can do T001, T022, and T025 now.

## Stories

| Story | Built in | Shown by |
|---|---|---|
| US1 Ask to join | T014 to T017, T028 | T030, T031 |
| US2 Deletion, and what is kept | T003 to T008, T014, T020 | T011, T026, T031 |
| US3 Staff accounts | T002, T013, T017 | T024, T031 |

The smallest useful part is Phase 1: the privacy page already promises deletion.
