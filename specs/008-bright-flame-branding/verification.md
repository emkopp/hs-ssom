# Verification: specs 007 and 008

## Before the pull request (2026-12-09)

| Check | Result |
|-------|--------|
| `npm run check` | Pass |
| `npm test` | Pass |
| `npm run build` | Pass |
| `npm run infra:check` | Pass |
| `tofu plan` for dev (read-only) | 0 to add, 1 to change (the sign-in page style), 0 to destroy |
| `landing.spec.ts` and `brand.spec.ts` against the built site served locally | 8 of 8 pass |
| First visit to the home page (SC-005, limit 500 KB) | 247 KB |
| Signed-in pages in a real browser, with made-up data, at 1280, 390, and 320 px | No sideways scroll; no serious or critical accessibility fault; no console error |

The local copy was served with the site's Content Security Policy.

In the same browser: the editor toolbar is one row (007 SC-003); Tab leaves the editor; typing
and pasting keep bold and italic; jumping to a PDF page, following the scroll, and zooming work.

Cost: $0 added, as in both plans. No new observability.

`npm audit` reports advisories in `cross-spawn` and `minimatch`, which come with the lint tool.
This work does not change them, and neither is part of the built site.

## Found and fixed while building

- Bold and italic pasted as inline styles (Google Docs) were lost, because the security policy
  stops the browser reading them (007 research R3). `pasted.ts` turns them into tags; the policy
  is unchanged.
- Quill's Tab key typed a tab character, so the keyboard could not leave the editor. Removed.
- Quill kept the text of a pasted script as words. Now dropped.
- The PDF reader was too tall to fit with its title on an 800 px screen.

## Sign-in pages (FR-011)

What they cannot show is recorded in the [brand style](../../docs/design/README.md).
The new button corner (22) is first tried by the release; if it is refused, lower it
(research R7).

## After the release

- Pull request 53 was merged with no marker, and the full release succeeded on 2026-12-10,
  so the new button corner was accepted (T014).
- The owner reported that it all looks good, and asked for T015
  ([quickstart.md](quickstart.md) and [007's quickstart](../007-courses-cleanup/quickstart.md),
  and approval of the look, SC-007) to be marked done, on 2026-12-10.
