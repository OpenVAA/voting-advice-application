# Milestones

## v2.18 Contestant App — Production Readiness for Nuorten vaalikone 2027 (Shipped: 2026-12-12)

**Delivered:** The Contestant App is ready for the Nuorten vaalikone 2027 deployment: bank-ID self-registered candidates define their own nominations and fill in their profile and answers in fi, sv or en, administrators manage, act as and review contestants, and an operator runbook covers the launch.

**Phases completed:** 16 phases (196–210, with 208.1 inserted), 124 plans, 96 tasks
**Timeline:** 2026-11-28 → 2026-12-12 (15 days)
**Closeout type:** override_closeout (milestone audit `tech_debt`; see `milestones/v2.18-MILESTONE-AUDIT.md`)

**Key accomplishments:**
- Correctness and performance: the slow first route load has a named root cause and a fix (197); sign-in and link-request lookups use an index and a protected load makes one `getUser()` call (198); stale entity data after an admin change, the ordered-choice crash, 320 px overflow, drawer Escape and link lists are fixed (199).
- Nomination integrity: a candidate's nomination save never destroys an administrator's concurrent change, and the write path is version-guarded and bounded in the database (201).
- Language: Finnish is the unprefixed default from `projects.default_locale` alone (202); every mail reaches the candidate in their stored locale and the instance's brand (203); the entry flow fits 320 px in fi, sv and en (206).
- Candidate editing: info questions by category, textarea autosave, one-view opinion answering and reorderable ordered choices (205); accessible Tabs/Expander patterns and wider axe scan coverage (200).
- Admin tools: contestant list and detail with account and entity fixes (208), act-as in the Contestant App's own editors with an audit trail (208.1), and a pending-tasks queue for requested parties, placeholder parents, unconfirmed nominations and name-change requests, with outcome mail in seven locales (209).
- Launch: client errors reach the server log and PostHog with build id and route (204); portraits are cached and sign-in, profile save and answer save were measured at election scale on staging (207); the `contestant-app-launch` runbook covers opening, locking, re-opening, incidents and rollback, rehearsed on staging (210). The closing full E2E suite passed 1018/1018 (`210-full-5`).

**Known gaps (operator-waived requirements):**
- I18N-10: native-speaker review of the Contestant App's fi and sv strings (waived, OD-206-10-2).
- A11Y-13: browser-suggested passwords on the set-password view checked against the rule list (waived, OD-206-10-1).
- A11Y-08 satisfied with an override: rows C.16–C.19 of the identity-provider registration walk deferred to v2.19.

**Verification overrides:** phases 206 and 210 closed with their VERIFICATION.md stale (covered files changed after the verifier ran: for 210 the launch runbook page edited by quick task 261211-txy). Both passed at their last verification.

**Known verification overrides:** 285 newly acknowledged, 0 carried forward from a prior close (see STATE.md Deferred Items): 18 debug sessions, 257 todos, 10 deferred items.

**Before launch (carried to v2.19):** W1 rollback re-approval and zsh-paste fix, W2 `rate_limit_verify` sizing, the dialog delayed-autofocus defect (todos tagged `queued-v2.19`; others gathered in `todos/pending/2026-12-12-v2-18-tech-debt-carried-to-v2-19.md`).

---
