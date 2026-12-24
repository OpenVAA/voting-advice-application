---
'@openvaa/data': minor
'@openvaa/app-shared': patch
---

Add `OrganizationNomination.allCandidateNominations`, a list's candidate nominations including those on its factions, and `CandidateNomination.organizationNomination`, the party list a candidate nomination sits on directly or via a faction. `Organization.nominatedCandidates` now includes candidates nominated on the organization's factions. `Entity.answeredQuestions` now lists the root's questions, in the root's order, that `Question.isAnswered` accepts. `formatAllianceName` joins the member organizations' names with the locale's list format (`Intl.ListFormat`). `isImage` and `removeDuplicates` are exported, and `@openvaa/app-shared`'s `isImage` is the data package's. The question type maps `QuestionVariant` and `QuestionVariantData` are derived from `QUESTION_VARIANT`, and `isEntity`, `isChoiceQuestion` and `isSingleChoiceQuestion` test against `ENTITY_TYPE`, `CHOICE_QUESTION_TYPE` and `SINGLE_CHOICE_QUESTION_TYPE`.
