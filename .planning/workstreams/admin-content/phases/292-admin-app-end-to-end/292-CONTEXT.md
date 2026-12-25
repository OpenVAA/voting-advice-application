# Phase 292 context: Admin App end to end, sign-off and docs

**Goal:** prove the finished Admin App as a whole, and document it. Requirements CLOSE-01 to CLOSE-04. Started on the coordinator's go-ahead (2026-12-24), not the operator's own, so the phase waits for the operator's review. Same branch, no pull request, nothing deployed.

## Decisions
- **D-01 One journey, last in the suite.** `admin-project-setup` empties the suite's own project and builds an election through the Admin App alone, so it can only run after everything that needs the project's rows.
- **D-02 The candidates' answers are given by acting as them.** That is the Admin App's own way; signing in as a candidate is covered by other specs.
- **D-03 The new pages are scanned by section,** one test per section and theme after one sign-in, instead of two tests and two sign-ins per page.
- **D-04 The suite checks the locales the project's settings support** (upstream: English, Finnish, Swedish). The unit tests check that every key exists in all seven.
- **D-05 A full suite runs once,** at the milestone's end (operator's ruling of 2026-12-18).
