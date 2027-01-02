# Phase 343: fields and choices

Requirements FLD-01, CHO-01 to CHO-04. Status: built.

1. Fields: `FormField`, `LocalizedField`, `DateField`, `Picker`, `ColorField` take the look of the shared `Input` (`components/input/shared.ts`). `JoinedTexts` holds the languages of one text, joined, side by side where each has room (`besideClass`).
2. The choice table (`ChoiceEditor`): languages in columns, the value last; dragging, a menu per row, Enter, pasting rows; values automatic until set by hand (`choiceScale.ts`).
3. Ready-made sets in the project's languages (`choiceSets.ts`) and the choices of another scale question (`OtherChoicesDialog`).
4. Choices other questions have too are locked until the admin says where the edits go (`SharedChoicesDialog`); a save to all of them is one `admin_save_questions`, refused as a whole when any of them changed meanwhile, and the confirmation counts the answers to all.
5. Seen in the browser and fixed: tables and the choice table take the page's whole width; dialogs opened from a page keep theirs; an action of a "…" menu runs with the focus back on its button.

Checks: unit tests of what changed, svelte-check, lint; the editor and the list used in Chromium at 1440 and 375 px, light and dark: shared save to 18 questions, pasting, dragging choices and questions, focus.
