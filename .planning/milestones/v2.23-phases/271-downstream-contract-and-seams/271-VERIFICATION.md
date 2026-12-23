---
phase: 271-downstream-contract-and-seams
verified: 2026-12-20T19:20:00Z
status: human_needed
score: 6/6 must-haves verified (3 roadmap success criteria + 3 requirements); the must_haves of plans 01-12 checked against the code, none contradicted
overrides_applied: 0
deferred:
  - truth: "The phase closes on a green full E2E run (success criterion 3, last sentence)"
    addressed_in: "Phase 274"
    evidence: "Superseded by the operator's E2E policy of 2026-12-18 (271-CONTEXT.md § Revision 2; CLAUDE.md E2E rule): a phase closes on targeted runs, the full suite runs at milestone close. Phase 274 success criterion 2: 'One complete full E2E run (tests/scripts/e2e-run.sh, not void) in single mode is green with 0 failed and 0 did-not-run, judged against the last full run with the milestone's summed test-count deltas'. 271's canonical delta is 0 (--list --grep-invert @probe = 1199 on the tip)."
  - truth: "The fixture's E2E project is part of the canonical suite"
    addressed_in: "Phase 274"
    evidence: "ROADMAP § Phase 274 'Canonical suite (operator E2E policy, 2026-12-18)': Phase 271's tests/tests/specs/_scratch/downstream-fixture.scratch.spec.ts (project scratch-downstream-fixture) is moved out of _scratch/, given its tests/README.md inventory row and its E2E-EXPECTED.json decision."
human_verification:
  - test: "Operator review of the merge judgement calls from the 2026-12-20 move onto akita-ship-wip (271-12-SUMMARY.md § Pending operator review)"
    expected: "Each accepted or sent back: Support in ADMIN_FEATURE_PAGES (shown on the Admin home and in the nav); argument condensation offers the project's own locales; bodySizeHandle exemptions keyed by the [[project=uuid]] route ids; rpcRefusalOf calls pass ['forbidden', 'invalid']; ImportRow names a row from any locale's text"
    why_human: "Product and merge decisions reserved to the operator; not phase-271 seam work, carried by the reconcile commit f4a815e3b"
  - test: "Operator review of this phase's close choices and executor choices (271-12-SUMMARY.md § Pending operator review, § Executor choices recorded in 271-01..11)"
    expected: "Each accepted or sent back, notably: the two out-of-plan test/build-order fixes 96ef43754 and a88ddaa02; admin-account-flows as a fourth scoped run and titles compared with --list on the tip instead of 270.1-full-4; $extension/$extension-server as Vite resolve.alias entries rather than kit.config.js aliases; hrefFor deciding host vs single on the client from page.params.project; projectChoices failing closed to the request's project outside host mode; the CLAUDE.md wording 'Vite aliases' applied in aee7de343"
    why_human: "Reversible executor choices reserved to the operator"
  - test: "Open /admin/ext/overview with the fixture overlay (PLAYWRIGHT_DOWNSTREAM_FIXTURE run or OPENVAA_INSTANCE_DIR=tests/downstream-fixture/instance yarn dev) on a phone and a desktop, light and dark"
    expected: "The downstream navigation entry sits after upstream's entries and before the language selection; the project selection block sits above the signed-in group and reads as part of the menu; the fixture page's tables and banner use the Admin kit's look"
    why_human: "Visual placement and look; axe passed in light and dark, but layout quality is not machine-checkable"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
  status: human_needed
---

# Phase 271: Downstream Contract and Seams Verification Report

