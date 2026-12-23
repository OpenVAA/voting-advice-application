---
phase: 275-admin-flows-across-hosts
plan: 05
requirements: [RES-07, ACC-08]
completed: 2026-12-23
---

# Phase 275 Plan 05: Docs, CI and the final proof Summary

Commits: `c285eebc7b`, `d5b04825d9`, `38f871344d`, `4b20025d73`, `7987581bf7`

The deployment, Admin App, Edge Function and operations pages and `CLAUDE.md` describe administrators on a deployment of several hosts. CI's `e2e-opt-in` job runs `admin-across-hosts`.

**First final run, red.** CI run 51289682939 (tree of `d5b04825d9`): 11 of 12 jobs green; `e2e-tests` 659 passed, 1 failed, 539 did not run. The voter journey's re-ranking test pressed Enter on Remove before the navigation's focus reset had landed, so the press went to the heading. Forcing the reset between the focus and the key press gave the same error at the same line (`275-focus-red-6`); with the wait added, the same forced timing passed (`275-focus-fixed`). Fixed in the tests, at that step and at three others with the same weakness (`4b20025d73`). The product code was not at fault.

**Also fixed:** Return on the Contestant App's email sign-in page keeps `redirectTo` (`7987581bf7`, verification warning W3 in part).

**Second final run, green.** CI run 51303701576 (tree of `7987581bf7` without `.planning/`): 12 of 12 jobs; `e2e-tests` 1199 passed and the consent-free run 7; `e2e-opt-in` 11, 6, 9, 6, 11 and 8 passed; `e2e-visual` 8.

Local runs after the fixes: `275-voter-journey` 5/5, `275-contestant-journey` 7/7, `275-green-2` 11/11.

Left as known limits: see `v2.23-MILESTONE-AUDIT.md`, "Known limits of Phase 275".
