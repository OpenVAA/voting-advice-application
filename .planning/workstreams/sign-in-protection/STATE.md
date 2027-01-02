---
gsd_state_version: 1.0
milestone: v2.29
milestone_name: Sign-in Protection
status: verifying
stopped_at: "Phases 350-356 done and pushed (draft PR #1048); full browser suite 1,505 pass at 20fb5fc4e"
last_updated: "2027-01-01T16:00:00.000Z"
last_activity: 2027-01-01
last_activity_desc: Built on the operator's "Start all with the defaults"
progress:
  total_phases: 7
  completed_phases: 6
  total_plans: 4
  completed_plans: 4
  percent: 86
---

# Project State

See `REQUIREMENTS.md` and `ROADMAP.md` beside this file, and each phase's `CONTEXT.md` under `phases/`.

**Current focus:** none; the close (356) is done: the full browser suite passed (1,505) at 20fb5fc4e on 2027-01-01. Left: the hosted rate-limit probe results for `351-SPIKE.md`. Everything is on `claude/project-thread-rjvauz`, draft PR #1048 into `akita-ship-wip`. Nothing is merged or deployed.

**Built (2027-01-01), by phase:**

- 350, notices: migration 00113, `private.account_notices`, `private.account_notice_enqueue`, Edge Function `account-notice`. Auth reports only a signed-in user's own change, so any other writer calls the enqueue function itself.
- 351, spike: `351-SPIKE.md`. The hosted half waits for the operator's run of `probe/hosted-rate-limit-probe.sh`; nothing else waits on it.
- 352, per-visitor limits: Edge Function `password-sign-in`, called by the frontend server with the visitor's address. The code sign-in of `account-access` still shares one bucket.
- 353, rule and setting: migration 00114, `access.contestantSecondFactor`, floor `contestant_second_factor`.
- 354, screens and recovery: the Contestant App's `secondFactor` gate; migration 00115, `admin_remove_editor_second_factor`, the button on the contestant page; `BOOTSTRAP_CONTESTANT_SECOND_FACTOR`. Not built: the exemption of test candidates (no marker on the base branch yet), and a contestant's own "Your settings" screen for turning the factor on, which the `admin-components` workstream builds.
- 355, bot check: Turnstile, off by default; not driven in a browser with the check on (the provider is unreachable from the build host).
- Also, on the operator's word: every deployment holds `IDENTITY_CALLBACK_SERVER_SECRET`.

**For the downstream repositories at their next sync:** the Supabase root copy exports `TF_VAR_identity_callback_server_secret` on every plan and takes `captcha_secret`; every AWS root's `environment_values` gets `PUBLIC_CAPTCHA_SITE_ID = ""`. Next free migration: 00116.

**Agreed with the other threads (2027-01-01):**

- `admin-components` (branch `claude/project-thread-h0zeo4`, phases 360-369) builds the shared "Your settings" component (its step 6) and the schema-driven project settings page (step 4). This workstream gives the setting a group and texts, and attaches to the component. The button that removes a contestant's factor goes in the `tools` of its candidate page (step 3), placed by this workstream after that step lands. Its step 8 names the helper for test entities, which the second-factor rule must exempt. Its step 9 adds an early exit to `private.pre_request`; this workstream does not plan to touch that function.
- `claude/project-thread-iiou70` (PR to be opened) makes `passwordNeedsSecondFactor` in `#lib/auth/passwordSecondFactor.ts`, `SECOND_FACTOR_BEFORE_PASSWORD_GATE` in `#lib/auth/gates` and `SecondFactorGate` in `#lib/dynamic-components/gates` the one place for the gate. Phase 354 adds an entry to `CONTESTANT_GATES` there; it writes no second view.
- Migrations: `akita-ship-wip` is at 00112. Numbers are taken when a phase is built; whoever lands second renumbers.

**Open choices for the operator:** built with the default each phase's `CONTEXT.md` assumes; each may be changed.
