# Research: Courses Cleanup

## R1. Quill version

- **Decision**: `quill` 2.0.2, pinned exactly.
- **Rationale**: 2.0.3, the newest, has a low-severity XSS advisory in its HTML export
  ([GHSA-v3m3-f69x-jf25](https://github.com/advisories/GHSA-v3m3-f69x-jf25)), which Quill also
  runs when text is copied. `npm audit` names 2.0.2 as the fix. This departs from ADR 0009's
  "newest release" for that reason.
- **Alternatives**: 2.0.3 with copy overridden (more code, audit still reports it).

## R2. Stored format

- **Decision**: keep the stored structured document. Convert to Quill's format (a "Delta", a flat
  list of text runs and line formats) when editing starts, and back on every change.
- **Rationale**: no data migration, no API change, and the read view is untouched, so existing
  texts display exactly as before (FR-006). The API's strict check stays the safety boundary.
- **Alternatives**: store Deltas (migration and two readers); store HTML (loosens safety, FR-009).

## R3. Fitting Quill under the security rules

Checked in the 2.0.3 package source; confirm on 2.0.2 with the existing no-inline-style test.

- **Decision**: build from `quill/core`, registering only bold, italic, header, list, link, the
  toolbar, and the "snow" look. Ship `quill.snow.css` as a file of the site.
- **Rationale**: unregistered formats (images, color, tables) are dropped on paste. Quill adds no
  `<style>` elements, its icons carry no style attributes, it positions things through element
  properties (allowed), and its CSS loads nothing by URL.
- **Risk**: Quill reads pasted inline styles (bold from some word processors). The browser may
  ignore those under the policy. Only checkable in a real browser: quickstart step 4.

## R4. Toolbar and links

- **Decision**: write the toolbar's buttons in our own markup, with accessible names; Quill adds
  the icons. Keep the current link address box and its check; hide Quill's own link pop-up.
- **Rationale**: Quill's pop-up input has no accessible name (FR-008) and accepts addresses we
  refuse.

## R5. PDF reader

- **Decision**: keep PDF.js drawing canvases. Put them in a fixed-height scrolling box with our
  own controls. Zoom is a set of steps (50, 75, 100, 125, 150, 200% of the box's width) applied
  by CSS rules on a data attribute. Draw a page when it comes near view
  (`IntersectionObserver`, the browser's "is this visible" notice), at scale 1.5.
- **Rationale**: every page gets its place at once, so jumping works immediately. Drawing only
  what is looked at lets pages be sharper for zoom without using more memory on phones.
- **Alternatives**: the browser's built-in viewer in a frame (does not work on phones, and frames
  are blocked); PDF.js's full viewer component (large, adds its own styles).
