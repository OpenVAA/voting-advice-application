---
'@openvaa/app-shared': minor
---

A question's stored `customData.arguments`, `customData.infoSections` and `customData.terms` are now each a list for every locale: `LocalizedQuestionArguments`, `LocalizedQuestionInfoSections` and `LocalizedTermDefinitions` are `LocalizedObject`s of `Array<QuestionArguments>`, `Array<QuestionInfoSection>` and `Array<TermDefinition>`. `LocalizedArgument` is removed, and `LocalizedQuestionInfoSection` and `LocalizedTermDefinition` are replaced by the plural types. The in-memory `CustomData['Question']` keeps the resolved lists of one locale.
