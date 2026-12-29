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
24. **All languages are open at once only where every translation is expected** (the question's text, a category's name, the choices). Other fields show one language and a button with the count.
25. **Languages stand side by side in the choice table**, but below each other in fields of reading width, where three would be too narrow.
26. **An empty choice text says "Missing"** in its field, in place of a sentence below every choice.
27. **Whether an edit goes to every question with the same choices is asked before the edit**, for scales only. Until answered the choices are locked.
28. **If one of those questions changed meanwhile, nothing is saved** and the admin is asked to reload.
29. **Values belong to the place in the order**: a moved choice takes the value of its new place, which on an answered question is asked about first.
30. **Ready-made sets**: agree/disagree with 5 and with 4 steps, and yes/no. A set, or another question's choices, replaces the choices with new ones, so on an answered question it is refused as removing choices.
31. **The choice table is at most 72 rem wide**; other tables take the whole window.
32. **On a phone a list shows the name and one more column.** The others can be added from the column settings.
33. **A contestant's names and picture are one form with one Save** ("Save details"), in place of a separate upload button.
34. **Yes/no fields in the Admin forms stay checkboxes**, not the switch the new Inputs have, because most of them are options in a list of several.
35. **The save bar is hidden until something changes on every page**, Branding included. A new partner logo's bar always shows, as Cancel is there.

## Open

