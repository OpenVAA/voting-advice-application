# Phase 206: deferred items

## From 206-06: a dialog's delayed autofocus can take focus from a field already in use

`ModalContainer.svelte` (`handleOpen`) focuses the dialog's first focusable descendant, or its `autofocusId`, in a `setTimeout` of `DELAY.sm` (225 ms) after `showModal()`. It does so even when focus is already on another control inside the dialog. In `206-06-perm-contestant-nominations`, `admin-nomination-review.spec.ts:1013` ("name: a request sent from the profile waits, …") typed the last name 142 ms after the dialog was visible; the timer then moved focus to the first-name field and the text landed there ("RevisedRenamed Golf Renamed Foxtrot"). Commit `f8a4f3962` makes the spec wait for the dialog's focus before typing.

The product side is out of this plan's scope: a fast keyboard or assistive-technology user who moves into a later field within 225 ms has focus pulled back. A fix would skip the delayed focus when `document.activeElement` is already a descendant of the dialog other than the dialog itself; it touches every dialog, so it needs its own plan and a covering run. Other specs that fill a second field of a dialog right after opening it may carry the same race.

Filed as `.planning/todos/pending/2026-12-08-206-dialog-delayed-autofocus-takes-focus-from-a-field-in-use.md`.

## From 206-12: generated component pages behind their docstrings

`yarn docs:components` followed by `move-generated.ts` at `c627eee91` rewrote 46 committed pages under `apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/` other than Button's (and added an untracked `contestant/components/actAsBanner/` page): the docstrings of those components changed in earlier commits without their pages being regenerated. 206-12 kept only the Button page and reverted the rest. The list is in the plan's SUMMARY. A docs plan should regenerate all of them in one commit.
