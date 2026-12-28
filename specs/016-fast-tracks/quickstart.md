# Quickstart: Checking Fast Tracks and Architecture

## On a computer

```text
npm run check
npm test
npm run build
npm run test:browser    # the built site under its real security rules, with no AWS
```

The pull request's `gate` runs all of these. `npm run dev` runs the site locally.

**Trial second fast track** (SC-009), without committing it: follow `apps/web/src/features/fast-tracks/README.md`. Only
one new folder and one new entry are needed. The list shows both, the banner features the new one, and **All fast
tracks** appears.

## On dev, after the release (owner)

The automatic tests cover links, access, search, and notes. These need a person:

1. As an approved **guest**, then as a **student**: from the home page, open the Didache from the banner. Walk the
   sixteen stops, read it all, and search for a word (SC-001).
2. On a **phone**: the road scrolls sideways in its picture, and the page does not. The text and notes read well.
3. Open one Bible link at Bible Gateway and, after changing the choice, one at YouVersion. Each shows the right passage.
   Close the browser and come back: the choice is still set.
4. As an **administrator**: Support shows only the Architecture link. Trace a part, open a pattern, and switch views.
5. As **support**: Support shows both view tools and the link. View as a guest: the banner and Fast Tracks are there, and
   Support is not.
6. Repeat steps 1 and 4 briefly in **Firefox or Safari**, which the automatic tests do not cover.
7. Read the two new points on the privacy page.

A tab that was open before the release may say that the account could not be loaded. Load it again.

## Cost

Compare the month's cost with [plan.md](plan.md#cost-impact) after the first full month. No change is expected.
