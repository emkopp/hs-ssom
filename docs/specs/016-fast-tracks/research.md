# Research: Fast Tracks and an Architecture Page

Checked on 2026-12-27 against the code, the mockup, and the present diagram pages.

## R1. Drawing the diagrams

**Decision**: React components draw the SVG from the model files. A plain function works out the layout (boxes, wrapped
lines, arrow paths), and a style file holds every color. No library is added.

**Why**: The present pages are one inline script and two inline style blocks, shown in a frame. The policy blocks all of
these. But the models already hold the position of every box and the route of every arrow, so no layout library is
needed. What is left is wrapping text and joining lines, which the present script does in about 250 lines. SVG attributes
such as `x`, `d`, and `fill` are not styles, so the policy allows them. The source test refuses `style=`, so a status
gets its color from a class.

**Text width**: The layout function is given a "measure" function. In the browser that is a canvas, which the policy
does not limit. In tests it is a fixed estimate, because jsdom cannot measure.

**No architect needed**: This adds no library, service, or kind of part. It is a page with a style file and code loaded
on demand, as the PDF viewer is.

**Alternatives**:

- *Publish the present pages with their script and styles as separate files.* Still a frame, which the policy refuses,
  or a second page outside the app, without its role check, header, or support banner.
- *A picture made at build time.* No tracing, and one more build step.
- *A diagram library.* A new dependency that lays out what is already laid out. Several write inline styles.

## R2. Patterns

The model files grade each pattern, but the patterns' names, summaries, and links are only in the tool that builds the
document pages, which is outside this repository. The tool also fills in AWS patterns that the model does not grade,
from the equivalent Azure ones: the AWS lists have 16 patterns, of which each model grades 8.

**Decision**: Add `docs/architecture/cloud-reference-architecture/patterns.json`, with the fields the page shows and the
list of equivalents, copied from the tool. A small function in the web app combines it with a model by the tool's rule.
The test in R3 proves that the result equals what the document pages hold.

**Kept in the panel**: both lists of patterns, grouped by status, with summary, places, note, check, and the link to the
publisher. As today, patterns that do not apply are not listed. **Left out**: downloads (the spec), the filters, and the
Well-Architected letters, which no requirement asks for.

**Alternative**: Read the finished data out of the generated pages. Less code, but the site would then depend on a
generated file and not on the model.

## R3. One source for the site and the documents

**Decision**:

- The web app imports the two `.model.json` files, `patterns.json`, and the guide's text straight from
  `docs/architecture/`, when the page is opened. `import.meta.glob` does this without widening the type check's folders. A
  trial with this repository's Vite version built and served files from outside `apps/web`.
- The numbered steps and the date are read from `docs/architecture/README.md` by a small function that knows the guide's
  form. A test expects every step, in order, and a date.
- A test compares each document page's embedded model and pattern data with what the site makes from the model. Today
  they agree: a trial of the rule in R2 gave the same result as the document pages for all 120 patterns.

**A gap this opens**: the pull request check skips the tests when only files under `docs/` change. A changed diagram
would then reach the site untested. So `docs/architecture/` stops counting as documents in `checks.yml`, with a case in
`workflows.test.ts`. For the same reason such a change is no longer fit for `[skip ci]`; the guide will say so.

**Alternative**: Copies under `apps/web`. The spec forbids versions that can differ.

## R4. What is out of date in the diagrams

FR-019 needs a full check against `infra/` in PR 2. Already found:

| Where | Says | Is |
|-------|------|----|
| Guide, step 12 | 9 alarms | 10 on dev: 9 in `monitoring` and 1 in `analytics`. The model already says 10 |
| Guide, "Not drawn", and the whole-site description | Production is not set up yet | It runs since 2026-12-27 |
| Whole site, course files | PDF and Word | Pictures too, since spec 010 |
| Whole site, owner | Approves each release | On dev, the `senior-engineer` agent may too. The guide already says so |
| Guide | As of 2026-12-09 | The date of the new check |

`system-design.svg` is a separate drawing with no model. It is corrected by hand, and its text is compared with the
model in the same task. The site does not show it.

**Rebuilding the document pages** uses the diagram tool on the owner's computer, as before. The tool is not in the
repository, so CI cannot rebuild them, but the test in R3 notices when it was forgotten.

A search of both models for account numbers, resource identifiers, and email addresses is part of the same task. The
Region and the site's names are public already.

## R5. Bringing the Didache over

**Decision**: Copy the data once into two typed files, `text.ts` and `study.ts`, and own them here. Leave out the
`file`, `ask`, and `words` fields, the lessons, and the comments that name private files. The mockup's page uses none of
these.

**Proof**: The counts were run again on the mockup's data and agree with the spec. The test also holds a SHA-256
checksum of each part ([data-model.md](data-model.md#the-didache)), so no later edit can reword the text unnoticed. When
the owner corrects a place against the printed volume, the checksum changes with it on purpose.

**The road**: the mockup asks the browser for sixteen points along a line. They never change, so they are written down
as numbers, worked out once in a browser. This also works in jsdom.

**Sources**: the English text and notes are from 1886 and in the public domain, as the page says.

## R6. Adding a fast track without touching the router

**Decision**: One route, `/fast-tracks/$trackId`, looks the address up in the list. An entry holds its address, title,
description, and a function that imports its page. The first entry is the newest.

**Why**: With a route for each, adding one would change the router, which SC-009 forbids. The same function keeps each
fast track's code and text in files of their own, fetched only on opening (FR-015).

## R7. Notes, focus, and Bible links

- **Notes** open in a box at the bottom of the screen, as in the mockup. The mockup only announces it. Here the focus also
  moves to the box's heading, so that a keyboard reaches the links inside, and goes back to the note's number on closing.
- **Bible links** keep the mockup's two address forms. One of each answered on 2026-12-27. YouVersion opens one run of
  verses, so a reference with several opens the first, as in the mockup. They open with `rel="noopener"`, and the site
  already sends no referrer.
- **The choice** is stored under `fast-tracks.bible-site`. Signing out does not remove it, as the privacy wording says.
