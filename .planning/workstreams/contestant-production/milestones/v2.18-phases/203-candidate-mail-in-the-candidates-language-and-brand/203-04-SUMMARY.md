---
phase: 203-candidate-mail-in-the-candidates-language-and-brand
plan: 04
subsystem: E2E (Playwright)
tags: [e2e, mail, i18n]
requires: [203-01, 203-02, 203-03]
provides:
  - "candidate-mail E2E project (3 tests), a base leaf named in PERM_CHAIN_ANCHOR"
affects: [phase-close full run]
key-files:
  created:
    - tests/tests/specs/contestant/candidate-mail.spec.ts
  modified:
    - tests/playwright.config.ts
    - tests/README.md
    - tests/tests/utils/invitationConstants.ts
decisions:
  - "Spec writes its own unnominated candidates and users under CANDIDATE_MAIL_ADDRESS_PREFIX with an 8-hex run tag; candidates found for cleanup by last_name prefix (no dependence on the identity-registration witness function)"
  - "dynamic.appName overridden in sv only (derivation grep empty)"
metrics:
  completed: 2026-12-01
  tasks: "3 of 3 done; Tasks 2-3 made on the merged wave B tree (2026-12-02)"
---

# Phase 203 Plan 04: candidate-mail E2E project Summary

**Status: complete** (deferred E2E made on the merged wave B tree: `tests/e2e-runs/waveB-final-full` (872/872, exit 0, no void marker)). Task 1 (the spec, its project, the anchor entry, the README row) is committed and passes the fast checks. Tasks 2 (red run R, green run G) and 3 (deferral check, phase-close full run, VALIDATION sign-off, todos closed) are E2E-bound and deferred to the orchestrator under the wave B rules; `203-VALIDATION.md` and the two pending todos were left untouched for that reason (the plan closes the todos only once Task 2 is green and signs VALIDATION off only after the full run).

## Commits

| Task | Commit | Subject |
| ---- | ------ | ------- |
| 1 | `9623e24e2` | test(203-04): add the candidate-mail E2E project for stored locale, send-email language and branded recovery mail |

## Fast checks

`playwright test --list` for `candidate-mail` (3 tests) and `perm-closed-project` (pulls the 3 in: derived as a base leaf); `yarn test:unit:tests` 495/495; `TURBO_ENV_MODE=loose yarn lint:check` exit 0 (incl. `typecheck:tests`, eslint playwright rules); prettier clean. Evidence: `evidence/203-04-e2e.md`.

## Deferred E2E (for the orchestrator)

**Made on the merged wave B tree (2026-12-02, HEAD `5eeccd496`), see `evidence/203-04-e2e.md`:** with the source changes of plans 01-03 reverted in the working tree, each of the three tests failed on its discriminating assertion (`tests/e2e-runs/waveB-203-04-red`, `-red-b`, `-red-c`; one run per test, since the serial block skips after a failure); green `tests/e2e-runs/waveB-203-04-green` 3/3. Covering run: `tests/e2e-runs/waveB-201fix-perm-closed-2` (872/872). The todo moves and the VALIDATION sign-off this section names are not part of this record.