**Phase Goal:** A downstream repository can add its multi-project Admin UI on top of this repository without patching any upstream file, and the upstream notices when it breaks that promise.
**Verified:** 2026-12-20
**Status:** human_needed
**Re-verification:** No (initial verification)
**Tree verified:** `cc74a6804` (HEAD). The closing runs were made at `a88ddaa02` (each run's `head` file); `git diff --stat a88ddaa02 cc74a6804` touches only `.planning/` (ROADMAP, STATE, `.continue-here.md`, 271-12-SUMMARY), so the run evidence applies to the tree. Phase start `b0588d202` is an ancestor of HEAD.

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | A documented contract states what a downstream adds (routes under a reserved prefix, Admin navigation entries, message namespaces, settings keys, static assets) and that it never patches upstream files; a guard fails when a contract surface changes shape without its documentation, seen failing on a planted change | ✓ VERIFIED | Contract page `apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md` (453 lines): line 3 "never edits, deletes or renames an upstream file"; sections for the overlay directory, Admin pages (`/admin/[<project>/]ext/<page>`), navigation entries, project selection, messages (`ext.`), settings (`ext`), static assets (`/ext/`), public modules, names upstream never adds, worked example, and the guarded block. Linked from docs nav (`navigation.config.ts:115`), the Admin App, routing and static-settings guides, `instance/README.md` and CLAUDE.md (lines 206, 249). Guard `scripts/assert-downstream-contract.mjs` + `scripts/lib/downstreamContractShape.mjs`, run here: exit 0, "247 surface line(s) match". In `lint:check` (package.json:71), which CI's `main.yaml:175` runs. Seen failing: `scripts/tests/extensionContractGate.test.ts` run here, 24/24 (with the turbo-deps test) — planted added `$extension` export, renamed `ButtonProps` member, changed `listPendingTasksAcross` parameter, renamed nav field, a line removed from the page (exit 1), missing/doubled markers, reservation plants in temporary git checkouts; plus the real-tree plant recorded in 271-08-SUMMARY § Planted control (exit 1, reverted) |
| 2 | A downstream registers Admin App routes, navigation entries and the Admin App's project selection without editing an upstream file | ✓ VERIFIED | One upstream dispatcher `routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/` (`+page.server.ts` awaits `parent()` admission before any downstream load, null-prototype lookup with `Object.hasOwn`, every action wrapped in `requireAdminAction`; `+page.svelte` renders the registered component). Pages, nav and selection come from the overlay through `vite.adminExtension.ts` (registered after `settingsTheme`, before `tailwindcss()`, `vite.config.ts:36-44`) and the scanner `scripts/extension/adminExtension.ts`. `AdminNav.svelte` imports `virtual:openvaa/admin-extension-nav`, renders entries via `ROUTE.AdminAppExtension` and `<ProjectSelection projects currentProjectId hrefFor>`; protected `+layout.server.ts` answers `projectChoices` only when `hasProjectSelection` (line 85-86) and tracks `params.project` (line 44). Route constant, params, matcher (`src/params.ts:16`) and `PAGEVIEW_ROUTES` entry present. Unit tests run here: 12 files / 238 tests green (AdminNav, dispatcher server and page, protected layout, scanner, fixture, plugin, aliases, instanceDir, instanceMessages, translate, extPage matcher), `namedProjectHandle.test.ts` 42/42 (WR-08 landing keeps sub-path, IN-04 non-archived first). The fixture proves it with files only under `tests/downstream-fixture/instance/` selected by `OPENVAA_INSTANCE_DIR` |
| 3 | A minimal downstream fixture in this repository's tests adds an Admin page, a navigation entry and a message namespace, and calls ACC-01 and ACC-04 through the admin writer; it builds and passes its own E2E project. ~~The phase closes on a green full E2E run~~ (superseded, deferred to 274) | ✓ VERIFIED | `tests/downstream-fixture/instance/`: `admin/pages/overview/{Page.svelte,page.server.ts}`, `admin/nav.json` (one entry, label `ext.fixture.nav`), `admin/ProjectSelection.svelte` (links carry `data-sveltekit-reload`), `admin/lib/{ProjectsTable.svelte,queue.server.ts}`, `messages/*.json` in seven locales under `ext.fixture`, `static/ext/fixture-mark.svg`. `page.server.ts` calls `createAdminWriter(...).listMyProjects()` (ACC-01) and, via `queue.server.ts`, `listPendingTasksAcross({ page: 1 })` (ACC-04, RPC `admin_pending_tasks_across`), both from `$extension-server`. Build: recorded in 271-12-SUMMARY (exit 0, server marker 0 client / 2 server files, restored); not re-run here (it writes gitignored build and paraglide outputs on a shared checkout); the client-chain and import-surface halves are held by `scripts/extension/fixture.test.ts`, green here. Own E2E: `tests/e2e-runs/271-close-downstream-2` read here — `results.json` 11 expected / 0 unexpected / 0 flaky / 0 skipped, `exit` 0, `wrapper-exit` 0, no VOID marker, `instance=fixture`, `edge_mode=single`, head `a88ddaa02`, clean worktree. The spec compares the page with `get_user_projects` and `admin_pending_tasks_across` read with the admin's session, checks Finnish, the selection, the gated `ping` action and signed-out refusal, 404, the `/ext/` asset, axe light and dark. Red-then-green recorded in 271-10-SUMMARY (`271-10-downstream-fixture-red`: 8 failed under a planted empty registry; those directories stayed in the previous container) |

**Score:** 3/3 success criteria verified (criterion 3's full-run sentence deferred to Phase 274 by the operator's E2E policy).

### Closing runs (operator E2E policy 2026-12-18: targeted runs at phase close)

| Run directory | Project | results.json | exit | Instance | Void |
|---|---|---|---|---|---|
| `271-close-downstream-2` | `scratch-downstream-fixture` | 11/11, 0 unexpected, 0 flaky, 0 skipped | 0 | fixture | no |
| `271-close-admin-a11y-2` | `admin-a11y-scan` (AdminNav and protected layout changed) | 24/24 | 0 | repo | no |
| `271-close-admin-account-flows-2` | `admin-account-flows` (protected `+layout.ts` change) | 27/27 | 0 | repo | no |
| `271-close-consent-free-2` | `analytics-consent-free` (`PAGEVIEW_ROUTES` gained an entry) | 7/7 | 0 | repo | no |

All four at head `a88ddaa02`, `observed_workers=3`, `observed_retries=0`, every test's result `passed`. The first batch without `-2` ran on a stale database (migrations up to the pre-renumbering `00041`) and is not used as evidence. Listed counts on the tip, re-run here: `--list --grep-invert @probe` = **1199** (canonical delta 0); `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 --list --project scratch-downstream-fixture` = **11**.

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Green full E2E run | Phase 274 | SC2 of 274; operator E2E policy 2026-12-18 supersedes SC3's last sentence |
| 2 | Fixture spec joins the canonical suite | Phase 274 | ROADMAP § Phase 274 "Canonical suite" names `downstream-fixture.scratch.spec.ts` |

### Requirements Coverage

| Requirement | Source Plans | Status | Evidence |
|-------------|--------------|--------|----------|
| SEAM-01 contract (adds: reserved-prefix routes, nav entries, message namespaces, settings keys, static assets; never patches) + guard | 02, 05, 06, 08, 11, 12 | ✓ SATISFIED | See SC1. Settings key: `ext: z.record(z.string(), z.json()).optional()` (`storedSettings.schema.ts:217`), `DynamicSettings.ext` with the write route in TSDoc; no upstream reader of `appSettings.ext`. Reservations: `git ls-files instance` = `instance/README.md` only; no tracked `scripts/tests/downstream*.ts`, `.claude/rules/*.md`, `.github/workflows/downstream-*`, `apps/frontend/static/ext/` |
| SEAM-02 routes, nav entries, project selection without upstream edits | 01, 02, 03, 04, 07, 10, 11, 12 | ✓ SATISFIED | See SC2 |
| SEAM-03 fixture uses every seam, ACC-01 and ACC-04 through the admin writer, builds, passes its own E2E | 05, 09, 10, 11, 12 | ✓ SATISFIED | See SC3 |

No orphaned requirements: REQUIREMENTS.md maps exactly SEAM-01..03 to Phase 271, and every plan's `requirements:` field draws only from them.

### Plan must_haves (spot-checked against the code)

| Plan | Checked | Result |
|------|---------|--------|
| 01 | `instanceDir.js`, `apps/frontend/turbo.json` inputs `instance/admin/**`, `tests/downstream-fixture/instance/**`, env `OPENVAA_INSTANCE_DIR`; `turboBuildInputsGate.test.ts:180-193` | ✓ |
| 02-03 | `extensionContract.js`, `vite.extensionAliases.ts`, `$extension`/`$extension-server` modules, three virtual modules + `virtual.d.ts`, plugin order; tests green | ✓ |
| 04 | Dispatcher admission/gate, AdminNav wiring, `projectChoices`, `void params.project`, route/params/matcher/pageview entries | ✓ |
| 05 | `ext.` namespaces through `instanceMessages.ts`, `$extension`'s `t` (`translate.ts`), fixture messages in seven locales; tests green | ✓ |
| 06 | `ext` settings member; `/ext/` asset served (E2E test 7 green) | ✓ |
| 07 | `landingPath` keeps sub-path; non-archived first; `withSignal`/`refuse` once each under `lib/server/http/` | ✓ |
| 08 | Contract page + guard in `lint:check`, controls red, guard green here | ✓ |
| 09 | Fixture shape, ACC-01/ACC-04 calls, imports limited to public modules (`fixture.test.ts`) | ✓ |
| 10 | Wrapper opt-in (`e2e-run.sh:128-130, 1377, 1570-1573`), Playwright refusal without `--project` (`playwright.config.ts:1273`), scratch spec, red-then-green recorded | ✓ |
| 11 | Admin App, routing, localization, static-settings guides; components skill `SKILL.md:330`; CLAUDE.md text applied by the orchestrator (`aee7de343`) | ✓ |
| 12 | Gates and fixture build recorded; scoped runs read and confirmed here; the "apps/supabase unchanged" truth re-derived from `b0588d202`: only the reconcile `f4a815e3b` (migration renumbering, 7 pure renames + the tenancy migration at 96%) and the unit-test fix `96ef43754` touch it — no phase-271 migration, pgTAP or Edge Function | ✓ |

### Behavioral Spot-Checks (run by the verifier)

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Guard green on the tip | `yarn assert:downstream-contract` | 247 lines match, exit 0 | ✓ PASS |
| Guard red on planted changes | `npx vitest run tests/extensionContractGate.test.ts tests/repoGatesTurboDependencies.test.ts` (scripts/) | 2 files, 24/24 | ✓ PASS |
| Seams' unit behaviour | `npx vitest run` over 12 phase test files (apps/frontend) | 238/238 | ✓ PASS |
| Landing (WR-08, IN-04) | `npx vitest run src/lib/server/project/namedProjectHandle.test.ts` | 42/42 | ✓ PASS |
| Default suite unchanged | `npx playwright test --list --grep-invert @probe` | 1199 tests in 167 files | ✓ PASS |
| Fixture project collected under opt-in | `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 npx playwright test --list --project scratch-downstream-fixture` | 11 tests | ✓ PASS |

Not re-run here (recorded in 271-12-SUMMARY, judged by its artefacts): `yarn build`, full `yarn test:unit`, `yarn lint:check`, `yarn format:check`, the typechecks, the docs build, the fixture build. No E2E or database reset was run (shared stack).

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | No `TBD`/`FIXME`/`XXX` in the phase's code, fixture, spec, guard or contract page | — | — |
| `page.server.ts`, fixture | 2-3, 6-7 | `eslint-disable-next-line no-restricted-imports` with a `reason:` line | ℹ️ Info | Documented: the shared deep-relative rule mistakes the overlay's `admin/lib/` for `src/lib/` (271-09 choice) |

ℹ️ Info: CI holds the promise through the guard (`lint:check`) and the unit tests (`fixture.test.ts`, scanner, plugin, dispatcher); the fixture build and its E2E project are not in CI (a CI job building the fixture is deferred by 271-CONTEXT § Deferred, and the spec is opt-in until Phase 274).

### Human Verification Required

1. **Merge judgement calls of the 2026-12-20 move onto akita-ship-wip** — accept or send back the five items in 271-12-SUMMARY § Pending operator review.
2. **The phase's close and executor choices** — accept or send back the items listed in the frontmatter (271-12-SUMMARY § Pending operator review and § Executor choices).
3. **Look of the downstream nav entry, project selection and fixture page** — phone and desktop, light and dark.

### Gaps Summary

No gaps. The contract page exists and is held line by line to the code by a guard that runs in `lint:check` and is seen failing on planted changes; the seams are wired end to end (overlay scanner → Vite plugin → virtual modules → dispatcher, AdminNav and protected layout); the in-repo fixture adds files only under its overlay, calls ACC-01 and ACC-04 through the admin writer, and passed its own scoped E2E project 11/11 on the tested tree, with the three neighbouring projects green. The full E2E run and the fixture spec's move into the canonical suite are deferred to Phase 274 under the operator's E2E policy. Status is `human_needed` only for operator-reserved decisions and a visual check.

---

_Verified: 2026-12-20T19:20:00Z_
_Verifier: Claude (gsd-verifier)_
