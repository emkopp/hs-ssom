# Contract: Screens

Everything follows what exists: the lists of the old Classes page, the person page, the section bar, and the course
pages. From 320 px, WCAG 2.2 AA, styles in CSS files only.

**A class's name** everywhere: `<Program> · <Year level> · <Term>`, then `· <Group>` if it has one. With a title, the
title is the heading and this line is under it.

## Part 1

- **Admin bar**: Approval requests, People, **Classes** ("Classes people attend"), **Lists** ("Programs, years, and
  terms").
- **`/admin/lists`** (today's `/admin/classes` page): **Programs**, **Year levels**, **Terms**, **Groups**. Each adds,
  renames, orders, retires, and deletes. A delete of a value in use says "A class uses this. It cannot be deleted."
- **`/admin/classes`**: the classes, by term, and **New class**: Program, Year level, Term (retired values not offered),
  Group (**only when a group exists**), Title, Description, Notes ("Only administrators and this class's teachers see
  notes."), **Save**.
- **`/admin/classes/$offeringId`**: the same form; **Close** / **Reopen**; **Delete** for a closed class with nobody,
  with the confirmation of spec 013.
- Wherever the site said "class" for a program (completion form, filters, history, errors), it says "Program".
- Support staff see these pages without buttons or forms, and without notes.

## Part 2

- **A class's page** gains **Teachers** and **Students**, each with **Remove**, and **Add a teacher** / **Add a
  student**: approved people with that role by name, with **Load more** and search by email. Several teachers may be
  added. A full class or a person at 40 says so.
- **Copy people from another class**: choose the class, then **To add**, **Already here**, and **Left out** with the
  reason. **Add these people** does it; nothing changes before. On failure: "Some people may have been added. Press
  again to add the rest."
- **A person's page**: **Classes**, with each one's role, **Remove**, and **Add to a class** (class and Teacher or
  Student, offering only roles they hold).
- **Courses**: the old courses, then the built classes. **Teach**: the same, only those the person may teach. A closed
  class says **Closed** and, in Teach, shows no controls that change it (administrators keep them).
- A class page shows the description. Teach shows the notes.
- **After the move**: no placement form and no class or year filters in Admin; **Your account** lists "Your classes"
  instead of "Class and year"; the completion form starts at the program and year of the person's one class, if they
  have exactly one.

## Part 3

Placement controls are gone for good. `/courses/$classId/$yearId` and everything under it leads to `/courses`, and the
same under `/teach` leads to `/teach`. History still shows old placement changes.
