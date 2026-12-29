---
description: "Task list for the installable app: part 1 (installing) and part 2 (staying signed in)"
---

# Tasks: Installable App

Part 1 is T001 to T008. [Part 2](#part-2-staying-signed-in) is T009 to T020.

# Part 1: Installing

**Input**: [plan.md](plan.md), [spec.md](spec.md), [the design](../../design/installable-app.md), "Part 1: installing"

**Grouping**: one pull request, T001 to T006. `[US1]` and `[US2]` name the story in spec.md.

**Who**: `engineer`, `senior-engineer`, or **OWNER**, at the start of each task. T001 to T005 are best done by one engineer,
in order.

## Rules for part 1

- Build nothing of part 2: no box, no kept sign-in, no privacy text. Do not touch `apps/web/src/auth/` or `infra/`.
- The words are in spec.md "Wording", part 1, letter for letter.
- No new library, `style=`, or `<style>`. Use the design tokens.
- Do not loosen a present test. The one exception is named in T003.
- On Windows, run the tests from a folder path with a capital drive letter (`C:`). With a small one, Vitest finds no tests.

## Phase 1: Icons and delivery

- [X] T001 [US1] `engineer` Write `scripts/app-icons.ts` and the `icons` script in `package.json` (D1), run it, and add the
  four PNGs in `apps/web/public/icons/`, `apps/web/public/manifest.webmanifest`, and the three tags in
  `apps/web/index.html` (plan.md D2, "The manifest"). In `docs/design/README.md`, say that the PNGs are made from the two
  SVGs with `npm run icons`. Meets: FR-001, FR-002, FR-004, FR-027. **Check**: new `scripts/tests/app-icons.test.ts`, as in
  the first row of plan.md "Test strategy". It also proves that there is no `theme-color` tag and no `viewport-fit`
- [X] T002 [US1] `engineer` Add `webmanifest` and `png` to `CONTENT_TYPES` in `scripts/publish-web.ts` (D3), and change
  nothing else there. Meets: FR-003, SC-004. **Check**: `scripts/tests/delivery.test.ts`: in the table of uploads,
  `manifest.webmanifest` as `application/manifest+json` and `icons/app-192.png` as `image/png`, both `no-cache`; in "leaves
  the file path alone", `/manifest.webmanifest` and `/icons/app-192.png`

## Phase 2: In the pages

- [X] T003 [US1] `engineer` Write `apps/web/src/ui/load-again.tsx` and `ui/page-load.ts` (D6, D7), and put the button by
  the five messages: `ui/page-frame.tsx` ("Sign-in is not available right now."), `routes/auth-status.tsx`,
  `routes/on-demand.tsx`, and `chapter.tsx` and `search-box.tsx` in `features/fast-tracks/irenaeus/`. In the first three it
  stands below the message, 12 px apart, and is not stretched. On the home page, which has no margins of its own, the first
  message and its button get the page's usual ones. In Irenaeus it stands to the right of **Try again**, as the design says.
  Meets: FR-007, FR-025. **Check**: the present test of each message in `home`, `auth`, `fast-tracks`, and
  `irenaeus.test.tsx` also finds **Load again**, and pressing it reloads once. **The one narrowed check**: "still shows its
  content, with a notice, when sign-in is not available" in `home.test.tsx` expects every button but **Load again** to be
  off, and that one to be on
- [X] T004 [US1] [US2] `engineer` Three small changes. Meets: FR-005, FR-009, FR-010.
  - The note: `features/account/install-note.tsx`, last in `account-page.tsx`, with its style in `account.css` and
    `lib/installed.ts` (D5). The design's "The help note on Your account" gives the headings and spacing
  - The link back to the week in `features/courses/item-page.tsx` and `features/teach/document-page.tsx`: one shared
    class in `ui/page-frame.css`, as the design's "Ways back" gives it
  - The bottom padding of `.notebox` and `.ir-notebox`, as the design's "Notch and home bar" gives it, and the new
    sentence at the end of the paragraph in `AboutProgress`, `features/fast-tracks/progress/pieces.tsx`

  **Check**: `account.test.tsx`: the note's words and headings, last on the page, for each status and in a support view; not
  there when `matchMedia` says standalone; there when `matchMedia` does not exist. `didache.test.tsx`: the whole paragraph,
  with the new sentence
- [X] T005 `engineer` Write `tests/browser/install.spec.ts`, and add `.webmanifest` and `.png` to the types in
  `tests/browser/server.ts`. Needs T001 to T004. Meets: FR-001, FR-009, FR-025, SC-011. **Check**: it passes, with:
  - `Page.getAppManifest`, through Playwright's `newCDPSession`, finds the manifest's address from the home page with no
    errors, and the page can load all four icons as pictures; nothing is blocked
  - both links back, reading and teaching, are at least 44 px high
  - at 320 px wide, Your account with the note, and the home page with `/config.json` failing: no sideways scrolling, each
    button is at least 44 px high, and `@axe-core/playwright` finds nothing

## Phase 3: Release and try

- [X] T006 `engineer`, then `senior-engineer` The engineer commits and opens the pull request, and the senior-engineer reviews
  it once, only the three parts in plan.md "Delivery", and merges it. **Leave `docs/adr/0031-…` out of the pull request, but
  do not delete it**: add files by name. The description says: high-risk and why, marker `[fast ci]` and why, cost about
  USD 0, no infrastructure change, nothing for the owner to do before the release. Needs T001 to T005. **Waits before the
  merge, not before building**: the owner's yes to "Leave Open as Web App on" in the note. Without it, the note uses the
  words approved before: "Choose Share, then Add to Home Screen, then Add." **Check**: `gate` passes
  **Done**: pull request 113, merged as 5fb44f4. The iPhone sentence was not approved yet, so it was left out
- [X] T007 `senior-engineer` Release to dev with `merge-and-release`. The plan must show no change to a resource beyond what
  every release shows. This is also the cost and observability check (VIII.3): no new resource, log, or alarm. Needs T006.
  Meets: FR-003, SC-004. **Check**: the release and its smoke test pass, and then, read only, at dev's address:
  - `curl -sI` gives 200 and `application/manifest+json` for `/manifest.webmanifest`, and 200 and `image/png` for the four
    icons, all with `cache-control: no-cache`
  - `/icons/none.png` gives an error, and not `text/html`

  **Done**: [verification.md](verification.md#release-to-dev-t006-t007)
- [ ] T008 **OWNER** On an iPhone and an Android phone, do tries 1 to 6 of [the spec's
  list](spec.md#the-owners-try-on-real-phones) on dev. In the app, also see that Your account does **not** show the note. Say
  whether you like the icon and the words. Needs T007. Meets: SC-001, SC-002, SC-003, FR-002, FR-005, FR-006, FR-008,
  FR-010. **Check**: each result is as the list expects. If tries 2 or 3 fail, part 2 waits. If try 4 shows something
  covered, it goes back to the design

  **Partly done, so not ticked.** The owner wrote on 2026-12-28: "all three work on my phone, start part 2". The three:
  signing in with a password, signing out, and signing in with Amazon, each ending back in the app. That is one phone, and
  they did not say which kind. **Not reported**: the other kind of phone, Amazon with and without its own app, and tries 1,
  4, 5, and 6

## Order

T001 → T002 → T003 → T004 → T005 → T006 → T007 → T008. T002, T003, and T004 do not depend on each other. Production is not
in this list.

---

# Part 2: Staying Signed In

**Input**: [plan.md, part 2](plan.md#part-2-staying-signed-in), [spec.md](spec.md), [the design, part
2](../../design/installable-app.md#part-2-staying-signed-in), [ADR 0031](../../adr/0031-keeping-a-sign-in-on-a-device.md)

**Grouping**: one pull request, T009 to T014, by one engineer, in order. `[US3]` and `[US4]` name the story in spec.md.

## Rules for part 2

- The words are in spec.md "Wording", part 2, letter for letter.
- **Do not edit `apps/web/tests/auth.test.tsx`.** If it fails, the empty box no longer works as today.
- Follow plan.md "Keeping the token private" everywhere, also in tests. Do not tick the box on `localhost:5173`, where every
  project shares one storage.
- No new library, and no change in `infra/`, to the security policy, or to `package.json`.
- Do not loosen a present test. The ones to change are named in T011, T012, and T014.
- If a case is in neither the plan nor the design, stop and hand it back.

## Phase 4: Build

- [X] T009 [US3] [US4] `engineer` Write `apps/web/src/auth/kept.ts`, and change `auth.ts`, `use-auth.ts`, and `send()` in
  `features/notes/api.ts` (D8 to D15, "The states", "Cognito's three answers", "Several tabs, and the other cases"). `Auth`
  gets: the state with a way to subscribe, `retry()`, `signIn({ keep })`, `signUp({ keep })`, `kept()`, `keptUntil()`, and
  `setKept()`. Meets: FR-013 to FR-021, FR-023, FR-024, FR-028. **Check**: `auth.test.tsx` passes unedited, and new
  `apps/web/tests/kept-sign-in.test.tsx` proves:
  - ticked: the entry holds only `v` and the refresh token, and a new tab is signed in after one renewal; empty: no entry
  - the address of the sign-in page holds neither the tick nor a token
  - `invalid_grant` removes the entry; a time-out, no connection, 429, 500, an answer that is not JSON, and another `error`
    each leave it, at opening and at a later renewal; `retry()` then signs in
  - a removed, replaced, or cleared entry ends a marked tab, by event and at the next request without an event; a renewal that
    answers afterward brings nothing back; an ordinary tab goes on
  - signing out removes the entry before it revokes, and revokes both tokens when they differ; it also works when revoking
    fails
  - a new sign-in, ticked or empty, revokes the one it replaced; connecting Amazon carries the choice over
  - storage that throws, is full, or forgets gives an ordinary sign-in; a broken entry, or one with another `v`, is removed
  - `signIn()` without a choice does nothing in the four states of D13, and first checks an entry that has appeared
  - after a refusal and after a failure, the token is not in the console, the document, the address, or the query cache
  - the 7 days equal `refresh_token_validity` in `infra/modules/auth/main.tf`
- [X] T010 [US3] [US4] `engineer` Write the box, `apps/web/src/ui/keep.tsx` and `keep.css`, from the design's "The box". Use it
  in `routes/signed-in.tsx` for the states of an inner page, in `features/notes/notes-page.tsx`, and in
  `routes/auth-callback.tsx` above **Try again**. While sign-up is closed, that page has no **Try again**, so it gets no box.
  Messages, roles, and focus: the design's "Sign in again, and signed out in another tab". Needs T009. Meets: FR-011,
  FR-012, FR-016, FR-017, FR-020, FR-025. **Check**: `kept-sign-in.test.tsx`: each state's message, role, and buttons; the box
  is empty and comes before the button; ticking it reaches the sign-in; in "You are signed out." the header has no links; the
  focus goes to the title only if what had it is gone
- [X] T011 [US3] `engineer` Change `routes/home.tsx`: the box in the panel, no buttons in the header, and the states, in the
  design's order. The last **Sign up** follows the same box. Needs T010. Meets: FR-011, FR-012, FR-016, FR-017. **Check**:
  `home.test.tsx`: with an entry, "Loading…" is there from the first drawing until the answer, and never a visitor's button;
  every state; the box works while sign-in gets ready, and keeps what was chosen. **Two present tests change**, only for the
  header: "offers a visitor "Sign up" first, then "Sign in", with the note" expects both buttons in the panel, none in the
  banner, and two main buttons; "offers a visitor only "Sign in", and says that sign-up is not open yet" expects one **Sign
  in**, in the panel
- [X] T012 [US3] [US4] `engineer` Your account and Privacy. Needs T009. Meets: FR-012, FR-015, FR-022, FR-026.
  - `features/account/staying-signed-in.tsx`, in `account-page.tsx` after "Class and year" and before the help note, as the
    design's "Your account" gives it; not in a support view
  - `routes/privacy.tsx`: the new point, last in "Who can see it", and `UPDATED` as the date of the release to dev. If that
    date moves, T014 corrects it before the merge

  **Check**: `account.test.tsx`: empty, ticked with the date, clearing, the browser that keeps nothing, a date that cannot be
  read, and not in a support view, where the help note stays. `privacy.test.tsx`: the whole point and the date
- [X] T013 `engineer` Change the texts that part 2 makes wrong (D16). Say in each that spec 021 changed it. Needs T011, T012.
  - `docs/specs/001-walking-skeleton/contracts/web-and-auth.md`: the "Token storage" row, and the sentence on signing out
  - `docs/specs/008-bright-flame-branding/contracts/pages-and-text.md`: the header's visitor row, and the headline panel
  - `docs/specs/006-amazon-sign-in/contracts/pages-and-text.md`: the new point in "Who can see it", and the date
  - `docs/specs/014-production/contracts/sign-up.md`: the "Home, header" row
  - `docs/design/README.md`: the header in the home page's order

  **Check**: `gate`, which checks the links. The senior-engineer compares the words in T014
- [X] T014 [US3] [US4] `engineer`, then `senior-engineer` Write the tests in real browsers, and open the pull request.
  Needs T009 to T013. Meets: FR-025, SC-006, SC-007, SC-009, SC-010, SC-011.
  - New `tests/browser/kept-sign-in.spec.ts`, with Cognito's addresses answered by the test: three tabs with one kept sign-in,
    signed out in one, and none shows anything private; a slow answer shows "Loading…" and no visitor's button; a refused and
    an unreachable answer; the home page, "You are signed out.", and Your account at 320 px, by keyboard, with `axe`, and with
    44 px to tap; nothing blocked by the security rules
  - `tests/e2e/member.spec.ts` and `notes.spec.ts`: after signing out, look for **Sign in** in the region "Come hungry. Leave
    on fire.", not in the banner. Change nothing else in the present steps
  - `tests/e2e/member.spec.ts`, one new step for one role: tick the box on Your account, and a new tab is signed in without
    being asked. Sign out in one, and the other says "You are signed out.". Put the old entry back inside the page, open the
    home page, and real Cognito refuses it: the visitor's page, and the entry is gone. The value never leaves the page. This
    runs only in T015; type checking is its check here
  - The engineer commits and opens the pull request. Its description says: high-risk and why, **no marker** and why, USD 0, no
    infrastructure change, nothing for the owner to do before the release
  - The senior-engineer reviews once, only the eight points in plan.md "Delivery (part 2)", and merges it

  **Check**: `gate` passes

  **Done**: pull request 115, `gate` passed, merged as 893f9bf

## Phase 5: Release and try

- [X] T015 `senior-engineer` A **full** release to dev with `merge-and-release`. Needs T014. Meets: SC-006, SC-007. This
  is also the infrastructure, cost, and observability check (VIII.3): the plan shows no change beyond what every release
  shows, and no new resource, log, or alarm. **Check**: the release passes with its end-to-end tests, the new step among
  them. Record it in [verification.md](verification.md)

  **Done**: [verification.md](verification.md#release-to-dev-t014-t015)

## Phase 6: Ask after signing in

The change the owner chose after seeing T015 on dev. One pull request, T017 to T019, by one engineer, in order. The rules for
part 2 hold, with two differences: `auth.test.tsx` and other present tests may change **only** as plan.md "Tests that change"
lists, and `apps/web/src/auth/kept.ts` is not touched.

- [X] T017 [US3] `engineer` Take the box out from before signing in, as plan.md "What goes away" lists it: `auth/auth.ts` (D12,
  D13), `ui/keep.tsx` and `keep.css`, `routes/home.tsx` with the header's buttons and `styles/home.css`, `routes/signed-in.tsx`,
  `routes/auth-callback.tsx` (only its box), and `features/notes/`. Meets: FR-011 (its last sentence), FR-016, FR-017, FR-018,
  FR-031. **Check**: `home.test.tsx` and `kept-sign-in.test.tsx`, changed as listed; **Sign in again** leaves for the sign-in
  page in each of the three states; `auth.test.tsx` passes without an edit up to here
- [X] T018 [US3] [US4] `engineer` Write the question: `routes/stay-signed-in.tsx` at `/signed-in`, its route in `router.tsx`, and
  the simpler way on in `auth-callback.tsx` (plan.md "Where it lives", and the design's "The question"). Needs T017. Meets:
  FR-011, FR-012, FR-013, FR-022, FR-025, FR-029, FR-030, SC-012. **Check**: `auth.test.tsx` and `landing.test.tsx`, changed as
  listed; a row for `/signed-in` in `frame.test.tsx`; and in `kept-sign-in.test.tsx`:
  - after signing in and after a new account: the words, the focus on the title, no entry yet, and nothing chosen
  - **Yes** writes the entry and leads on; **Not now** writes nothing and leads on; each to Courses or Your account, as the
    account has it, and Back does not lead to the question
  - loaded again: asked again; with a kept sign-in and in a support view: led on without the question; signed out: the sign-in
    page; an account that cannot be loaded: the message and **Retry**
  - connecting Amazon: `/account`, not asked
  - a browser that keeps nothing: the message with `role="alert"`, the focus still on **Yes**, and both buttons working
- [X] T019 [US3] [US4] `engineer` Finish and open the pull request. Needs T018. Meets: FR-025, FR-026, SC-006, SC-011.
  - `tests/browser/kept-sign-in.spec.ts`: sign in through the made-up Cognito, and answer the question by keyboard at 320 px,
    with `axe`, 44 px to tap, and nothing blocked by the security rules; Back after **Yes** does not show it again
  - `tests/e2e/sign-in.ts` and the one step in `member.spec.ts`, as listed. Type checking is their check here; T020 runs them
  - `routes/privacy.tsx` and `privacy.test.tsx`: the two proposed phrases, and `UPDATED` as the day of the release. **After the
    owner's yes**, take the words "They wait for the owner" out of
    `docs/specs/006-amazon-sign-in/contracts/pages-and-text.md`
  - `verification.md`: the proof, and the list of changed and removed tests
  - The description says: high-risk and why, the removed tests and why, **no marker** and why, USD 0, no infrastructure change,
    and that the merge waits for the owner's yes to the privacy words

  **Check**: `gate` passes

  **Done**: pull request 116. The owner approved the privacy words on 2026-12-28, and the 006 contract has them:
  [verification.md](verification.md#the-question-after-signing-in)
- [X] T020 `senior-engineer` Review once, only the eight points in plan.md "Delivery of the change"; merge; and release to dev in
  full with `merge-and-release`. This is also the infrastructure, cost, and observability check (VIII.3). Needs T019.
  The owner's yes to the two phrases of the privacy point was given on 2026-12-28. Meets: FR-026, SC-006, SC-007,
  SC-012. **Check**: the plan shows no change beyond what every release shows, the end-to-end tests pass, and the date on the
  privacy page is the day of the release

## Phase 7: The owner's tries

- [ ] T016 **OWNER** On a phone, in the app on dev, do tries 7 to 11 of [the spec's
  list](spec.md#the-owners-try-on-real-phones). Try 10 takes 8 days. Try 11 is only to learn what happens: note the result.
  Also look over the words and the box. Needs T020. Meets: SC-005, SC-008, SC-010, FR-014. **Check**: each result is as the
  list expects. **If try 10 says "Your account could not be loaded."**, Cognito refuses an old token in another way than a
  revoked one: it goes back to the senior-engineer, for plan.md "Cognito's three answers"

  **Partly done, so not ticked.** After pull request 116 was on dev, the owner wrote: "all of the devices worked". They did
  not name the devices or the tries. Try 10 needs 8 days, so it is still open, and the result of try 11 was not given

  **Waits**: the owner looked at the box on dev and asked for a page after signing in instead. The tries are now written
  for that page, so do them after its release

## Order of part 2

T009 → T010 → T011 → T012 → T013 → T014 → T015 → T017 → T018 → T019 → T020 → T016. T012 needs only T009.
Nothing here waits for the open tries of T008. Production is not in this list.
