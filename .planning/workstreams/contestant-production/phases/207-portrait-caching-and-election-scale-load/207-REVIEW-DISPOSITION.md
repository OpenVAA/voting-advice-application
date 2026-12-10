---
phase: 207
review: 207-REVIEW.md
titles: json
findings:
  - id: WR-01
    severity: warning
    disposition: open
    title: "`load-accounts teardown` and `verify-clean` match the address prefix only; domain, project and served-project scope nothing"
  - id: WR-02
    severity: warning
    disposition: open
    title: "A one-year `immutable` lifetime on portraits the app deletes; removed photos stay publicly served from the CDN"
  - id: WR-03
    severity: warning
    disposition: open
    title: "The candidate journey shape cites a measurement script that exists only under `.planning/`"
  - id: WR-04
    severity: warning
    disposition: open
    title: "Comment Hygiene — a comment this phase rewrote keeps a decision id"
  - id: WR-05
    severity: warning
    disposition: open
    title: "Impossible-state guard — the saver fallback in `attempt` (would reintroduce the fixed bug)"
  - id: WR-06
    severity: warning
    disposition: open
    title: "The candidate harness ends sessions silently; a run can \"meet\" a step at a fraction of the load it claims"
  - id: IN-01
    severity: info
    disposition: open
    title: "Renditions need image transformations, and nothing turns them off"
  - id: IN-02
    severity: info
    disposition: open
    title: "`STORED_IMAGE_CACHE_CONTROL` is not a `Cache-Control` value"
  - id: IN-03
    severity: info
    disposition: open
    title: "The admitted-origin and refused-path rules are duplicated across shell and JS, and have already diverged"
  - id: IN-04
    severity: info
    disposition: open
    title: "The load-check tests pin source text, not behaviour"
  - id: IN-05
    severity: info
    disposition: open
    title: "The default address prefix carries the phase number"
  - id: IN-06
    severity: info
    disposition: open
    title: "Already-defended-elsewhere — the cookie jar is cleared explicitly on every iteration"
  - id: IN-07
    severity: info
    disposition: open
    title: "A library module imports its type from a CLI entry module"
  - id: IN-08
    severity: info
    disposition: open
    title: "The first call of a split import is not bounded by `maxRows`"
  - id: IN-09
    severity: info
    disposition: open
    title: "The expiry of `--link-tokens` is undocumented"
  - id: IN-10
    severity: info
    disposition: open
    title: "`storage_bytes_per_journey` undercounts responses that carry no `Content-Length`"
open: 16
total: 16
recorded: 2026-12-10T07:12:41.773Z
---

# Phase 207: Code Review Disposition

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| WR-01 | warning | open | - |
| WR-02 | warning | open | - |
| WR-03 | warning | open | - |
| WR-04 | warning | open | - |
| WR-05 | warning | open | - |
| WR-06 | warning | open | - |
| IN-01 | info | open | - |
| IN-02 | info | open | - |
| IN-03 | info | open | - |
| IN-04 | info | open | - |
| IN-05 | info | open | - |
| IN-06 | info | open | - |
| IN-07 | info | open | - |
| IN-08 | info | open | - |
| IN-09 | info | open | - |
| IN-10 | info | open | - |

Dispositions: `open` (recorded, not yet triaged), `fixed`, `skipped`, `deferred`.
