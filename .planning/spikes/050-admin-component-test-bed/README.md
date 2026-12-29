---
spike: 050
name: admin-component-test-bed
type: comparison
validates: "Given the Admin App's shared components, when tables, multilingual fields, choices, the save bar and the page layout are redrawn, then the operator can pick a default for each"
verdict: PENDING
related: [048]
tags: [admin, components, layout, tables, i18n]
---

# Spike 050: Admin App component test bed

Artifact: https://claude.ai/artifact/BsoS2SM67p7kkbfQsvGP1q (slug 58133083-633c-4479-b823-b26d9fac21f0)

A page built from the app's own components and styles, with invented data, on which each open choice is an option. "Copy my choices" gives the picks as text. The verdict waits for them.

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
