# Verification: Reading Progress in the Fast Tracks

## First pull request: the shared code and the Didache

Built on 2026-12-28 (T001 to T010). Pull request 111, merged as f3f3700 after one review that found no problems, and
released to dev on 2026-12-28 with the fast marker (run 52397825290; the plan showed "No changes"). Not accepted: T018.

### Re-check after spec 019 (T001)

The first three rows of the plan's table hold. The documents, the decision record, and the pictures are on `main` or on
this branch, the two Didache fixes gave its chapters no addresses, and the merge markers in VII.6 are as the plan read
them. No decision changed.

### Size of the web app (FR-023 and VIII.3 cost check)

Built files, on disk and compressed with gzip. Files that did not change are left out.

| File | Before | After | Compressed before | Compressed after |
|------|--------|-------|-------------------|------------------|
| Didache script | 74,617 | 78,491 | 26,411 | 27,845 |
| Didache style | 11,491 | 14,829 | 2,804 | 3,378 |
| Main script | 613,041 | 616,629 | 180,786 | 182,349 |
| All scripts, styles, pages, and data | 4,265,471 | 4,276,302 | 1,324,635 | 1,328,185 |

About 3.5 KB more compressed, of the 8 KB allowed for both pull requests. No AWS resource, log, or alarm changed: nothing
under `infra/`, `apps/api/`, `packages/`, or `.github/` differs. No library was added.

### Existing tests that changed

None was removed or loosened.

| Test file | Change to what was there |
|-----------|--------------------------|
| `didache.test.tsx` | Setup only: the page is rendered inside the progress provider, and mocks are restored after each test |
| `auth.test.tsx` | Its description of `Auth` has `accountId()` |
| `fast-tracks.test.tsx` | `open()` also takes a query client |
| `privacy.test.tsx` | The new date of the privacy page, and its new point |
| `tokens.test.ts` | One row for the green |

The rest of each, and `didache.spec.ts`, only gained tests.

### Not checked

- The look by the owner on dev, and coming back the next day on a real phone (T019).
- A high contrast mode, and Safari and Firefox: the browser tests use Chromium.

## Second pull request: Irenaeus

Built on 2026-12-28 (T013 to T015). Not pushed, released, or accepted.

### Re-check after spec 019 (T013)

The other rows of the plan's table hold: `addressOf` names all 173 sections, the address itself says whether it is plain,
a chapter is chosen in `go`, `jump`, the opened address, and Back and Forward, and the rest is as expected. No decision
changed.

### Size of the web app

Built files, compressed with gzip, measured side by side on one computer: `main` as it was before spec 020 (ee0d2a6),
`main` with the first pull request (f3f3700), and this branch.

| What | Before spec 020 | First pull request | This branch |
|------|-----------------|--------------------|-------------|
| All scripts, styles, pages, and `.json` files | 946,053 | 949,572 | 951,207 |

About 1.6 KB more for Irenaeus, and about 5.2 KB for both pull requests, of the 8 KB allowed. No AWS resource, log, or
alarm changed, and no library was added.

### Existing tests that changed

None was removed or loosened.

| Test file | Change to what was there |
|-----------|--------------------------|
| `irenaeus.test.tsx` | Setup only: the page is rendered inside the progress provider, and mocks are restored after each test |
| `irenaeus-layout.test.tsx` | Setup only: the provider around the page, and `Peaks` is given "nothing read" |

`progress.test.ts` and `irenaeus.spec.ts` only gained tests.

### Where the build differs from the pictures

At 50em and narrower, a book button's count is on a line of its own, not at the right of the name as in
`04b-irenaeus-phone-list.png`. At 320 px the four half-width buttons had no room for it there and the fifth did, so the
counts would not have lined up.

### Not checked

- The look by the owner on dev, and coming back the next day on a real phone (T019).
- A high contrast mode, and Safari and Firefox: the browser tests use Chromium.
