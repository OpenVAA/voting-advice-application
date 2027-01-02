# Phase 341: the table

Requirements TAB-01 to TAB-05. Status: built.

1. `AdminTable`: sorting and filters in the menu of a column's header, columns that hide by the table's own width (container query), the user's choice of columns, a "…" menu per row, groups with their own menu, dragging with a drop line only where a drop is allowed, Shift for a range of checkboxes.
2. `FilterBar`: the count and "Filters" at the start, the search at the end. Fields whose column is always shown are left to the header.
3. `CollectionList` puts the actions on selected rows in the place of the toolbar. `SelectionBar` clears the selection itself.
4. Contestants, support, texts, mailings, pending tasks and the official list use them. The questions list follows in phase 342.
5. Focus stays in the list when sorting, filtering or searching (`data-keep-focus-on-nav`).

Checks: unit tests of the kit and of every Admin route, svelte-check, lint, the downstream contract. Browser checks come in phase 344.
