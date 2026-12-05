# Data Model: School Branding

No stored data changes: no table, key, attribute, or user setting is added or altered.

## Design values

The one source of colors, fonts, sizes, and shapes is the app's token file,
`apps/web/src/styles/tokens.css`, started from
[the draft](../../docs/design/wip/tokens.css). The rules for using them are in
[contracts/brand.md](contracts/brand.md). The sign-in pages repeat the same colors in
OpenTofu settings, and a test keeps the two in step.
