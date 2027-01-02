# Requirements: v2.28 Admin App — Shared Components, Tables and Layout

**Core value:** an administrator finds, changes and saves things in every page of the Admin App the same way, on a phone and on a desktop.

**Design:** the defaults of the test bed in `.planning/spikes/050-admin-component-test-bed/`, with the operator's rulings in its README (2026-12-29). Where this file and the test bed differ, this file wins.

## Page and saving

- **PAGE-01** Page title at the left, the page's actions on the same row; actions fold into a "…" menu when the page is narrow. Import and export are icon buttons, the add buttons have a plus and words.
- **PAGE-02** Texts and forms keep the reading width (36rem) at the left edge; tables and choice tables take the whole width.
- **SAVE-01** One save bar: at the bottom over the page's full width, shown when there is something to save, holding Cancel, Save and one line for what is wrong ("N things to fix" with a button that goes to the first). Save is never disabled for a reason the person has to guess.
- **IND-01** A status is an icon with its words; where the table has no room the icon stands alone and names itself.

## Tables

- **TAB-01** A column's header opens a menu with sorting and the filters of that column. A filtered or sorted column shows it in its header.
- **TAB-02** Search is at the right with the count before it. What is applied is listed as chips that can be taken off, with one "Clear filters".
- **TAB-03** A settings button lets a person choose the columns; it has a red badge when the choice differs from the usual one, like the filters button of the results. A column that has no room is left out and listed as such.
- **TAB-04** Selecting rows replaces the toolbar with the actions on the selection; Shift extends a selection.
- **TAB-05** Each row has one "…" menu with its actions.
- **TAB-06** Election, constituency and entity type are columns of the questions only where the project has several; "—" is no limit.

## Questions

- **QST-01** One table, its categories as folding heading rows with their own checkbox and "…" menu.
- **QST-02** Questions and categories are dragged with the engine of the preference order question. The drop line shows only where the dragged row can be dropped: a category between categories, a question among questions or into a category. Buttons and the menu do the same without dragging.
- **QST-03** Move several questions to a category, or to a new one made in the same dialog.
- **QST-04** Duplicate a question: a draft copy below it, without answers.

## Fields and choices

- **FLD-01** Admin fields have the look and behaviour of the shared `Input`. Multilingual fields show every language where all translations are expected; in a wide place the languages stand side by side, joined.
- **CHO-01** Choices are a table with the languages side by side; Enter goes to the next row; rows are pasted from a spreadsheet.
- **CHO-02** The values of a scale are automatic and shown at the end of the rows. Setting them by hand is behind a discouraged action; decimals are allowed; uneven steps are warned of; values that do not strictly rise or fall stop the saving, in the form, in an import and in the database.
- **CHO-03** Choices can start from a ready-made set or from another question with choices.
- **CHO-04** When other questions have the same choices, changing them asks whether to change all of those questions or this one. The change to all is one all-or-nothing write, and each question keeps its own choice ids.

## Generality

- **GEN-01** Every Admin App page uses the shared parts, and a downstream's pages get them through `$extension`.
- **A11Y-01** WCAG 2.1 AA, keyboard use included, at 320 px and up.
