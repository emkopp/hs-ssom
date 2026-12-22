# Quickstart: Class Cleanup

## On a computer

```powershell
npm run check
npm test
npm run build
npm run test:browser
npm run infra:check
```

The integration tests need DynamoDB Local ([setup](../../docs/setup.md)): `npm run test:integration`.

With `npm run dev`, sign in as an administrator, and do steps 1 to 7 below. Files work locally until the
server stops.

## Before the release (owner)

The new function needs one more right in the cap on functions ([R2](research.md)). After merging and
**before approving the release**, follow [Later bootstrap changes](../../docs/setup.md#later-bootstrap-changes).
**Expect** one policy to change, the permissions boundary, with one new statement, `ListCourseFiles`.
Nothing else. If this is skipped, nothing can be deleted, and nothing is lost: the numbers cannot be loaded.

## On dev, after the release (owner)

| # | Do | Expect | Covers |
|---|----|--------|--------|
| 1 | Add a class "Delete me". In Teach, add 2 weeks, a text with a picture, and a PDF | An active class has no Delete button | FR-001 |
| 2 | Retire it, then press **Delete** | "2 weeks, 1 text, and 2 files" | FR-002 |
| 3 | Type "no", then press Escape | **Delete for good** cannot be pressed. Nothing changed | FR-003 |
| 4 | Retire a class that has people, and press **Delete** | The number of people, no names, no way to go on. Restore the class | FR-004 |
| 5 | Open the dialog for "Delete me". In a second tab, rename it. Then confirm in the first | It changed, nothing was deleted | FR-005 |
| 6 | Type "delete" and confirm | After about 10 seconds it is gone from the list and from Teach | FR-006, FR-010, SC-001 |
| 7 | Open another class with its files | As before | FR-008, SC-002 |
| 8 | As a support person, open the page | The lists, with no Delete | FR-011 |

Then use it for the real cleanup. Take the test users out of a class before deleting it. The tests after a
release need them to be guests or students, not to be placed in a certain class.
