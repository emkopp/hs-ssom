# Tasks: Header, Menu and Footer

There is no separate plan: the [design](../../design/header-and-footer.md) is exact enough. Results are in
[verification.md](verification.md).

- [x] T001 The footer is one row: the copyright with the present year, and **Privacy** (`ui/page-frame.tsx`, `.css`)
- [x] T002 The header stays at the top, one rule (`--height-cover`) keeps what a person goes to below it, and the week
  list and the editor's toolbar start below it
- [x] T003 The menu, a plain disclosure, in `ui/site-menu.tsx`, for member pages
- [x] T004 The home page, Privacy, and Page not found show who is signed in (`routes/public-header.tsx`), and the home
  page's dark bar is "Quick links"
- [x] T005 Tests: the header's table and the menu (`apps/web/tests/header.test.tsx`, `tests/browser/header.spec.ts`),
  and the present tests that the footer, the landmark name, and "top of the page" changed
- [ ] T006 Release to dev
- [ ] T007 The owner's check on dev: the five tries in [the spec](spec.md#the-owners-check-on-dev)
