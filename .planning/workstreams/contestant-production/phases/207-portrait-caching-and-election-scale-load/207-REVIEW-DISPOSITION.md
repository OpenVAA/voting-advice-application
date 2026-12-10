---
phase: 207
review: 207-REVIEW.md
titles: json
findings:
  - id: WR-01
    severity: warning
    disposition: fixed
    title: "`load-accounts teardown` and `verify-clean` match the address prefix only; domain, project and served-project scope nothing"
    source: "33c1a6f67"
  - id: WR-02
    severity: warning
    disposition: deferred
    title: "A one-year `immutable` lifetime on portraits the app deletes; removed photos stay publicly served from the CDN"
    reason: "documented (cf58a764d); decision routed to phase 210 via .planning/todos/pending/2026-12-10-207-portrait-cache-lifetime-on-delete.md"
  - id: WR-03
    severity: warning
    disposition: fixed
    title: "The candidate journey shape cites a measurement script that exists only under `.planning/`"
    source: "a1158c257"
  - id: WR-04
    severity: warning
    disposition: fixed
    title: "Comment Hygiene — a comment this phase rewrote keeps a decision id"
    source: "d9aa05790"
  - id: WR-05
    severity: warning
    disposition: fixed
    title: "Impossible-state guard — the saver fallback in `attempt` (would reintroduce the fixed bug)"
    source: "4cdba5b82"
  - id: WR-06
    severity: warning
    disposition: fixed
    title: "The candidate harness ends sessions silently; a run can \"meet\" a step at a fraction of the load it claims"
    source: "dcde57354"
  - id: IN-01
    severity: info
    disposition: deferred
    title: "Renditions need image transformations, and nothing turns them off"
    reason: "operator decision 207-15-A: info items not taken in 207"
  - id: IN-02
    severity: info
    disposition: deferred
    title: "`STORED_IMAGE_CACHE_CONTROL` is not a `Cache-Control` value"
    reason: "operator decision 207-15-A: info items not taken in 207"
  - id: IN-03
    severity: info
    disposition: deferred
    title: "The admitted-origin and refused-path rules are duplicated across shell and JS, and have already diverged"
    reason: "operator decision 207-15-A: info items not taken in 207"
  - id: IN-04
    severity: info
    disposition: deferred
    title: "The load-check tests pin source text, not behaviour"
    reason: "operator decision 207-15-A: info items not taken in 207"
  - id: IN-05
    severity: info
    disposition: deferred
    title: "The default address prefix carries the phase number"
    reason: "operator decision 207-15-A: info items not taken in 207"
  - id: IN-06
    severity: info
    disposition: deferred
    title: "Already-defended-elsewhere — the cookie jar is cleared explicitly on every iteration"
    reason: "operator decision 207-15-A: info items not taken in 207"
  - id: IN-07
    severity: info
    disposition: deferred
    title: "A library module imports its type from a CLI entry module"
    reason: "operator decision 207-15-A: info items not taken in 207"
  - id: IN-08
    severity: info
    disposition: deferred
    title: "The first call of a split import is not bounded by `maxRows`"
    reason: "operator decision 207-15-A: info items not taken in 207"
  - id: IN-09
    severity: info
    disposition: deferred
    title: "The expiry of `--link-tokens` is undocumented"
    reason: "operator decision 207-15-A: info items not taken in 207"
  - id: IN-10
    severity: info
    disposition: deferred
    title: "`storage_bytes_per_journey` undercounts responses that carry no `Content-Length`"
    reason: "operator decision 207-15-A: info items not taken in 207"
open: 0
total: 16
recorded: 2026-12-10T07:12:41.773Z
updated: 2026-12-10
updated_by: "plan 207-15, operator decision 207-15-A"
fixed: 5
deferred: 11
---

# Phase 207: Code Review Disposition

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| WR-01 | warning | fixed | 33c1a6f67 |
| WR-02 | warning | deferred | documented (cf58a764d); decision routed to phase 210 via .planning/todos/pending/2026-12-10-207-portrait-cache-lifetime-on-delete.md |
| WR-03 | warning | fixed | a1158c257 |
| WR-04 | warning | fixed | d9aa05790 |
| WR-05 | warning | fixed | 4cdba5b82 |
| WR-06 | warning | fixed | dcde57354 |
| IN-01 | info | deferred | operator decision 207-15-A: info items not taken in 207 |
| IN-02 | info | deferred | operator decision 207-15-A: info items not taken in 207 |
| IN-03 | info | deferred | operator decision 207-15-A: info items not taken in 207 |
| IN-04 | info | deferred | operator decision 207-15-A: info items not taken in 207 |
| IN-05 | info | deferred | operator decision 207-15-A: info items not taken in 207 |
| IN-06 | info | deferred | operator decision 207-15-A: info items not taken in 207 |
| IN-07 | info | deferred | operator decision 207-15-A: info items not taken in 207 |
| IN-08 | info | deferred | operator decision 207-15-A: info items not taken in 207 |
| IN-09 | info | deferred | operator decision 207-15-A: info items not taken in 207 |
| IN-10 | info | deferred | operator decision 207-15-A: info items not taken in 207 |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.
