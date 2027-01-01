# Contract: The Move Command

[R7](../research.md#r7-the-move) in detail. `scripts/move.ts`, **owner only** (II.6): it refuses CI and a terminal that
is not interactive, and needs `AWS_PROFILE`. It imports the stores from the repository and does not depend on the
released code.

| Command | Does |
|---------|------|
| `npm run move -- <dev\|prod>` | Dry run: changes nothing |
| `npm run move -- <env> run` | The move, after the environment's name is typed |
| `npm run move -- <env> undo` | Removes the switch, after the name is typed |
| `npm run move -- <env> tidy` | Deletes the old items and files, only when `moved`, after the name is typed |

**Dry run** lists each pair with material or placed people: program, year, weeks, texts, files, teachers, students. Pairs
with neither make no class. It names any program that is not AA and `run` asks about each (it keeps its program). It
stops when: a hand-built class has the same program and year and term Fall 2026; a pair would pass 200 people; a person
would pass 40 classes; or `state` is `moved`.

**Run**:

1. Asks "Is part 2 live in `<env>`?"; only "yes" goes on.
2. Creates the term "Fall 2026" if missing, sets `moving`, waits 10 s.
3. For each pair, an offering with `from: {classId, yearId}` and an ID made from (program, year, term). Clears what an
   earlier run left under its keys. Copies `OUTLINE`, `SYLLABUS`, `TEXT#` (not `UPLOAD#`) and every file. Attaches each
   placed person, suspended ones too, both sides in one transaction: `teacher` with that role, else `student`.
4. Verifies: every item and file has an identical copy, and each person's level (`edit`, `read`, none) for each new
   class equals that for the old pair. Any difference stops the run with `moving` left set.
5. Sets `moved`.

A stopped run is run again. It never copies while `moved`. A run after `undo` replaces what an earlier run made, so it
first lists each class made by the move whose material differs from the old course (work done since), and asks before
replacing it.

**Undo** deletes the switch. The new classes made by the move are hidden again; a later `run` rebuilds them, as above.

**Tidy** deletes `COURSE#<classId>#<yearId>` items and `files/<classId>/<yearId>/`, only for pairs that a class with
`from` names, after verifying that the class exists. It cannot be undone. Production keeps them 31 more days in history.

## Checks (the owner, in each environment)

1. As an administrator: each old course is a Fall 2026 class with its weeks, and one document and picture open.
2. The class's teachers and students are the people who were placed.
3. As one student and one teacher: they see what they saw before.
4. An old course address leads to the list of classes (from part 3; before that, it says there is no such course).
