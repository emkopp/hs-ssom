# Contract: Pages and Wording

The [mockup](../../../docs/design/mockups/teach-and-weeks.html) shows the layout. The owner approved
its design on 2026-12-19, and the wording PR 1 and PR 2 use on the same day. The picture messages and the privacy text were
approved on 2026-12-20, as was the message about an 11th picture. New wording needs approval first (FR-023).

## Addresses

| Address | Shows |
|---------|-------|
| `/teach` | The classes the person teaches |
| `/teach/{course}` | Goes to this week, else the first week, else the syllabus |
| `/teach/{course}/weeks/{sectionId}` | A week, to edit |
| `/teach/{course}/syllabus` | The syllabus, to edit |
| `/teach/{course}/items/{itemId}` | A document, as a teacher sees it |
| `/courses` | The person's courses (unchanged) |
| `/courses/{course}` | This week, else the syllabus if open, else "This class has not started yet" |
| `/courses/{course}/weeks/{sectionId}`, `/courses/{course}/syllabus` | Reading |
| `/courses/{course}/items/{itemId}` | One text or document; today's address, kept |

"See as a student" opens the matching `/courses` page with `?preview=1`, which only adds the banner.
An unopened week leads to this week instead.

## Wording

Labels are as in the mockup. Messages it does not show:

| Where | Words |
|-------|-------|
| Teach, no classes | You have no classes to teach yet. |
| Class with no weeks | This class has no weeks yet. Add the first ones to start. |
| 40 weeks | A class can have at most 40 weeks. |
| 20 items in a week | A week can hold at most 20 items. |
| A week that cannot be loaded | The week could not be loaded. |
| Delete a week | Delete this week and everything in it? This cannot be undone. |
| Leaving with unsaved writing | You have writing that is not saved. Leave without saving? |
| Course list too large | This class has too many long names to save. Shorten some and try again. |
| Student, no open week or syllabus | This class has not started yet. Your teacher has not opened a week. |
| Student, an unopened week's address | This week is not open yet. |
| Table that cannot be edited | This table can be kept or deleted, but not edited here. |
| Under a table being edited | Press Escape in a cell to reach these buttons. |
| A syllabus that cannot be loaded | The syllabus could not be loaded. |
| After closing the syllabus, for screen readers only | The syllabus is closed. |
| Picture could not be read | This picture could not be read. Try a JPEG or PNG. |
| Picture no longer there when saving | A picture you added is no longer available. Delete it, add it again, and save. Your writing is still here. |
| Picture pasted | Pictures cannot be pasted. Use the Picture button. |
| An 11th picture in a text | A text can hold at most 10 pictures. |
| Something else changed first | Existing wording of spec 005 |

## Privacy page

After "The site runs on Amazon Web Services…":

> Some course pages have videos from YouTube. Nothing is sent to YouTube until you press Play. Then
> YouTube receives your network address and the name of this website, and may store information on
> your device. YouTube's own privacy policy applies.

The "Last updated" date changes with it.

## Behavior

- **Toolbar**: one Tab stop, arrow keys between controls, `aria-pressed` for what is on.
- **Table**: each cell is named "Row 2, column 3". Tab moves to the next cell. The table's buttons
  stand directly after it in reading order.
- **Add weeks**: 1 to 20 at a time. Names continue from the highest "Week N". Dates start one step
  after the last dated week, every week, every 2 weeks, or every month, and can be changed or cleared
  ([spec 012](../../012-week-cadence/contracts/pages.md)).
- **After an action** the result is announced, and focus stays where it was or moves to what opened.
- **Video**: 16 by 9, at least 200 pixels tall. After Play, focus moves to the player.
- **Picture**: its space is kept while it loads. Pictures below the screen load when needed.
- **Narrow screens**: the list of weeks folds away; tables scroll inside themselves.
