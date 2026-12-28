# Verification: Reading Progress in the Fast Tracks

## First pull request: the shared code and the Didache

Built on 2026-12-28 (T001 to T010). Not pushed, released, or accepted.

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
