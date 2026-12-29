---
description: "Task list for part 1 (installing) of the installable app"
---

# Tasks: Installable App, Part 1 (Installing)

**Input**: [plan.md](plan.md), [spec.md](spec.md), [the design](../../design/installable-app.md), "Part 1: installing"

**Grouping**: one pull request, T001 to T006. `[US1]` and `[US2]` name the story in spec.md.

**Who**: `engineer`, `senior-engineer`, or **OWNER**, at the start of each task. T001 to T005 are best done by one engineer,
in order.

## Rules for whoever runs these tasks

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

## Order

T001 → T002 → T003 → T004 → T005 → T006 → T007 → T008. T002, T003, and T004 do not depend on each other. Production is not
in this list.
