# Data Model: Courses Cleanup

No stored data changes. The text body is as in
[spec 005's data model](../005-course-management/data-model.md), checked by
`packages/shared/src/course-text.ts`, which is not changed.

## Conversion between stored text and the editor

Two pure functions in `apps/web/src/features/courses/text.ts`.

| Stored | In the editor |
|--------|---------------|
| paragraph | plain line |
| heading, level 2–4 | header line, same level. Pasted level 1, 5, 6 becomes 2 |
| bulletList / orderedList item | list line (`bullet` / `ordered`); nesting becomes indent, at most 7 |
| second and later paragraphs in one list item | same line, after a soft break |
| hardBreak | soft break (a small custom Quill element) |
| bold, italic, link marks | the same attributes; a link failing `isLinkAddress` is dropped |
| table | **one way only**: each cell's paragraphs become plain lines, in reading order |

**Rule**: for any stored text without a table, converting to the editor and back gives the same
text. Two exceptions, both rare: a heading inside a list item becomes plain list text, and two
neighboring lists of the same kind become one.

The result must always pass `textBodySchema` or be refused by the existing length check.
