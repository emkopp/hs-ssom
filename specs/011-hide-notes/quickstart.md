# Quickstart: Hide Notes

## On a computer

```powershell
npm run check
npm test
npm run build
npm run test:browser
npm run infra:check
```

The integration tests need DynamoDB Local ([setup](../../docs/setup.md)): `npm run test:integration`.

**The switch works both ways** (Story 2, FR-008): set `NOTES_SHOWN` to `true` in
`packages/shared/src/notes-shown.ts` and run `npm run dev`. Sign in: the Notes link is back, and a note can
be added. Set it to `false` again: the link is gone, and `/notes` leads to Courses or the account page. Set
it to `true` once more: the note is still there. Leave it at `false`.

## On dev, after the release (owner)

Before the release, add a note as yourself, so that there is one to keep.

| # | Do | Expect | Covers |
|---|----|--------|--------|
| 1 | Open the home page signed out | "For students" describes courses | FR-005 |
| 2 | Sign in | You arrive at Courses; no Notes link in the menu, on the home page, or on your account page | FR-001, FR-002 |
| 3 | Open `/notes` | You arrive at Courses | FR-003 |
| 4 | As a student with a class, sign in and press the class | This week's page, in one press | SC-003 |
| 5 | As a guest, sign in | The account page: "Your account is approved." | FR-002 |
| 6 | As support, view the site as a student | No Notes link | FR-001 |
| 7 | Read `/privacy` | The new words and date | FR-005 |

The release's own tests check that the notes service refuses a signed-in member (SC-002).

## Showing notes again, some day

Follow "Showing notes again" in [docs/operations.md](../../docs/operations.md), which this feature adds.
