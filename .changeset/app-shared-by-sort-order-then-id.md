---
'@openvaa/core': minor
'@openvaa/app-shared': minor
'@openvaa/data': patch
---

`@openvaa/app-shared` exports `bySortOrderThenId`, a comparator that orders rows by `sort_order` with nulls last and then by id, the order the database gives its lists. `order` in `@openvaa/data` breaks ties between equal orders by id in the same way, so `DataRoot` and `QuestionCategory.questions` no longer keep tied objects in arrival order. Both break ties with `compareIds`, which `@openvaa/core` now exports: it orders ids by UTF-16 code unit, so that their order depends on no locale.
