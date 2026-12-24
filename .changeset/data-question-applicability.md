---
'@openvaa/data': minor
---

`QuestionCategory.getApplicableQuestions`, and with it `DataRoot.findQuestions` and `Election.getQuestions`, now match a question against the intersection of its category's filters and its own, the rule the `get_questions` RPC applies: a question whose filters share no value with its category's applies to nothing, and an id the root does not hold matches nothing instead of throwing. `Election.getQuestions` applies the election's current `round`. `DataRoot.getApplicableElections` is replaced by `DataRoot.getElectionsHeldIn(constituencies, elections?)`. The `default` question category type is removed: a category is `info` or `opinion`, and one that states no type is `opinion`; `QuestionCategory.isInfo` and `isOpinion` are added. `FILTER_NONE_APPLICABLE` and `isFilterNoneApplicable` are exported. `AllianceNomination.lists` (use `organizationNominations`) and the `MaybeCollection`, `CollectionContent` and `Unmapped` types are removed.