New spec: `tests/tests/specs/contestant/candidate-mail.spec.ts`, project `candidate-mail`, three tests, each needs red-then-green:
1. `stores the language a candidate uses` (red: the `preferred_locale === 'sv'` poll; fix = plan 02's layout)
2. `send-email uses each candidate’s language and the project default` (red: C's subject is `<tag> fi`; fix = plan 01's `send-email/index.ts`)
3. `account-access mails carry the project’s name and overrides` (red: B's subject is the shipped one; fix = plan 03's account-access files)

Commit ids for the reverse-apply (only this phase's own diffs):
- plan 02, `apps/frontend/src/routes/contestant/(protected)/+layout.server.ts`: FIRST = LAST = `78b52c7a6` → `git diff 78b52c7a6^ 78b52c7a6 -- <file> | git apply -R`
- plan 01, `apps/supabase/supabase/functions/send-email/index.ts`: FIRST = LAST = `e400b00df`
- plan 03, `apps/supabase/supabase/functions/account-access/{mailTemplates,linkIssue,addressConfirmation,index}.ts`: FIRST = `b5e3d48fa`, LAST = `921a5c810`

(SHAs are this branch's; they change if the orchestrator rebases. Note the reverted `mailTemplates.ts` makes the shipped subjects the old ones, so in R any other project reading the subject constants would differ, which is why R runs `--project candidate-mail --grep` only.)

Commands the plan wanted (all under `flock -o "$HOME/.openvaa-e2e-v2.lock"`, after the `schema_migrations` vs tree check):
- R: the locked trap-restore shell of the plan with `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/203-red --no-db-reset --no-watch --project candidate-mail --grep "stores the language|send-email uses|account-access mails"`; all three red on their discriminating assertion.
- G: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/203-candidate-mail --no-db-reset --no-watch --project candidate-mail` → 3 passed.
- Deferral check: `git log --format='%h %s' <last code commit>..HEAD -- apps packages tests` for plans 01 (`e4de64521`), 02 (`78b52c7a6`), 03 (`921a5c810`) lists only 203 commits on this branch; on the merged wave tree it will list sibling commits, so the deferrals of 01-03 lapse into the wave's full run (and `--project perm-closed-project` covers them).
- Full run: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/203-full --no-db-reset --no-watch`.

Expected deltas against the last full run on record (`tests/e2e-runs/196-full`, 773/773, 760 titles, or the newest at merge): `candidate-mail` **+3 tests, +3 titles**; every other project unchanged in count. Changed expectations in existing projects (same counts): every spec reading `SIGN_IN_LINK_EMAIL_SUBJECT`, `SIGN_IN_LINK_EMAIL_SUBJECT_FI`, `RECOVERY_LINK_EMAIL_SUBJECT`, `ADDRESS_CONFIRMATION_EMAIL_SUBJECT` now expects `Election Compass: …` / `Vaalikone: Kirjautumislinkki`, and every protected Contestant load may make one `updateUser` when the request locale differs from the stored one.

After G is green: `git mv` the two pending todos (`.planning/todos/pending/2026-11-28-persist-contestant-preferred-locale.md`, `…-account-access-mails-use-project-customisation.md`) to `completed/` with `## Resolution` (migration `00008_candidate_mail_locale_and_brand.sql`, renumbered `00010` at merge; pgTAP `63-candidate-mail-locale.test.sql`); after the full run, sign off `203-VALIDATION.md`.

## Deviations from Plan

1. **[Wave rule] Tasks 2-3 deferred** (E2E); VALIDATION and todos untouched.
2. **Address prefix added to `invitationConstants.ts`** (`CANDIDATE_MAIL_ADDRESS_PREFIX`, in `INVITATION_ADDRESS_PREFIXES`), since prefixes live there; not in the plan's `files_modified`.
3. **Cleanup of candidates by `last_name` prefix** through the service-role client rather than `removeOwnEntitiesOfUsersByEmailPrefix`, which needs the test-only `test_identity_registrations` function.
4. **Docblock rigidity line** reworded so the `expect.soft` grep criterion prints 0.

## Known Stubs

None.

## Self-Check: PASSED

`tests/tests/specs/contestant/candidate-mail.spec.ts` exists; commit `9623e24e2` on the branch.

## Wave B close (2026-12-02)

**Status: complete.** Task 2: red runs `waveB-203-04-red`, `-red-b`, `-red-c` (each on its discriminating assertion), green `waveB-203-04-green` 3/3. Task 3: the deferral check lapsed on the merged tree (sibling merges and wave B fixes after plans 01-03's last code commits), so the covering `perm-closed-project` run (`waveB-201fix-perm-closed-2`, 872/872) was made, then the full run `tests/e2e-runs/waveB-final-full` (872/872, 0 failed, 0 did not run, exit 0, no void marker; reconciled against `196-full` 773 with the summed wave B deltas, +99); `candidate-mail` +3. No wave B fix touched this phase. Both todos moved to `completed/` with resolutions; VALIDATION signed off. Details: `evidence/203-04-e2e.md` § DEFERRAL CHECK and FULL RUN.
