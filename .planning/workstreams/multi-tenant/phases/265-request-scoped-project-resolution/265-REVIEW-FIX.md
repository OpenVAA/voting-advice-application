---
phase: 265-request-scoped-project-resolution
status: partial
fixed: [CR-01, WR-01, WR-02, WR-07, IN-01, IN-06]
deferred: [WR-03, WR-04, WR-05, WR-06, WR-08, IN-02, IN-03, IN-04, IN-05]
---

# Phase 265 review fixes

| Finding | Disposition | Commit |
| ------- | ----------- | ------ |
| CR-01 job store keeps the previous project's jobs | Fixed: the store records its project, resets jobs and the past-jobs cursor on a change, and drops a reply for a project it has left. New test `jobStates.project.svelte.test.ts`, seen red without the reset. | see git log `fix(265): reset the Admin App job store` |
| WR-01 failed project list read as "no project" | Fixed: 503. Test seen red without it. | `fix(265): answer 503 ...` |
| WR-02 projectless admin endpoints and actions 500 | Fixed: `requireAdminIdentity` answers forbidden when `locals.projectId` is undefined. Test seen red without it. | same |
| WR-07 planning references in comments | Fixed in `projectDefaultLocale.ts`, `routes/+layout.ts` and the two feature `+layout.ts` copies (still byte-identical). | `docs(265): correct comments ...` |
| IN-01 stamp says no header decides the host | Fixed in `stamp.ts`. | same |
| IN-06 `ADMIN_PROT` comment | Fixed. | same |

## Deferred, with the phase that owns them

- **WR-03** protected layout does not rerun on a client-side project change: the handle runs on every server request, including the `__data.json` of a client navigation, so the grant check still runs; the layout is not a second check there. Phase 271 (SEAM-02 replaces the route seam).
- **WR-04** `/api/usage` is tenant-only, so Admin App pageviews are not relayed on the central host: a product decision on central-host analytics. Phase 273.
- **WR-05** unknown hosts share the memo cap with verified ones: a negative-cache split with its own cap. Phase 273 (host mode hardening before it is enabled).
- **WR-06** the login docstring now describes the projectless path, and the deployment guide's host-mode section tells the operator to have each administrator claim their invitation before setting `tenant_zone`. Claiming on the central host waits for Phase 270 (admin mailed links there are undesigned).
- **WR-08** landing redirect drops the sub-path and query: Phase 271.
- **IN-02..IN-05** (duplicated helpers, unused `fetch` argument, archived landing project, memo doc wording): minor, left for Phase 271's rework of the seam.

## E2E

`tests/e2e-runs/265-review-full` at `6cdbfd79a`: exit 0, not void, 1125/1125 passed, no failed, skipped or flaky test, every project's count equal to `restack/E2E-EXPECTED.json` (delta 0). It covers `admin-access` and `admin-a11y-scan`, the projects whose routes the fixes serve.
