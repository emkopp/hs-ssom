# Contract: The Add Weeks Dialog

Changes the Add weeks dialog of [spec 010](../../010-teach-and-weeks/contracts/pages.md). The owner
approved the words on 2026-12-20.

## Layout, top to bottom

1. **Add weeks** (heading, unchanged)
2. **How many weeks** (unchanged)
3. **How often** (**new**): a group of three choices, "Every week", "Every 2 weeks", "Every month",
   exactly one chosen
4. **Date of the first one (optional)** (unchanged)
5. The list of new weeks, such as `Week 6 · October 19`, as today
6. "New weeks are not open. Students see the name, topic, and date only." (unchanged)
7. **Add weeks** and **Cancel** (unchanged)

## Behavior

| When | Then |
|------|------|
| The dialog opens | The class's frequency is chosen, or "Every week" if it has none. The date offered is one step of it after the last dated week, or empty if no week has a date |
| The choice changes, and the date is as offered | The date offered becomes one step of the new choice after the last dated week |
| The choice changes, and the teacher changed the date | The date stays |
| The number, choice, or date changes | The list of new weeks changes at once |
| **Add weeks** | The weeks in the list are added, and the class's frequency becomes the one chosen, in one change |
| **Cancel**, Escape, or closing | Nothing is saved |

The group is a set of radio buttons with "How often" as its name, so a screen reader reads, for
example, "How often, Every 2 weeks, 2 of 3". The arrow keys move between the choices.

## Teach page rules, `contracts/pages.md` of spec 010

| Now | Becomes |
|-----|---------|
| Dates start seven days after the last dated week and can be changed or cleared. | Dates start one step after the last dated week, every week, every 2 weeks, or every month, and can be changed or cleared. |
