---
spike: 050
name: admin-component-test-bed
type: comparison
validates: "Given the Admin App's shared components, when tables, multilingual fields, choices, the save bar and the page layout are redrawn, then the operator can pick a default for each"
verdict: VALIDATED
related: [048]
tags: [admin, components, layout, tables, i18n]
---

# Spike 050: Admin App component test bed

Artifact: https://claude.ai/artifact/BsoS2SM67p7kkbfQsvGP1q (slug 58133083-633c-4479-b823-b26d9fac21f0)

A page built from the app's own components and styles, with invented data, on which each open choice is an option. "Copy my choices" gives the picks as text.

- `./run.sh` starts it on port 5198; `./build.sh` writes `dist/index.html`, one file; `node checks.cjs [folder]` drives it (sorting, filters, selection, dragging, choices, saving, axe at 1440 and 360 px).
- Options and their defaults: `src/knobs.ts`. The components' list with a suggestion for each: `src/inventory.ts`.

## What it shows

| Part | File | For the build |
| --- | --- | --- |
| Page | `Page.svelte`, `.page` in `style.css` | A grid with a text column. Children stand in it unless marked `wide`, so a page opts out per item and `AdminPage` needs no width props |
| Table | `DataTable.svelte`, `HeaderMenu.svelte` | Sorts and filters what is on the page; the app's lists do so on the server, so the header menu must write the list query that `FilterBar` writes today |
| Rows' actions | `More.svelte` | bits-ui `DropdownMenu` with the kit's popup look |
| Icon that shows its text | `Adaptive.svelte` | Container query on the nearest `.adapts`; the text stays as the accessible name |
| Multilingual field | `MultilingualField.svelte` | Wraps `MultilingualTextPart`, internal to `input`: `Input` needs a prop for starting expanded |
| Choices | `ChoiceList.svelte` | Replaces the list of `ChoiceEditor`; keeps the choices' ids |
| Save bar | `SaveBar.svelte` | Save is never disabled: pressed with something missing, it says what |

## Found on the way

- A drag needs the default order: with a sort or a filter on, the handles are off and "Move up" in the menu still works.
- daisyUI has a class named `stack` that fades its later children.

## Kalle's rulings (comments on the test bed, 2026-12-29)

- The search stands at the right, the count in front of it.
- A settings button at the end of the header row chooses the columns, kept per table for the browser session. The questions table can show election, constituency and entity type, each only when the project has several, with "—" for a question that is not limited.
- The dialog that moves questions to a category has "New category": name it, and the questions move there.
- "Add question" and "Add category" are both buttons in the page's header, each with a plus icon. Export and import are icon buttons after them, and fold with "Add category" into the "…" menu on a phone, where the buttons do not fit.
- The translations of a choice are joined fields, a variant of the updated `Input`'s multilingual field: by a container query the languages stand side by side where each has 10rem, otherwise one below the other with their labels inside (`JoinedTexts.svelte`). The labels above the columns are `small-label`.
- A scale's value stands at the end of its row and follows the order by default. "Set the values by hand…" asks first and advises against it. Decimals are allowed, uneven spacing gives a warning, and values that neither rise nor fall all the way stop the saving.
- "Use a ready-made set" also has "From another question…", which lists every scale in use and finds one by its choices or its questions. A question's "…" menu has "Duplicate": a draft copy below the original, without the answers.
- A scale that other questions have too is locked at first. Editing it asks whether to change them all or this question only.

- The drop line shows only where the dragged row can be dropped, for a category or anything else. The dragging is the preference order question's engine.
- The column settings button has a red badge when changes have been applied, like the filters button of the results.
- "Now it's good to go": the test bed's defaults with these rulings are the design. Built in the workstream `admin-components` (v2.28), with the new `Input`.

### For the build

- `validate_question_choices` refuses a `singleChoiceOrdinal` question whose `normalizableValue`s are not strictly rising or falling in the order of the choices. Look for stored questions that break the rule before the migration, and check the same in the forms, the import and `ordinalScaleIssues`.
- Questions share no scale in the database, so "the same choices" means equal labels and values in the same order. The choices' ids differ by question: a change to all is matched by the place of each choice, keeps each question's own ids, and is one command, all or nothing.
- The confirmation of changes that touch given answers (`semanticDiff.ts`) must count the answers of every question the change goes to.
