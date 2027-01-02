# Phase 342: the questions table

Requirements QST-01 to QST-04 and TAB-06; the database part of CHO-02 and CHO-04. Status: built.

1. Database (`00107_question_moves_and_scales.sql`): `admin_reorder_questions` takes the questions that change category; `admin_save_questions` changes several questions, all or none; a scale's values strictly rise or fall (`OV027`), in the data package, the form and the import too.
2. The writer and the Commands: `reorderQuestions` with `moved` and `confirmed`, `duplicateQuestion`; a new question can be placed after another.
3. The list model: one row per question with its category, status and answers; filters with several values and a sort, all in the address.
4. The page on `CollectionList`: groups are categories with their own menu; dragging and Move up/down save at once; a bar for several questions (publish, unpublish, move, delete); a move to a category or a new one; a move that changes what answers are used for is asked first.
5. Removed: the reorder mode and its session, the category sections, `QuestionStatus`.

Checks: pgTAP, schema equivalence, unit tests of what changed, svelte-check, lint, gates. Browser checks come in phase 344.
