# Phase 240: Admin Component Audit and Library Decision - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-12
**Phase:** 240-admin-component-audit-and-library-decision
**Areas discussed:** Audit record shape, bits-ui decision rule, Factor-analysis link, Jobs label + v2.20 boundary

---

## Audit record shape

| Question | Options | Selected |
|----------|---------|----------|
| Where the record lives | Phase doc + skill / Phase doc only / Repo doc | Phase doc + skill |
| Granularity | Per pattern + every occurrence / Per pattern, counts only / Per file | Per pattern + every occurrence |
| Shared lib/components | Yes, as reuse candidates / Admin files only | Yes, as reuse candidates |

## bits-ui decision rule

| Question | Options | Selected |
|----------|---------|----------|
| Basis for adoption | Today + known need / Today's count, threshold 3 / Don't adopt now | Today + known need |
| Budget | 0 B voter JS + app.css limit / 0 B both / Measure only | Measure only |
| ESLint boundary | Only if adopted / Always | Only if adopted |

## Factor-analysis link

| Question | Options | Selected |
|----------|---------|----------|
| Front-page link (v2.20-owned file) | AdminNav only, note it for v2.20 / Both now | Both now |
| Route constant + messages | Keep / Delete route constant / Delete everything | Keep |

## Jobs label + v2.20 boundary

| Question | Options | Selected |
|----------|---------|----------|
| Jobs label | New key adminApp.jobs.navTitle / Use adminApp.jobs.title / Rename the page heading too | Rename the page heading too |
| Ownership record | Table in this STATE.md + note to v2.20 / This STATE.md only | Table + note to v2.20 |
| Front-page exception | Exception row in the table / Nothing separate | Exception row |

## Claude's Discretion

- The pattern taxonomy; the measurement method; the E2E proof of the nav fixes; the non-English translations of "Jobs Monitoring".

## Deferred Ideas

- A hard CSS/chunk budget gate (later phases).
- The factor-analysis page itself.
