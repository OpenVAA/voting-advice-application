---
phase: 274-multi-tenant-sign-off-upgrade-proof-and-docs
plan: 06
subsystem: close
tags: [e2e, full-run, single-mode, upgrade]
requires: [274-05]
requirements: [CLOSE-02, CLOSE-03]
---

# Phase 274 Plan 06: the full single-mode run on the upgraded database Summary

## Preconditions (2026-12-22, before the run)

- No file outside `.planning/` and `CLAUDE.md` has changed since the gates head `bccd5690b`; the working tree is clean in `apps/frontend/src`, `tests/scripts` and `instance`.
- **No reset since the upgrade.** The container restarted, so Docker was started again with `openvaa-stack-up` on the same volume. Then: 46 migrations, last `00046`; one project, `92c0f83b-03a3-461d-8476-ac2d56bc39ab` "Upgrade Proof v2.21"; `project_domains` 0; `functions/.env` sha256 `2138534b…fc83`, as restored by 274-05.
- **The bridge** (`seed.sql` with `psql`, exit 0). Before it: 1 user, **0** with a NULL token/change column; `admin_audit_log` 0 rows. It added the local fixtures (account and project `…0001`, its settings, two users, a candidate, grants) and updated 3 users.
- **`after-bridge/` equals `after/` on all 13 database files** (`cmp`): the deployment is unchanged by the bridge.
- Audit log 0 → 3, all from project `…0001`: `project.create`, its account-level copy, and `settings.write`. The plan foresaw one row; the bridge also writes that project's settings, and a create is recorded for the account too.
- **A6:** `tests/global-setup.ts`, `tests/tests/setup` and `tests/tests/utils/supabaseAdminClient.ts` hold no sweep of `seed_` rows and no read of every project of account `…0001`; the only hits are the default ids in `packages/dev-seed/src/supabaseAdminClient.ts:32,58` and a comment on prefixes. Only `admin-account-flows.spec.ts:203,223` grants on an account or globally; "Upgrade Proof v2.21" sorts after "Default Project", so it is not the first project by name (`namedProjectHandle.ts`).

## Expectations, written before the run

`wrapper-exit` 0, `exit` 0, no void marker, `preflight-failures` 0; `frontend_mode=single`, `edge_mode=single`, `instance=repo`, `no_deps=0`; 1199 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run; each project equal to `restack/E2E-EXPECTED.json` (the table in 274-04-SUMMARY); titles equal to `tmp/274-04-list/tip-default.txt`.

## Runs

| Run dir | Head | Playwright time | Outcome |
|---|---|---|---|
| `tests/e2e-runs/274-full` | `d998403fe` | 80.6 min | **green, judged**: 1199 passed; first attempt |

## Judgement of `274-full`

- `wrapper-exit` 0, `exit` 0, no void marker (heartbeat's largest delay 119 ms), `preflight-failures` 0. The wrapper restored the stack.
- Posture as expected: `frontend_mode=single`, `edge_mode=single`, `instance=repo`, `no_deps=0`, 3 workers, 0 retries.
- `observed_expected=1199`, `observed_unexpected=0`, `observed_flaky=0`, `observed_skipped=0`; did not run 0. `e2e-spec-verdict.mjs`: `VERDICT OK`.
- All 148 projects of `E2E-EXPECTED.json` equal in passed and total; no project outside it ran.
- Titles: the run's 1199 identities (`project › file › title`) equal the tip's listing; `tmp/274-06-titles.diff` is empty.
- **Expected 1199 = 1199 (`270.1-full-4`) + 0 (271) + 0 (272) + 0 (273) + 0 (274, opt-in moves).**
- **The run used the database upgraded from v2.21:** after it, the scratch deployment's project (created 2026-12-21, before the upgrade) is still there, with 46 migrations and `project_domains` 0.

No fix, no code commit; the gates head stays `bccd5690b`. This is the last full run.
