---
phase: 206-candidate-flow-sign-off-language-fit-and-accessibility
plan: 08
subsystem: manual-walk
tags: [a11y, walk, A11Y-08, A11Y-13, operator-sitting]
requires:
  - "tests/tests/utils/supabaseAdminClient.ts (createInvitations, inviteByEmail, link witness, grantEntity, acceptTermsOfUse, removeUsersByEmailPrefix, removeInvitations)"
  - "tests/tests/utils/accountAccessClient.ts (requestLink)"
  - "apps/frontend/src/lib/utils/password-validation/passwordSuggestionShapes.ts (SuggestionShape, SittingOutcome; plan 07)"
provides:
  - "tests/scripts/manual-walk-setup.ts: the walk's codes, invitation, passwordless project-scope user and editor, with --teardown and --check"
  - "206-WALK.md: the walk script (recording header, before the sitting, flow sections 1-11, carried rows, two rulings, password-shape form, review hand-back)"
affects: [206-09, 206-10, 206-11]
tech-stack:
  added: []
  patterns:
    - "an operator-side CLI under tests/scripts/ that subclasses the suite's admin client for the few reads and writes it alone needs, loads the root .env before importing it, and refuses a non-local URL, the default project and an unknown project"
key-files:
  created:
    - tests/scripts/manual-walk-setup.ts
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-WALK.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-08-setup-check.md
    - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-08-setup-trial.sh
  modified:
    - tests/tsconfig.json
decisions:
  - "206-08: the walk registers four suite-reserved e2e/base candidates (ca-registration, ca-recovery, ca-invitation, ca-scan-used) and --teardown restores them to the dataset's state (OD-206-08-1)"
  - "206-08: the walk's dataset is seeded with `yarn db:seed --template e2e/base --project-id <suite project>`; a data-setup-base run cannot seed it, because its paired teardown project deletes the dataset at the end of the run"
  - "206-08: the default edge runtime serves account-access only with apps/supabase/supabase/functions/.env (from .env.example, PUBLIC_PROJECT_ID set to the suite project) and the stack restarted; the walk's recipe makes the file and removes it afterwards"
  - "206-08: the `manual-walk-` prefix is kept in the script, not added to INVITATION_ADDRESS_PREFIXES; the script refuses to run when it overlaps a suite prefix"
metrics:
  duration: "about 25 min"
  completed: 2026-12-05
  tasks: 2
  files: 5
---

# Phase 206 Plan 08: The walk script and its setup Summary

One walk script, `206-WALK.md`, walks the candidate flow (registration to preview, then log out and sign in) in fi and en, by keyboard and with VoiceOver, with every carried row and its source, the two rulings with recommended answers and the shape-only password form; `tests/scripts/manual-walk-setup.ts` prepares the walk's two codes, email invitation, passwordless project-scope user and password-less editor on a local stack and removes them again, tried on this box.

## Tasks

| Task | Commit | What |
|---|---|---|
| 1 | `ed8610b3d` | `tests/scripts/manual-walk-setup.ts`, `tests/tsconfig.json` (`scripts/*.ts`), `evidence/206-08-setup-check.md`, `evidence/206-08-setup-trial.sh` |
| 2 | `04e036930` | `206-WALK.md` |

## Checks

- `yarn typecheck:tests` exit 0; `yarn eslint tests/scripts/manual-walk-setup.ts` exit 0; prettier clean.
- `yarn assert:comment-hygiene` 0 violations; `yarn assert:test-keys-scope` 0 findings, self-test passed.
- `grep -ciE "console\.(log|info)\(.*(token|password|link)" tests/scripts/manual-walk-setup.ts` → 0; `grep -c "scripts/\*.ts" tests/tsconfig.json` → 1.
- `yarn vitest run --config tests/vitest.config.ts invitationConstants` 2 passed (prefix list unchanged).
- Task 1's automated verify, including `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up >/dev/null && yarn tsx tests/scripts/manual-walk-setup.ts --check'` → "Nothing of the walk remains", exit 0.
- Task 2's verify loop: every source id present. `grep -c "Recommended answer"` → 2; `grep -ciE "password: [A-Za-z0-9]"` → 0; no person's name.

**Completeness counts** (`grep -c` on `206-WALK.md`, lines containing the id): P200-a 1, P200-b 1, P200-c 3; 201 row 4 5, row 5 3, row 6 1, row 7 1, row 8 1, row 9 3, row 10 1, row 11 1; 201 limit-7 1, 201 limit-rebuild 1, 201 changed-wording 1; 178 UAT 1 7, UAT 3 22, UAT 6 1, UAT 7 3, UAT 8 8, UAT 9 4; 179 UAT 1 2, UAT 2 1, UAT 4 1; 205 3; 202-05 2.

## The setup trial (evidence/206-08-setup-check.md)

All under `flock -o "$HOME/.openvaa-e2e-v2.lock"`:
- `yarn db:seed --template e2e/base --project-id 00000000-0000-0000-0000-0000000000e2` (49 candidates, 75 nominations);
- `functions/.env` from the template with the suite project, `yarn db:stop && PUBLIC_PROJECT_ID=<suite> openvaa-stack-up` (OPTIONS 200 ×3);
- `yarn tsx tests/scripts/manual-walk-setup.ts` exit 0, the five-row table printed (codes masked in the evidence);
- Mailpit: passwordless 0 → 1, invited 0 → 1; the walk's reset request for the editor answered 200 and its mail arrived (0 → 1);
- `--check` before teardown exit 1; `--teardown` users 3, invitations 2, candidates restored 4; `--check` exit 0; refusals of the default and an unknown project exit 2;
- `functions/.env` removed, `yarn db:stop`, `openvaa-stack-up` exit 0.

## E2E

No E2E test was added or changed, and no default project runs the script, so there is no targeted green run and no delta. One wrapper run was made to try the plan's seeding route: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/206-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/206-08-seed --no-db-reset --no-watch --project data-setup-base'` → exit 0, 2/2 (`data-setup-base`, `data-teardown-base`), restore ok. It is not test evidence; it showed that the route leaves no dataset (see Deviations).

