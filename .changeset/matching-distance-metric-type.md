---
'@openvaa/matching': minor
---

`DISTANCE_METRIC` is `as const satisfies Record<string, MetricFunction>`, so `DistanceMetric` is the union of its three metric functions and reading a key it does not have fails to compile.
