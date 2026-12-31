---
'@openvaa/core': minor
'@openvaa/matching': minor
---

Add `orderByDifference` and `orderByDistance` to `@openvaa/matching`, which order questions by how much entities differ on them and by how far entities are from a reference, and the measures behind them, `measureMeanDifference` and `measureMeanDistance`. `MatchableQuestion` has an optional `isMatchable`: `hasMatchableAnswer`, and with it `MatchingAlgorithm.match`, leaves out a question for which it is `false` instead of normalizing its answers.
