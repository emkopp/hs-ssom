# Contract: Deleting on "Classes and year levels"

The owner approved the words on this page on 2026-12-21. "Test" and the numbers are examples.

## The list

| Entry | Buttons for an administrator |
|-------|------------------------------|
| Active | **Rename**, **Retire** (as today) |
| Retired | **Rename**, **Restore**, **Delete** |
| Its delete did not finish | "The delete is not finished." and **Finish deleting**, nothing else |

A support person sees no button, as today.

## The dialog

Opened by **Delete** or **Finish deleting**.

1. Heading: **Delete "Test"?**
2. While the numbers load: "Loading…"
3. For a class: "This will be lost for good: 2 weeks, 1 text, and 3 files."
   For a year level: "This will be lost for good, in every class: 2 weeks, 1 text, and 3 files."
   With nothing in it: "It has no weeks, texts, or files."
4. "This cannot be undone."
5. A text field: **Type delete to confirm**
6. **Delete for good**, usable only when the field holds "delete" (capitals and spaces around it do not
   matter), and **Cancel**

| When | The dialog shows |
|------|------------------|
| Someone is placed | "3 people are placed here. Take them out on their own pages first." or "1 person is placed here. Take them out on their own page first." No field, only **Close** |
| It is running | "Deleting… This takes at least 10 seconds. Keep this page open." No button, and Escape does not close it |
| Done | The dialog closes, the entry leaves the list, and the page says "Test was deleted." |
| It changed since the numbers were shown | "This changed after you opened it. Nothing was deleted." and the new numbers, with the field empty |
| It was restored meanwhile | "This is no longer retired. Nothing was deleted." Only **Close** |
| Another administrator deleted it | "This was already deleted." Only **Close**, and the list is loaded again |
| The numbers could not be loaded | "The numbers could not be loaded. Try again." with the reference number, as elsewhere |
| It failed or the connection was lost | "The delete is not finished. Try again." with the reference number, **Try again**, and **Close** |

## Behavior

- **Cancel**, Escape before it runs, or anything else typed changes nothing.
- The page repeats the request by itself while the service says that it is not done, always with the same key.
- When the dialog opens, the heading is read and the focus is in it. When it closes, the focus returns to the
  button, or to the list's heading if the entry is gone. "Deleting…" and each result are read out.
- It fits a narrow screen, and the danger is told by words, not by color alone.