**Deltas against `209-full-2` (973):** every project 0 in this plan. Phase total unchanged at +43 (reference 1016). **Title pins:** none added, renamed or removed. `admin-account-flows.spec.ts:161` not run.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] A `data-setup-base` run cannot seed the walk**
- **Found during:** Task 1
- **Issue:** the plan's seeding step (`e2e-run.sh … --project data-setup-base`) runs the paired `data-teardown-base` project at the end, which deletes the dataset: the suite project held 0 candidates afterwards.
- **Fix:** the script's messages and the walk's "Before the sitting" seed with `yarn db:seed --template e2e/base --project-id <suite project>` and install the link-request witness with `psql … -f apps/supabase/supabase/tests/fixtures/invitation-link-witness.psql` (a docker-exec form for a host without psql).
- **Files:** `tests/scripts/manual-walk-setup.ts`, `206-WALK.md`, evidence. **Commit:** `ed8610b3d`

**2. [Rule 3 - Blocking] `account-access` answers 500 on a stack started with only `PUBLIC_PROJECT_ID` exported**
- **Found during:** Task 1
- **Issue:** the edge runtime log read `Missing required environment variable: FUNCTIONS_SECRET_KEY_NAME`; the default runtime needs `apps/supabase/supabase/functions/.env`, which this box's stack-up helper does not create (208-06's deferred-items note describes the same).
- **Fix:** the recipe makes `functions/.env` from `.env.example` with the suite project's id before the restart, and removes it after the sitting; the trial does the same and restores the shared stack.
- **Files:** `206-WALK.md`, evidence. **Commit:** `ed8610b3d`, `04e036930`

**3. [Plan wording] The editor account is created with no password, not "password-holding"**
- The plan asks for a password-holding candidate whose password the operator sets through the reset path, and for a script that never sets a password. The account is created through the admin API with a confirmed address, no password, the editor grant and the terms of use accepted; the trial proved the reset request reaches it (mail 0 → 1). It holds a password once the walk sets one.

**4. [Plan wording] The email invitation's mail is sent by the script**
- The trial requires the invitation's mail in Mailpit, so the script asks for it (as an administrator's "invite" does) and then gives the address's one-mail-a-minute slot back, so the walk's own request from the register screen is not refused.

## Operator decisions

- **OD-206-08-1** (in `206-OPERATOR-DECISIONS.md`): the walk uses four suite-reserved `e2e/base` candidates, restored by `--teardown`, and seeds with `yarn db:seed`.

## Notes for later plans

- **206-09 (baselines):** `206-WALK.md` row C.2 lists the four PNG paths; if plan 09 changes them or their names, update the row.
- **206-10 (sitting):** start from `206-WALK.md` § Before the sitting. Rows CI1/CI2 (C.16-C.19) are staging rows; "not walked: environment" makes each a finding. The password table's rows map onto `RECORDED_SHAPES` / `SITTING` as plan 07's notes say: the `source` string `Chrome 131 (macOS 15)` form, one `SITTING` outcome per browser and per manager on both surfaces, a manager not used becomes `{ finding: 'F-nn' }`, and every `'passes'` needs one `RECORDED_SHAPES` row with the identical source and the sitting's date. The two rulings' "Operator's answer" lines are to be filled there. Run `--teardown` and `--check` at the end of the sitting: a walk left in place makes the suite's specs on the four candidates fail.
- **Gap round:** Ruling 2 (drop `role="button"` on `Button`'s `<a>` branch) is a component-wide change with a role test per branch, if accepted.
- **Shared stack:** the `e2e/base` rows remain in the suite project after the trial; the next `data-setup-base` run tears them down and reseeds. `functions/.env` is absent again.

## Known Stubs

The walk's result cells, the recording header, the rulings' "Operator's answer" lines and the password table are empty by design: the sitting (206-10) fills them.

## Self-Check: PASSED

- FOUND: tests/scripts/manual-walk-setup.ts
- FOUND: .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-WALK.md
- FOUND: .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-08-setup-check.md
- FOUND: ed8610b3d, 04e036930
