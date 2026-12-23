---
phase: 273-two-project-isolation-proof
verified: 2026-12-21T12:58:00Z
status: human_needed
score: 4/4 must-haves verified (3 roadmap success criteria + RES-05); SC3's full-run sentence deferred to Phase 274 by the dated ROADMAP note; the must_haves of plans 01-06 spot-checked against the code and the run directories, none contradicted
overrides_applied: 0
deferred:
  - truth: "The phase closes on a green full E2E run in single mode with the two-project spec green (SC3, last sentence)"
    addressed_in: "Phase 274"
    evidence: "ROADMAP § Phase 273 SC3 dated note (2026-12-21): the full run moved to Phase 274 under the operator's E2E policy of 2026-12-18 (operator answer S1). Phase 274 SC2: 'One complete full E2E run (tests/scripts/e2e-run.sh, not void) in single mode is green ... and the two-project host-mode spec is green'. 273's canonical delta is 0 (--list --grep-invert @probe = 1199 in 167 files, re-run here). The two-project spec is green in 273-close-two-project-isolation (8/8)."
  - truth: "scratch-two-project-isolation is part of the canonical suite"
    addressed_in: "Phase 274"
    evidence: "ROADMAP § Phase 274 'Canonical suite (operator E2E policy, 2026-12-18)' names Phase 273's two-project-isolation.scratch.spec.ts (project scratch-two-project-isolation, opt-in, both host-mode flags) and says the eight plant patches can be re-run there."
human_verification:
  - test: "Operator review of the reversible executor choices listed in 273-06-SUMMARY § Pending operator review (273-01 .. 273-05)"
    expected: "Each accepted or sent back, notably: the host-mode gate reading the database mapping before the served-checkout check (fix d4ea4061b, so W2/W3 abort with 0 preflight success lines); project_for_host read anonymously in the spec and global setup; the spec depending on no setup project; pageAnswer reading the first answer of a redirect chain; P4/P5 as two-hunk patches; the seeded P5 run's one-off scripts kept outside the repository and the suite project's app_settings.settings row saved and restored by hand"
    why_human: "Reversible executor choices reserved to the operator"
  - test: "Operator decision on the two CLAUDE.md sentences handed back (273-01-SUMMARY § Handed back: the E2E preflight in host mode; 273-02-SUMMARY: the host-mode paragraph naming scratch-two-project-isolation)"
    expected: "Accepted (applied to CLAUDE.md) or declined; CLAUDE.md is unchanged since the phase start and its host-mode paragraph still names only the two 272 scratch projects"
    why_human: "CLAUDE.md is operator-owned; an agent may not change it on its own authority"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
  status: human_needed
---

# Phase 273: Two-Project Isolation Proof Verification Report

