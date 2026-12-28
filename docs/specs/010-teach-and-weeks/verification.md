# Verification: spec 010

## PR 1, weeks: before the pull request (2026-12-19)

| Check | Result |
|-------|--------|
| `npm run check` | Pass |
| `npm test` | Pass (2,631 tests) |
| Integration tests, on a separate local database | Pass (132 tests) |
| `npm run build` | Pass |
| `npm run test:browser` (new) | Pass (4 tests) |
| `npm run infra:check` | Pass |
| `tofu plan` for dev (read-only) | 3 to add, 7 to change, 2 to destroy |

The browser tests use the built site with its real security headers and the real course service over
a table in memory. They cover the main journey: add weeks, write, open, and read as a student. Every
page on the way had no serious accessibility fault and no sideways scrolling, at 320 and 1280 pixels
wide, and the security rules blocked nothing. A second test does the week controls by keyboard only.

The plan changes only what was expected. It adds the new route, updates the two views, and replaces
their two saved queries, which Athena cannot change in place: that is the 2 to destroy. It gives new
code to five functions, because they share the changed rules. No stored data is touched.

- **Alarms, logs, and tracing**: the new route uses the existing courses function, so its logs,
  tracing, and the alarm for failed API requests cover it. Nothing was added.
- **Cost**: as in [plan.md](plan.md#cost-impact). The build added no service.
- **Saved queries**: the columns of both changed views match their queries, in order. The queries
  themselves can run only in Athena, so they are first proven after the release (quickstart step 8).

## Found and changed while building

- Local development needed no change: its server already passes on every course address, and it
  holds no made-up data.
- Buttons at the end of their range, such as "Move earlier" on the first week, are marked as
  unavailable rather than disabled, because a browser takes the keyboard away from a disabled button.
- Two messages were added to [contracts/pages.md](contracts/pages.md): 20 items in a week, and a
  week that cannot be loaded. The owner approved all the wording PR 1 uses on 2026-12-19 (T010).

## PR 1, weeks: the release (2026-12-19)

Pull request 64 was merged and released. The release run applied 3 added, 7 changed, and 2
destroyed, as planned, and passed its smoke and end-to-end tests. Checked afterwards, read-only:

| Check | Result |
|-------|--------|
| `/`, `/teach`, and `/courses` | Load |
| The course list for teaching and the new week route, without signing in | Refused (401) |
| Alarms | All 10 OK |
| Errors in the courses function's log since the merge | None |
| The two changed views | In the catalog, with 8 and 30 columns |

The owner reported on 2026-12-20 that the rest of [the steps on dev](quickstart.md#pr-1-weeks) had
passed (T012): existing courses show students everything (SC-006), a PDF opens from an open week, the
support views work, and both Athena views run.

## PR 2, editor, tables, and syllabus: before the pull request (2026-12-19)

| Check | Result |
|-------|--------|
| `npm run check` | Pass |
| `npm test` | Pass (2,826 tests) |
| Integration tests, on a separate local database | Pass (137 tests) |
| `npm run build` | Pass |
| `npm run test:browser` | Pass (16 tests, in Chromium only) |
| `npm run infra:check` | Pass |
| `tofu plan` for dev (read-only) | 3 to add, 6 to change, 1 to destroy |

The browser tests use every editor control by mouse and by keyboard, paste formatted text, build and
change tables, and write, open, and read a syllabus.

The plan adds the two syllabus routes, gives new code to the five functions that share the changed
rules, and updates one view. It replaces that view's saved query, which is the 1 to destroy. No
stored data is touched.

- **Alarms, logs, and tracing**: both routes use the existing courses function, so its logs, tracing,
  and the alarm for failed API requests cover them. All 10 alarms are OK.
- **Cost**: as in [plan.md](plan.md#cost-impact). No service, permission, or library was added.
- **Saved query**: the 30 columns of `courses-all-items` match its view, in order. The query itself
  is first proven in Athena after the release.

Found by the browser tests and put right:

- After Bold was pressed and a table cell clicked, the cursor left the cell and typing was lost.
- A link added with no words selected was lost. Its address is now used as its words.

Firefox, Safari, and pasting from a real word processor were left for the owner (T021). Three
messages were added to [contracts/pages.md](contracts/pages.md). The owner approved all five that this
pull request uses on 2026-12-19 (T020).

## PR 2, editor, tables, and syllabus: the release (2026-12-20)

Pull request 65 was merged and released, and every job of the release passed. Checked afterwards: the
site, Teach, and Courses load, and the syllabus route refuses a request without signing in (401).

The owner reported on 2026-12-20 that [the steps on dev](quickstart.md#pr-2-editor-tables-and-syllabus)
had passed (T021), including Firefox, Safari, pasting from a word processor, and the changed Athena
view.

## PR 3, pictures and videos: before the pull request (2026-12-20)

The owner approved ADR 0025, the privacy text, and three picture messages on 2026-12-20 (T022).

| Check | Result |
|-------|--------|
| `npm run check` | Pass |
| `npm test` | Pass (3,051 tests) |
| Integration tests, on a separate local database | Pass (161 tests) |
| `npm run build` | Pass |
| `npm run test:browser` | Pass (23 tests, in Chromium only) |
| `npm run infra:check` | Pass |
| `tofu plan` for dev (read-only) | 1 to add, 6 to change, 0 to destroy |

The plan adds the pictures route, changes the two security rules (`img-src` and `frame-src`, in one
response headers policy), and gives new code to the five functions that share the changed rules. No
stored data is touched.

- **Alarms, logs, and tracing**: the new route uses the existing courses function, so its logs,
  tracing, and the alarm for failed API requests cover it. All 10 alarms are OK, and no function
  logged an error in the last 7 days.
- **Cost**: as in [plan.md](plan.md#cost-impact). No service, permission, or library was added.
- **Private values**: none found in the changed and new files.

Found by the browser tests and put right:

- The video button's spoken name left out words that can be read on it.
- Undoing the deletion of a picture also took back what was typed just before.

One message was added to [contracts/pages.md](contracts/pages.md), and the owner approved it on 2026-12-20: "A
text can hold at most 10 pictures."

After the release, a course page that was already open must be reloaded, because the service's answers
gained a part.

## Success criteria

| Criterion | Result |
|-----------|--------|
| SC-001, 12 weeks in under 1 minute | Pass on dev, by the owner |
| SC-002, open the next week in 3 presses | Pass on dev, by the owner |
| SC-003, a student reaches this week in 2 presses | Pass on dev, by the owner |
| SC-004, every kind of person and action | Pass: the access tests cover every course route, the new one included |
| SC-005, hostile content | Pass: in unit, page, and browser tests under the real security rules |
| SC-006, earlier content can still be read | Pass on dev after PR 1 and PR 3, by the owner |
| SC-007, accessibility | Pass: no serious or critical fault on the pages the browser tests check |
| SC-008, a video in under 30 seconds | Pass on dev, by the owner |
| SC-009, nothing to YouTube before Play | Pass: with a stand-in player, no request before Play and one after. A real video played on dev |

YouTube's real player, a photo from a real phone, the files bucket's own checks, Firefox, and Safari
were left for [the steps on dev](quickstart.md#pr-3-pictures-and-video) (T028).

## PR 3, pictures and videos: the release (2026-12-20)

Pull request 66 was merged and released. The release run applied 1 added, 6 changed, and 0 destroyed,
as planned, and passed its 9 end-to-end tests. Checked afterwards, read-only:

| Check | Result |
|-------|--------|
| `/`, `/teach`, `/courses`, and `/privacy` | Load |
| The pictures route, without signing in | Refused (401) |
| Live security rules | Pictures from the site and the files bucket only; frames from YouTube's privacy-enhanced player only; the referrer rule is unchanged |
| Alarms | All 10 OK |
| Errors in the changed functions' logs since the merge | None |

The owner reported on 2026-12-20 that all [the steps on dev](quickstart.md#pr-3-pictures-and-video)
had passed (T028):

- A phone photo taken with location on holds no location when a student downloads it.
- Nothing goes to YouTube before Play, and then a real video plays with no "Error 153".
- A picture no longer loads once its week is closed.
- The privacy page has the new text.
- Firefox and Safari do the same, and an upright photo is not turned.
- A course from before the release still shows its texts and documents.

The owner also reported that SC-001, SC-002, SC-003, and SC-008 passed on dev. No times or counts were
recorded.

Only the cost after the first full month is left (T029).
