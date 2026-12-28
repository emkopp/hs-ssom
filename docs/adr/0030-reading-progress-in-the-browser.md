# ADR 0030: Reading progress in the browser, one record for each section

- **Status**: Accepted (approved by the owner on 2026-12-28)
- **Date**: 2026-12-28
- **Detail**: [spec 020](../specs/020-reading-progress/spec.md), approved by the owner on 2026-12-28

## Context

Readers will check off the chapters they have read in both fast tracks. For now this stays in their browser, but it must
be possible to save it in the service later, merge two devices, and work out completion. Once readers have progress, its
names and shape are costly to change.

Today the site keeps one such thing, the choice of Bible site, as one `localStorage` value for each fast track. The
sign-in library knows the account's lasting ID (Cognito's `sub`), but the pages are not given it. `GET /api/me` does not
return it, and in a support view it describes the person viewed.

## Decision

### What is kept

1. **One `localStorage` entry for each section** marked or unmarked, and one for the last chapter of each fast track:

   | Key | Value |
   |-----|-------|
   | `fast-tracks.progress.<account>.<track>.read.<section>` | `{"v":1,"read":true,"at":"2026-12-28T15:04:05.123Z"}` |
   | `fast-tracks.progress.<account>.<track>.last` | `{"v":1,"section":"III.11","at":"2026-12-28T15:04:05.123Z"}` |

2. **Names.** `<account>` is the `sub` of the person signed in, taken from the sign-in and never from `/api/me`. `<track>`
   is the fast track's `id` in `list.ts`: `irenaeus` or `didache`. `<section>` is, in Irenaeus, the name in its address
   ([spec 019](../specs/019-irenaeus-place/contracts/page.md#the-address)), such as `III.11` or `III.preface`, but not a
   whole book; in the Didache, the chapter number, `1` to `16`. Once released, a name is never changed or used for
   something else. A test holds all 189 written out. A stop has no name here: the code says which section it belongs to.
3. **Undo** writes `"read":false` with its time. The entry is not removed, so a later merge knows about it.
4. **Time** is the device's clock, in UTC. A new act is always timed after the one it replaces, by a millisecond if the
   clock was set back.
5. **Merging**: for each section the later `at` wins, and at the same time an undo wins. For the last chapter the later
   `at` wins, and at the same time the section name that sorts last. Completion and its time are worked out from the
   entries and the present stops, and never kept.

### Versions and damage

6. `v` goes up with any change to the shape. Later formats stay under the same `<account>.<track>.` keys and keep `v`, and
   later code reads every earlier one.
7. If any entry of a fast track has a higher `v` than the code knows, that fast track is not read or written for that
   account, and works from memory. This is checked on opening and before each write.
8. An entry that fails its schema is ignored, and replaced only when the reader next marks that section. A valid entry for
   a section that no longer exists is left alone and not counted.

### Where and how

9. **Tabs**: a write touches one entry, so tabs cannot remove each other's checks. No tab listens to another; each shows
   everything when loaded again.
10. **Blocked or full**: a small trial write on opening tells whether the browser keeps anything. If that or a later write
    fails, the page goes on from memory until it is loaded again, and says so.
11. **Memory** is held by account and fast track, never in one variable for everyone. In a support view (`session` in
    `/api/me`), storage is neither read nor written, and the memory starts empty and is dropped when the view ends.

### The code

12. The shared code is in `apps/web/src/features/fast-tracks/progress/`. One file is plain functions: the Zod schemas,
    merging, and completion, with no React and no browser. It moves to `packages/shared` when the API first uses it; until
    then it is not API data (IX.2, IX.3).
13. **One boundary**: `FastTrackRoute`, which knows the sign-in and the support view, opens the progress and hands it to
    the page. The page can read what is read, the last chapter, and whether it is being kept; mark or unmark a section; set
    the last chapter; and be told of changes. It never sees a key, the account, or `localStorage`. React's own
    `useSyncExternalStore` is enough, so there is no new library.

## Consequences

- Both fast tracks, and every later one, share one format. The `id` in `list.ts` becomes a lasting name.
- Didache addresses, when they come, use the same names: `#9`.
- **Possible later, not designed here**: after telling the reader, send all entries once, and again without doubling,
  because account, fast track, and section name each one; merge devices; keep a copy in step behind the same boundary;
  and record completion or issue a certificate. The service must take the account from the token, never from what is sent,
  and must not trust a time in the future.
- **What this cannot prove**: that the person read the text, that it was they and not someone else at that browser, when
  it happened, or that the entries were not edited. A wrong clock can also make the wrong act win between two devices. A
  certificate needs its own decision on what counts as proof.
- About 190 small entries for each account, some 50 KB, of the 5 MB that
  [browsers allow a site](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).
  Nothing removes the entries of accounts that no longer sign in there.
- No AWS change, and no cost.

## Alternatives

- **One document for each fast track**, holding all sections: tidier, and one read. But each check rewrites everything,
  and [browsers do not promise a lock between tabs](https://html.spec.whatwg.org/multipage/webstorage.html), so a stale tab
  could remove a check made in another. One damaged value would also lose everything.
- **IndexedDB**: made for more data than this, and it answers late, so the checks would appear after the page.
- **A state library**: the state is one small set of entries, and React already has what is needed.
- **The schema in `packages/shared` now**: nothing but the web app would use it.
