# Choices made while the operator was away (from 2026-12-29 22:34)

Each can be changed later. "Open" ones wait for the operator.

## Made

1. **Base.** Built on `claude/project-thread-h0zeo4`, not on `akita-ship-wip`: the Admin App there is the one in use, and its migrations are ahead. A pull request against `akita-ship-wip` is cut later.
2. **Admin fields follow the new `Input` look**, labels included, rather than keeping their own.
3. **Equal values in a scale are refused**, as "strictly rising or falling" says.
4. **A duplicated question stays a draft in the list**, below its original; the editor does not open by itself.
5. **One value per filter in lists the server filters** (contestants, support and so on), as today; the questions list, which filters in the page, takes several.
6. **The link back** stands above the title, in place of breadcrumbs.
7. **The save bar shows only when there is something to save**, and always for a new row. "Saved" is a line of text, not a message to dismiss.
8. **The choice of columns is kept until the browser is closed**, per list. The red badge counts the columns that differ from the defaults.
9. **Contestants: identifier and external id are hidden** until chosen; the link action moved into the row's "…" menu.
10. **Sorting and filtering need JavaScript**, as they are in menus.
11. **"Filters" appears beside the count** only for fields whose column can be out of view.
12. **The search runs while typing**, without a button.
13. **Keyboard focus stays in the list** after sorting, filtering or searching, rather than going to the page's title.
14. **Pending tasks keep visible buttons on each row**, since acting on them is the page's purpose.
15. **The bar for selected rows shows only while something is selected**, in the place of the toolbar. Support's note is in it.
16. **There is no reorder mode for questions**: a drop, or Move up or down, is saved at once. While the list is sorted or filtered neither is offered, and the menu says why.
17. **"New category" in the move dialog makes a draft category** of the same kind (opinion or information) as the first question moved. The questions moved there are hidden from voters until the category is published.
18. **Moving an answered question between an opinion and an information category is asked first**, with the number of answers.
19. **A duplicate** is named "(copy)" and stands below its original as a draft. Its video and picture are not copied; its AI texts are, drafts as drafts.
20. **Deleting several questions** needs their number typed. A single one still needs its external id.
21. **A category with questions cannot be deleted**: the action is disabled and says so.
22. **The status filter** has visible, draft and hidden by its category.
23. **The rule for a scale's values** passes over a choice without a value, and lets a scale stored in another order be until its choices are edited, so no live question breaks.

## Open

