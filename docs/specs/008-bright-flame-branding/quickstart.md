# Quickstart: Checking Bright Flame Branding

Checked together with [spec 007's steps](../007-courses-cleanup/quickstart.md).

## Before the pull request

```
npm run check
npm test
npm run build
npm run infra:check
```

All pass. Then, with `npm run dev` running, the `landing` and `brand` browser tests pass against
the local site.

## After the release (owner, on dev)

Do each on a computer and a phone.

| # | Do | Expect | Covers |
|---|----|--------|--------|
| 1 | Open the home page signed out | Flame panel with the headline, **Sign up** first, three cards, "Ready to start?" | US1, SC-001 |
| 2 | Use every link and button on it and in the footer | Each leads somewhere that works | SC-002 |
| 3 | Sign in, return to the home page | Dark quick-links bar; nothing asks you to sign in | US1 |
| 4 | Open notes, a course, account, admin, privacy | New colors and shapes, calm background, everything works | US2 |
| 5 | Start a support view | The banner stands out clearly | Edge case |
| 6 | Tab through the home page with the keyboard | You can always see where you are | SC-003 |
| 7 | Open sign in and sign up | New colors; **Continue with Amazon** still there | US3 |
| 8 | Make the window very narrow; set text to 200% | Nothing cut off, no sideways scrolling | SC-004 |
