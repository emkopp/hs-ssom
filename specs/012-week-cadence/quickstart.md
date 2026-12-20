# Quickstart: How Often a Class Meets

## On a computer

```powershell
npm run check
npm test
npm run build
npm run test:browser
npm run infra:check
```

The integration tests need DynamoDB Local ([setup](../../docs/setup.md)): `npm run test:integration`.

With `npm run dev`, sign in as a teacher, open a class in **Teach**, and do steps 1 to 5 below.

## On dev, after the release (owner)

Use a class with no weeks, or make one. The dates assume the first date given.

| # | Do | Expect | Covers |
|---|----|--------|--------|
| 1 | Press **Add weeks**, then **Cancel** | "Every week" is chosen, and no date is offered | FR-002 |
| 2 | Choose "Every 2 weeks", 5 weeks, first date 2026-08-10, and add them | Weeks dated August 10, August 24, September 7, September 21, October 5, not open | FR-003, FR-006, SC-001 |
| 3 | Press **Add weeks** again | "Every 2 weeks" is chosen and October 19 is offered | FR-005, FR-007, SC-005 |
| 4 | Choose "Every month" without touching the date | November 2 is offered: the first Monday of the month after October 5, the first Monday of October | FR-004, FR-005 |
| 5 | Change the date to 2026-08-31, ask for 6 | The list shows August 31, September 28, October 26, November 30, December 28, January 25. Press **Cancel** | FR-004 |
| 6 | Press **Add weeks** again | Still "Every 2 weeks": cancelling saved nothing | FR-007 |
| 7 | As a student of the class, open it | Week names and dates as before; nothing about how often | Assumptions |

Delete the weeks added for the check if the class is a real one.
