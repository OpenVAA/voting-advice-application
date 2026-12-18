---
'@openvaa/filters': minor
---

The filters' missing-value sentinel is exported as `MISSING_FILTER_VALUE` instead of `MISSING_VALUE`, so it no longer shares its name with `@openvaa/core`'s `MISSING_VALUE`; `isMissing` and `MaybeMissing` are unchanged. A question filter reads an answer through the question's `ensureAnswer`, so an answer the question rejects, such as a choice id it does not list or an array given to a single choice question, is `MISSING_FILTER_VALUE` instead of a value or a thrown error. `ChoiceQuestionFilter` looks choices up with the question's own `getChoice` and its public `getChoice` is removed; an id the question does not list sorts last and has no `object`. `LOGIC_OP` is `as const`, so `LogicOp` is `'And' | 'Or'`, and `NumberFilter`'s getter `exludeMissing` is renamed `excludeMissing`, pairing with its setter.
