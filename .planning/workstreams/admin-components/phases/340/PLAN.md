# Phase 340: page and save bar

Requirements PAGE-01, PAGE-02, SAVE-01, IND-01. Status: built.

1. `AdminPage` draws its own frame over the whole width. `.page-columns` in `app.css` holds texts and forms at the reading width (`max-w-xl`); an element with `wide`, at any depth, takes the page.
2. `AdminPage` takes `back`, `actions` and `tools`. Tools are icon buttons, and one "…" menu where the header is narrow.
3. `FormActions` is one line at the bottom of the window: what is unsaved, saving, saved or wrong, then Cancel and Save. It is hidden while there is nothing to save; a new row always has it. `ErrorSummary` folds to its count there.
4. `ActionMenu` and `IconText` are new kit parts.
5. Every Admin page moves to the new frame.

Checks: unit tests of the kit and of every Admin route, svelte-check, lint. Browser checks come in phase 344.
