# Quickstart: Checking Teach and Weeks

## On a computer

```text
npm run check
npm run test
npm run test:integration    # needs the local database
npm run build
npm run test:browser        # new: the built site in a real browser, with no AWS (PR 1)
npm run infra:check
```

All must pass. `npm run dev` runs the site locally.

## On dev, after each release (owner)

Use a teacher and a student placed in the same class. Use the browser's own tools to watch for errors.

### PR 1: weeks

1. **Before the release**, note what one course shows a student. Afterwards, as the student, confirm
   that everything is still there (SC-006).
2. As the teacher: Teach, go to the class, Add weeks: 3, with a date. All say "Not open".
3. Put a text and a PDF in the first new one. Copy the address of its page.
4. As the student: its name and date show, with "Not open yet". The copied address, with `teach`
   changed to `courses`, does not show it.
5. As the teacher: See as a student, then Back to teaching, then Open. As the student, reload: it is
   first, and marked "This week". Read the PDF.
6. Close it. As the student, reload: it is gone, and the week before is this week.
7. As support, outside a view: unopened weeks are not shown. Viewing as the teacher: they are, and
   every change is refused.
8. Run the `course_contents` and `courses_all_items` views after the next daily copy.

### PR 2: editor, tables, and syllabus

1. Use every control once in one text, save, and compare with the student's page.
2. Repeat with the keyboard only, including a table.
3. Paste from a word processor. Start to leave without saving: a warning appears.
4. Write the syllabus; a student cannot see it until it is opened. Check the schedule.
5. Repeat step 1 in **Firefox and Safari**, which the automated tests do not cover.

### PR 3: pictures and video

1. Add a phone photo taken with location on. As the student, download it and check that it holds no
   location.
2. Add a YouTube video. As the student, watch the browser's network list: nothing goes to YouTube
   until Play. Then **the video plays, with no "Error 153"**.
3. Close the week. The picture no longer loads on a reload.
4. Read the new sentence on the privacy page.
5. Repeat steps 1 and 2 in **Firefox and Safari**, with a photo held upright. It must not be turned.
6. Open a course from before this release. Its texts and documents still show.

## Cost

Compare the month's cost with [plan.md](plan.md#cost-impact) after the first full month.
