# Quickstart: Checking Each Release on dev

Setup: a class, a year level, a test teacher and a test student placed there, and a test guest.

## PR 1: outline and access

Merge and approve. Then, on an unmodified `main`, run `npm run infra:bootstrap`.

As the teacher: add, rename, reorder, delete sections. As the student: see them, with no editing.
As the guest: no Courses link, and `/courses` is refused. As an administrator: open any course.
As support: read any course; view as the student and see only their course.

## PR 2: text

As the teacher: write with every format; paste from a word processor and a web page with an
image. Expect the image and styling gone. As the student: read it. Check the browser console for
no security rule violations.

## PR 3: documents

Add a PDF and a Word file; try a `.txt` renamed to `.pdf` and a file over 10 MB (refused). As the
student, on a computer and a phone: read the PDF, download both. Copy a file link, wait 6
minutes, and expect it to fail. Delete a document. Check the console.

## PR 4: finish

The month's cost before credits (SC-006).