**Phase Goal:** It is proven, not assumed, that one process serving two projects at once never shows one project's anything to the other.
**Verified:** 2026-12-21
**Status:** human_needed
**Re-verification:** No (initial verification)
**Tree verified:** `b8ea5f593` (HEAD). The four closing runs were made at `d0916094c` (each run's `head` file); `git diff --stat d0916094c..HEAD` touches only `.planning/` (ROADMAP, REQUIREMENTS, STATE, 273-06-SUMMARY), so the run evidence applies to the tree. Phase start `94e4919e2` is an ancestor of HEAD. The working tree is clean (`git status --short` empty). The phase's non-planning diff is 10 files: `tests/global-setup.ts`, `tests/tests/support/servedProject.ts`, `tests/tests/utils/servedProject.test.ts`, `tests/playwright.config.ts`, `tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts` (956 lines), `tests/tests/specs/_scratch/README.md`, `tests/scripts/fixtures/support-throttle-clear.psql`, `tests/README.md`, the testing docs page and `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/layout.server.test.ts`. No product source file changed (nothing under `apps/supabase`, `packages`, `instance`, and under `apps/frontend/src` only the one test file).

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | The E2E preflight holds in both modes: in `host` mode it proves the host resolves to the seeded project, and it aborts naming both ids when it does not | ✓ VERIFIED | **Host mode:** `tests/global-setup.ts:36-49` calls `assertServedProjectByHost` when `E2E_FRONTEND_HOST_MODE` is set, with an anonymous `project_for_host` read (`global-setup.ts:76-85`, non-2xx throws rather than reading as unmapped). `tests/tests/support/servedProject.ts:124-190`: (a) `database-mapping` — the database's answer for the tenant host must equal the seeded id; (b) the served-checkout check; (c) `served-project` — the tenant host must answer 2xx with `data-project-id` = the seeded id; (d) `resolution-by-host` — a fresh `preflight-<hex>.localhost` and the central host's `/` must each answer 404 with no attribute, so a server pinned by `PUBLIC_PROJECT_ID` cannot pass. Each failure carries `FAILURE_HEADLINE`, the check, the host, observed and expected ids and the database answer. **Single mode:** `assertServedProject` moved to `servedProject.ts:51-89`; its body is byte-identical to the base's function in `global-setup.ts` (diffed here), called only in the `else` branch (`global-setup.ts:50-55`). **Unit:** `tests/tests/utils/servedProject.test.ts` 18/18 here. **On a real server (run dirs read here):** `273-01-w1-single-spawn-red-2` (frontend spawned `PROJECT_RESOLUTION=single`) exit 1 / wrapper-exit 6, `check: resolution-by-host`, a fresh host answers 200 serving `…00e2`; `273-01-w2-other-project-red-2` `check: database-mapping`, observed `…0001`, expected `…00e2` (both ids named); `273-01-w3-unmapped-red-2` `check: database-mapping`, "the database maps no project to e2e.localhost". Green: `273-01-preflight-host` and `-single`, and all four close runs print `E2E SERVED PROJECT OK …00e2` (with `(host e2e.localhost)` in the three host-mode ones), `preflight-failures` 0 |
| 2 | A two-project spec in `host` mode, under concurrent requests, shows that data, settings, translation overrides, the default locale, the locale subset and the admin gates never cross between the projects, and a support ticket filed in one project is invisible in the other's queue and notifies only its own admins | ✓ VERIFIED | `two-project-isolation.scratch.spec.ts`, project `scratch-two-project-isolation` (`playwright.config.ts:1345-1352`, opt-in under `PLAYWRIGHT_FRONTEND_HOST_MODE`, both host flags' guards name it). Two projects of its own (`…273a01` on `e2e-273-a.localhost`, `…273b01` on `e2e-273-b.localhost`) distinct by data tag in every election name, contact token, `dynamic.appName` override token per locale, default locale (`en`/`fi`) and subset (`[en,fi]`/`[fi,sv]`); hosts mapped last (`:247-261`). Bursts = warm-up + 3 rounds × 8 concurrent requests per target (`burst`, `:385-401`), every answer checked on its own (`expectNoneCrossed`). **(1) data/settings** `servedAs` (`:441-454`): status 200, own `data-project-id`, own data tag and contact present, other's absent. **(2) overrides** `overridesOf` (`:509-520`): title carries own token in the locale asked, other's token absent anywhere; one-at-a-time step then bursts. **(3) default locale**: `<html lang>` and `data-default-locale`. **(4) subset**: non-offered prefixes 307 to `/`, offered prefix 200 in its locale, `data-locales` equal to the project's list. **(5)** two browser contexts at once × 3: title, `document.documentElement.lang`, language switcher items. **(6) admin gates** (`:793-818`): α, β, γ signed in on `admin.localhost` in parallel contexts; each lands in own project; foreign `/admin/<id>` page and `/api/admin/<id>/jobs/active` are bare 404 (status 404, empty body, no `location`); γ reaches both; tenant `/admin` is 404. `projectChoices` in host mode: `layout.server.test.ts:529-600` (α admin of A + entity editor in B offered A alone; β B alone; γ both, `current` per request) — 32/32 here. **(7) support** (`:903-956`): two contexts file through the menu form at once; `ticketsByMarker` own = `[reference]`, other project empty; each admin's `admin_support_tickets` with a search matching both markers equals `[own reference]` (so the other's ticket is not in that queue); notify state `sent`; each admin exactly one notice linking `<central origin>/admin/<project>/support?ticket=<id>`; after both arrive, each has no notice of the other's reference. **Green:** `273-close-two-project-isolation` 8/8 (frontend and edge host mode) |
| 3 | The spec is seen failing against a planted leak, and is green without it. ~~The phase closes on a green full E2E run in single mode~~ (moved to 274 by the dated note) | ✓ VERIFIED | Eight patches in `plants/`, each `git apply --check` clean here; none is in the tree (grep for each plant's marker — `admissionCache`, `cachedProjectId`, `entryOf("")`, `const shared: I18nScope`, `let cached` in `+layout.ts` — empty; the wrapper's `PROJECT_RESOLUTION=host`, `test_project_subdomain_set(:'project', 'e2e')` and the mapping guard are intact at `e2e-run.sh:1680,1684,1720`). Each patch encodes the leak it names (read here): **P1** a module-level `cached` of the root universal load's customization/settings/election/constituency data; **P2** the project-locales memo keyed by `""`; **P3** one shared `I18nScope` object `Object.assign`ed per request; **P4** a per-user admission map in `createNamedProjectHandle`; **P5** the root server load's `projectId` from a module-level cache. **Red runs (results.json read here):** P1 (1) "48 of 48 answers crossed", (2) "4 of 4" one-at-a-time; P2 (2)(3)(4)(5) red; P3 (2) red only; P4 `-2` (6) red: α at `/admin/<B>` got 307 to `/admin/login?errorMessage=userNotAuthorized`, not a bare 404; P5 `-red-2` (7) red at `the ticket filed on e2e-273-a.localhost lands in its own project` (received `[]`), plus (1)(2)(5). W1–W3 as in SC1. Each red run has `dirty_files` ≥ 1 in `env-posture.txt` (the plant), each green/close run 0 and an empty `worktree-status.txt` |

**Score:** 3/3 success criteria verified (SC3's full-run sentence deferred to Phase 274), plus RES-05 satisfied.

### Closing runs (operator E2E policy 2026-12-18: scoped runs at phase close)

Read here from `tests/e2e-runs/273-close-*/` (`exit`, `wrapper-exit`, `head`, `env-posture.txt`, `results.json`, `stdout.log`, `worktree-status.txt`, `restore.txt`):

| Run directory | Project | results.json (expected / unexpected / flaky / skipped) | exit / wrapper-exit | edge / frontend mode | Void |
|---|---|---|---|---|---|
| `273-close-invitation-contract` | `invitation-contract` | 18 / 0 / 0 / 0 | 0 / 0 | single / single | no |
| `273-close-central-recovery` | `scratch-central-recovery` | 6 / 0 / 0 / 0 | 0 / 0 | host / host | no |
| `273-close-central-bank-id` | `scratch-central-bank-id` | 9 / 0 / 0 / 0 | 0 / 0 | single / host | no |
| `273-close-two-project-isolation` | `scratch-two-project-isolation` | 8 / 0 / 0 / 0 | 0 / 0 | host / host | no |

All at head `d0916094c`, `observed_workers=3`, `observed_retries=0`, empty `worktree-status.txt`, `restore: ok`; `tenant-zone-before.txt` = `NULL` in the three host-mode runs. Counts include the `data-setup-base`/`data-teardown-base` dependencies in the first three. Listing re-run here: `--list --grep-invert @probe` = **1199 tests in 167 files** (canonical delta 0); `scratch-two-project-isolation` with both host flags = **8 in 1 file**.

### Plant and red runs

| Plant | Leak encoded | Red run | Outcome (read here) |
|---|---|---|---|
| W1 | Wrapper spawns the frontend with `PROJECT_RESOLUTION=single` in a host-mode run | `273-01-w1-single-spawn-red-2` | wrapper-exit 6, `resolution-by-host` |
| W2 | `e2e.localhost` mapped to `…0001`, wrapper guard commented | `273-01-w2-other-project-red-2` | wrapper-exit 6, `database-mapping`, both ids |
| W3 | `e2e.localhost` not mapped, wrapper guard commented | `273-01-w3-unmapped-red-2` | wrapper-exit 6, `database-mapping`, "maps no project" |
| P1 | Unkeyed module cache in `routes/+layout.ts` | `273-03-p1-root-load-cache-red` | (1), (2) red; 4 passed |
| P2 | `projectLocales` memo with one key | `273-03-p2-locale-memo-red` | (2)–(5) red; 2 passed |
| P3 | One i18n scope shared by concurrent requests | `273-03-p3-shared-i18n-scope-red` | (2) red; 5 passed |
| P4 | Admin admission cached per user | `273-04-p4-admission-cache-red-2` | (6) red; 6 passed |
| P5 | The page's project from an unkeyed cache | `273-05-p5-page-project-cache-red-2` (suite project seeded) | (7) red at "lands in its own project"; (1), (2), (5) red; 4 passed |

The first W3 run (`273-01-w3-unmapped-red`, head `3ced4260c`) aborted at the served-checkout clause naming no project, which led to `d4ea4061b`; the first P5 run (`273-05-p5-page-project-cache-red`, suite project empty) failed (7) at page load. Both are superseded by the `-2` runs above and recorded as such in the SUMMARYs. `273-02-two-project-red` is test (0)'s red-first run (tenant host unmapped).

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Green full `single`-mode E2E run with the two-project spec green (SC3 last sentence) | Phase 274 | Dated SC3 note; 274 SC2 |
| 2 | `scratch-two-project-isolation` joins the canonical suite | Phase 274 | ROADMAP § Phase 274 "Canonical suite" names it |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `tests/tests/support/servedProject.ts` | Both modes' served-project gates | ✓ VERIFIED | `assertServedProject` (moved unchanged) and `assertServedProjectByHost` (three checks + checkout); imported by `global-setup.ts:5` |
| `tests/global-setup.ts` | Mode switch and database read | ✓ VERIFIED | Host branch `:36-49`, single branch `:50-55`, `projectForHost` `:76-85` |
| `tests/tests/utils/servedProject.test.ts` | One case per abort | ✓ VERIFIED | 18/18 here |
| `tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts` | Tests (0)–(7) | ✓ VERIFIED | 956 lines; 8 tests listed; green at close |
| `tests/playwright.config.ts` | Opt-in project, guards | ✓ VERIFIED | `:1345-1352`; both host-flag guards name the project; default listing unchanged |
| `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/layout.server.test.ts` | `projectChoices` of α/β/γ in host mode | ✓ VERIFIED | `:529-600`, 32/32 here; drives the real `load` with `projectResolution` = host |
| `tests/scripts/fixtures/support-throttle-clear.psql` | Clears 273's projects' windows | ✓ VERIFIED | Adds both projects' keys |
| `plants/*.patch` (8) | Re-runnable leaks | ✓ VERIFIED | All apply; none in tree |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| Playwright global setup | host-mode gate | `E2E_FRONTEND_HOST_MODE` → `assertServedProjectByHost` | WIRED (close runs print the host OK line) |
| host-mode gate | database | anonymous `POST /rest/v1/rpc/project_for_host` | WIRED (W2/W3 abort on its answer) |
| wrapper `PLAYWRIGHT_FRONTEND_HOST_MODE` | `E2E_FRONTEND_HOST_MODE` + `scratch-two-project-isolation` | config project list | WIRED (env-posture `frontend_mode=host`) |
| spec | tenant hosts | `test_project_subdomain_set` after all writes; Node `fetch` via `installLocalhostResolution` | WIRED (test (0) green, red without mapping) |
| spec (7) | `support-notify` / Mailpit | `noticesFor` by reference; `expectNotifyState('sent')` | WIRED (edge host mode) |

### Behavioral Spot-Checks (run by the verifier)

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Preflight checks of both modes | `npx vitest run tests/utils/servedProject.test.ts` (tests/) | 18/18 | ✓ PASS |
| `projectChoices` in host mode | `npx vitest run "src/routes/admin/[[project=uuid]]/(protected)/layout.server.test.ts"` (apps/frontend) | 32/32 | ✓ PASS |
| Scratch project collected under both flags | `npx playwright test --list --project scratch-two-project-isolation` | 8 in 1 file | ✓ PASS |
| Default suite unchanged | `npx playwright test --list --grep-invert @probe` | 1199 in 167 files | ✓ PASS |
| Plants apply and are absent | `git apply --check plants/*.patch`; grep of plant markers | 8/8 apply; 0 markers in tree | ✓ PASS |

Not re-run here (recorded in 273-06-SUMMARY): `yarn build`, full `yarn test:unit`, `lint:check`, `format:check`, the typechecks, `db:lint:sql`, the docs build. No E2E, `db:*` or stack command was run.

### Probe Execution

No `scripts/*/tests/probe-*.sh` probes are declared by this phase.

### Requirements Coverage

| Requirement | Source Plans | Status | Evidence |
|-------------|--------------|--------|----------|
| RES-05 preflight in both modes; two-project host-mode spec under concurrency (data, settings, overrides, default locale, subset, admin gates); seen failing against a planted leak | 01-06 | ✓ SATISFIED | SC1-SC3 |

No orphaned requirements: REQUIREMENTS.md maps only RES-05 to Phase 273.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | No `TBD`/`FIXME`/`XXX`/`TODO`/`HACK`, `.only`, `.skip` or `.fixme` added in the non-planning diff | — | — |
| `two-project-isolation.scratch.spec.ts`, `playwright.config.ts` | 34, 1320 | "see phase 274" | ℹ️ Info | The permitted bare reference form |

ℹ️ Info (strength of proof, not gaps):
- The host-mode `served-project` abort (a tenant host serving a project other than the one it is mapped to) is seen red in unit tests only; W1–W3 exercise `resolution-by-host` and `database-mapping` on a real server.
- Under P1 and P5 the crossing was to the suite project `…00e2` (cached first by global setup), not directly A→B; the spec also asserts the other project's tag/token/contact is absent, so a direct cross is caught by the same functions.
- Under P4 a downstream layer (the protected layout) still refused, with a 307 to the login page; the spec caught the hook's leak by insisting on a bare 404.
- Test (7) checks that each opted-in admin (α, β) is notified only of its own ticket; the published contact's mail is not read for isolation.
- The seeded P5 run's seed and teardown were one-off scripts outside the repository; the run's own result (both forms filed and returned references, then (7) failed at the project assertion) corroborates that the suite project was seeded.

### Human Verification Required

1. **Operator review of reversible executor choices** — 273-06-SUMMARY § Pending operator review (273-01 .. 273-05).
2. **The two CLAUDE.md sentences handed back** — 273-01-SUMMARY § Handed back (preflight in host mode) and 273-02-SUMMARY (host-mode paragraph naming `scratch-two-project-isolation`).

### Gaps Summary

No gaps. In host mode the preflight proves the tenant host maps to and serves the seeded project and that the server resolves by host, aborting with the check and both ids otherwise; single mode is unchanged. The two-project spec drives one frontend process serving two projects under concurrent bursts and parallel browser contexts and checks every answer for its own project's id, data, contact, overrides, default locale and subset and the absence of the other's; the Admin App's gates refuse foreign projects with bare 404s; support tickets stay in their project, queue and notices. Each of the five planted product leaks and the three wrapper plants turned it red in a run on disk, and it is green at close without them. The full single-mode run is Phase 274's by the dated note.

---

_Verified: 2026-12-21T12:58:00Z_
_Verifier: Claude (gsd-verifier)_
