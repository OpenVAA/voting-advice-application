---
'@openvaa/matching': minor
---

`hasMatchableAnswer` now keeps a question only when the reference answer normalises to no missing coordinate, matching what distance measurement accepts. Remove the unimplemented `MatchingSpaceProjector` hook (the `projector` option of `MatchingAlgorithm`) and the `allowMissingReference` distance measurement option.
