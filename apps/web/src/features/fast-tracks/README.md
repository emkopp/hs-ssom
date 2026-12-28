# Fast tracks

Short learning sites that are separate from courses. The list page, the home page's banner, and the address
`/fast-tracks/<id>` all come from one list, [list.ts](list.ts).

## Add one

Design it first with the [fast track style](../../../../../docs/fast-tracks/style/2026-fast-track-style.md) and its
[new fast track form](../../../../../docs/fast-tracks/style/new-fast-track-form.md).

1. Make a folder here, named as the fast track's `id`. Its page is a React component and that file's default export.
   Put everything that belongs to it in the folder, with its own style file.
2. Add one entry at the **start** of the list in [list.ts](list.ts): `id` (lowercase letters, digits, and hyphens),
   `title`, a one-line `description`, and `load`, which imports the page: `() => import('./<id>/<file>.tsx')`.

Nothing else changes: no route, role, navigation, or infrastructure. The first entry is the newest, so it is the one
the banner features, and **All fast tracks** appears on the banner once there are two.

The `id` **never changes once released**: it is the address, and readers' progress is kept under it
([ADR 0030](../../../../../docs/adr/0030-reading-progress-in-the-browser.md)).

## Reading progress

A new fast track gets its progress from `useProgress()` in [progress/context.tsx](progress/context.tsx), and draws it
with [progress/pieces.tsx](progress/pieces.tsx). Name each section with a **lasting name** that depends on no title or
place in a list, such as the one its address uses. A name is never changed or used for something else once released,
and a test holds all of them written out.

## Its page

- The page runs from edge to edge. Set its width in its own style file, and give it one `h1`.
- Its code and text are fetched only when it is opened. Do not import them from outside its folder.
- No `style=` or `<style>`: the site's security rules refuse them.
- It must work by keyboard and screen reader, and not scroll sideways at 320 px.
- Do not reuse the Didache's browser storage key.

## Private content needs a server check first

A fast track ships with the site. The role check only chooses what the site shows: **someone with technical skill
can read the content without an account**, and the repository is public. Put nothing private here. A fast track with
private content needs its content behind the service, with the role checked there, before it is built
([why](../../../../../docs/specs/016-fast-tracks/spec.md#access-stated-honestly)).
