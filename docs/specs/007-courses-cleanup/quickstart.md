# Quickstart: Checking Courses Cleanup

## Before merge

```powershell
npm run check
npm test
npm run build
```

All pass.

## On dev, after release

As a teacher, then a student, on a laptop and a phone-width screen. Keep the browser console open:
no security policy errors from the course pages.

1. Open a PDF of 20 pages or more. The page does not grow with the document; pages scroll inside
   the box.
2. Use previous, next, a typed page number, zoom in and out, and fit to width. The page number
   follows scrolling. Download works.
3. Write a new text with every toolbar button, save, and read it as a student.
4. Paste formatted text from Word or Google Docs. Bold, lists, and links survive; nothing else
   does.
5. Edit a text saved before this release and save without changes. It looks the same.
6. Edit a text with a table: the warning appears; Cancel leaves it unchanged.

Expected wording is in [contracts/pages.md](contracts/pages.md).
