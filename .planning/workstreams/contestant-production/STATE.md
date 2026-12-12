---
gsd_state_version: "1.0"
milestone: v2.18
milestone_name: Contestant App — Production Readiness for Nuorten vaalikone 2027
current_plan: 10
status: Awaiting next milestone
stopped_at: Phase 210 complete — all phases complete
last_updated: "2026-12-12T09:47:43.388Z"
last_activity: 2026-12-12
last_activity_desc: Milestone v2.18 completed and archived
state_head: 6d2785a6284b764d8db138f49da079602cb6db6b
progress:
  total_phases: 16
  completed_phases: 16
  total_plans: 124
  completed_plans: 124
  percent: 100
current_phase: 210
current_phase_name: Launch Runbook
---

# Project State

## Project Reference

See: .planning/PROJECT.md (shared across workstreams; not rewritten by this workstream's milestone close). v2.18 record: `MILESTONES.md` and `milestones/v2.18-*` in this workstream.

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** Planning next milestone (v2.19, the first production release of Akita); v2.18 shipped 2026-12-12

## Current Position

Phase: Milestone v2.18 complete
Plan: —
Status: Awaiting next milestone
Last activity: 2026-12-12 — Milestone v2.18 completed and archived

## Progress

**Phases Complete:** 16 of 16 (196–200 by 2026-11-30; 201–205 on 2026-12-02; 208 on 2026-12-03; 208.1 on 2026-12-04; 209 on 2026-12-05; 206 on 2026-12-08; 207 on 2026-12-10; 210 on 2026-12-11)
**Current Plan:** 10
**Last full run on record:** `tests/e2e-runs/210-full-5`, 1018/1018 at `c9e7db150` (Phase 210 closing run, 210-07; 6 workers, `caffeinate -dimsu`, the `.env.example` environment plus the local stack's URL and keys): 0 failed, 0 flaky, 0 skipped, 0 did not run, wrapper exit 0, no void marker, restore ok. Against `207-final-full-5` (1018): 138 projects, 0 count deltas. Four red attempts kept and diagnosed (`210-full` no key, `210-full-2` environment, `210-full-3` a Wi-Fi link flap, `210-full-4` the confirm page pressed before hydration, fixed in the fixture by `c9e7db150`). Record in `phases/210-launch-runbook/evidence/210-07-full-run.md`. It is the baseline for the next phase's deltas.

**Previous full run:** `tests/e2e-runs/207-final-full-5`, 1018/1018 at `142a5c410` (Phase 207 closing run, 207-15, after the review gap closure and its two load-exposed fixes `6a5fe9092` and `142a5c410`; `FRONTEND_PORT=5273 E2E_SLOW_HOST=1`, 3 workers, started at load 9.5 / 11.9): 0 failed, 0 flaky, 0 skipped, 0 did not run, wrapper exit 0, no void marker, restore ok, no `page reload` in the dev-server log. Against `207-final-full-4` (1018): 138 projects, 0 count deltas, equal title sets; deltas +0 (207-15 changed no file under `tests/`). Record in `phases/207-portrait-caching-and-election-scale-load/207-15-SUMMARY.md`.

**Previous full run:** `tests/e2e-runs/207-final-full-4`, 1018/1018 at `0886c8984` (Phase 207 closing run, redone in 207-13 after the two fixes of CI run 48402901655: `dompurify` 3.5.1 in `yarn.lock` and the generated Supabase types without the pgTAP helpers): 0 failed, 0 flaky, 0 skipped, 0 did not run, wrapper exit 0, no void marker, restore ok, dev server on port 5273. Against `207-final-full-3` (1018): 138 projects, 0 count deltas, equal title sets; deltas +0. Record in `phases/207-portrait-caching-and-election-scale-load/evidence/207-13-ci-evidence.md`.

**Previous full run:** `tests/e2e-runs/207-final-full-3`, 1018/1018 at `c07971dfe` (Phase 207 closing run, 207-12): 0 failed, 0 flaky, 0 skipped, 0 did not run, wrapper exit 0, no void marker, restore ok; every project equal to its `--list` count. Deltas +0 against `206-full` (1018): no file under `tests/` changed since `d8666e2dd`, and 207-09/10/11/14 report +0. Two earlier attempts kept: `207-final-full` (wrapper exit 4, no root `.env`, no spec ran) and `207-final-full-2` (red, `voter-pageview-only` without `ANALYTICS_PROVIDER=log` and its 528-test cascade; the run environment, not the tree). Record in `phases/207-portrait-caching-and-election-scale-load/evidence/207-12-full-run.md`.

**Previous full run:** `tests/e2e-runs/206-full`, 1018/1018 at `d8666e2dd` (Phase 206 closing run, 206-13): 0 failed, 0 flaky, 0 skipped, 0 did not run, wrapper exit 0, no void marker, restore ok. Per-project deltas against `207-full` (1017): `perm-candidate-editing` +1 (`656ffd9fa`, `answer-all.spec.ts` replaced by `questions-overview.spec.ts`), all else +0; titles renamed by `e5a3cfca2` (`perm-contestant-nominations`, 1) and 206-12 `3f80765d5` (`perm-organization-editing`, 2). Against `209-full-2` (973): +39 `contestant-entry-phone`, +4 `contestant-identity-provider`, +1 `voter-portrait-cache`, +1 `perm-candidate-editing`. Record in `phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-13-full-run.md`. It is the baseline for the next phase's deltas.

**Previous full run:** `tests/e2e-runs/207-full`, 1017/1017 at `be0fb64ab` (Phase 207 plans 01-08 and phase 206's agent plans): 0 flaky, 0 skipped, 0 did not run, wrapper exit 0, no void marker, restore ok. Per-project deltas against `209-full-2` (973): `contestant-entry-phone` +39, `contestant-identity-provider` +4, `voter-portrait-cache` +1; record in `phases/207-portrait-caching-and-election-scale-load/evidence/207-08-full-run.md`.

**Previous full run:** `tests/e2e-runs/208.1-full`, 926/926 at `a596177f5` (Phase 208.1 closing run; migrations 00001..00020, database reset before the run): 0 flaky, 0 skipped, 0 did not run, wrapper exit 0, no void marker, restore ok. Per-project deltas against `208-full-2` (911): `admin-contestants` +11 (208.1-08), `perm-candidate-editing` +4 (208.1-07), all else +0; record in `phases/208.1-admin-act-as-in-the-contestant-app/evidence/208.1-09-full-run.md`. It is the baseline for the next phase's deltas.

**Previous full run:** `tests/e2e-runs/208-full-2`, 911/911 at `af2201d04` (Phase 208 closing run, after the code-review fixes; migrations 00001..00019), same per-project counts as `208-full` (911/911 at `e048af022`, the run before the review fixes): 0 flaky, 0 skipped, 0 did not run, wrapper exit 0, no void marker, migrations 00001..00015 applied (database reset before the run). Per-project deltas against `merge-kit3-full` (872, `5808a4e68`): `admin-contestants` +35 (208-02 +2, 208-09 +12, 208-10 +21), `perm-candidate-editing` +4 (208-07). It is the baseline for the next phase's deltas.

**Previous full run:** `tests/e2e-runs/waveB-final-full`, 872/872 at `5eeccd496` (wave B merged, plus its fixes), 0 flaky, 0 skipped, 0 did not run, wrapper exit 0, no void marker, migrations 00001..00010 applied. Per-project deltas against `196-full` (773): 201 +58, 202 +3, 203 +3, 204 +5, 205 +30. It is the baseline for wave C. A later code commit (`3bf152326`, 204 frame filter) is covered by the targeted run `waveB-204-frames-green` (5/5).

## Accumulated Context

### Roadmap Evolution

- Phase 208.1 inserted after Phase 208: Admin Act-As in the Contestant App (split from 208, D-30..D-36; ADMIN-07)

### Decisions

- [Phase 208.1] 208.1-08: `admin-contestants` restores the reserved rows' answers and nominations (symbol, parent, confirmation) from a snapshot read once per worker; audit rows on reserved rows stay, so act-as history assertions filter by the test's own admin
- [Phase 208.1] 208.1-08: "no contestant session" is asserted as an unchanged `last_sign_in_at` (auth admin API); `auth.sessions` is not reachable from the suite
- [Phase 208.1] 208.1-08: the act-as preview is open only with every question answered, as for the contestant; latest targeted run `208.1-08-admin-contestants-2`, `admin-contestants` 46 (suite 926 with plan 07's +4)
- [Phase 208.1] 208.1-09: docs describe the off-entity landing as built (always the Admin App's contestant list; nothing stored); an RPC chosen at runtime is written as two literal `rpc()` calls with inline `p_project_id`, so the project-scoped query guard covers it (fix `a596177f5`); full run `208.1-full` 926/926 closes the phase
- [Phase 208.1] 208.1-07: in act-as the required names are left out of the profile task (`#requiredNameMissing` passes the act-as flag to `isNameEditable`), since names are read-only there and edited in the Admin App
- [Phase 208.1] 208.1-07: a red step of the act-as frontend keeps the protected load (`(protected)/+layout.server.ts`, `lib/auth/actAs.ts`, `app.d.ts`) at HEAD, because reverting it reverts the admin-only landing on the contestant list that `admin-account-flows` asserts in the anchor closure
- [Phase 208.1] 208.1-07: the act-as lock tests start from and leave the perm candidate with no image (the seeded portrait's object is deleted by the storage cleanup trigger once replaced); latest covering run `208.1-07-perm-closed-project-2`, 915/915, `perm-candidate-editing` 36
- 208-11: a renamed entity's name reaches the Contestant App's greeting and menu through `selectedEntity`, which overlays the names of `page.data.contestantUserData.entity` (the entity-level read FIX-05 refreshes) onto the user-level list entry; the protected layout does not depend on CONTESTANT_ENTITY_DEPENDENCY (it runs the gates, the grant read and the locale write)
- 208-10: contestant page actions answer saved/done/link/revealed, changed 409 with current, refused 422 with reason, 403/400/500; every entity write (fields, confirm, portrait) carries expectedVersion; localized names merged per locale (empty removes, unsubmitted kept); copied link held only in the dialog's state; no nominations on the page; 208.1 control space reserved beside the title; TOU-F01 left open.
- 208-08: list URL keys tab/q/state/confirmed/election/constituency/page (defaults dropped, page size never in the URL); column map Record<EntityType, …> with alliance/faction empty; contestant-admin answers validated envelope-then-result; writer outcomes are type unions (ok/refused/failure; saved/changed/forbidden/failure); plans 09/10 must delete their route's KNOWN_UNBUILT_PROTECTED_ROUTES row when the page lands.
- 208-07: a `changed` refusal is never retried automatically (not even for stages made while it ran); the contestant stores the kept draft with Save again / the next stage / the page's Save. Pages announce it with role="alert", the autosave line with its polite status region (button outside the region). `perm-organization-editing` now expects `changed` then `name-refused`.
- 208-07: red runs of a spec in the serial perm chain must also revert sibling-spec changes that the reverted code turns red, since `--grep` does not filter the chain's dependency projects.
- 208-06: `contestant-admin` has no config.toml entry (gateway verifies the user JWT); gate order method → body → token → getUser → callerMayOnProject(project.edit_entities) → isDeploymentProject → service-role client; actor = verified user id; copy-link returns the link once and stores/logs it nowhere; an admin address change revokes no session.
- 208-06: an admin write to an entity row (e.g. confirming it) makes the editor's next save `changed` (shown `failed` until 208-07); the second save then behaves as before (e.g. `name-refused`). `perm-organization-editing` asserts the two steps; 208-07 updates them to the `changed` state.

- Phase numbering starts at 196 (181–190 are v2.17's, 191–195 the `nuorten-2027` workstream's).
- OPS-01 is executed in the `deployment` workstream (Phase 189.1.2); Phase 196 only verifies and records it. OPS-02's ticking of v2.16 Phases 178 and 179 belongs to the root record; Phase 196 verifies it.
- PERF-05 is Phase 197 because every later phase's closing full E2E run depends on it.
- Operator ruling (2026-11-28): maximise parallelism (explicit true dependencies, five waves A–E) and batch operator interventions (wave C: Phase 206 review/walk/browser sitting and Phase 207 Terraform/AWS staging sessions; wave E: Phase 210 rehearsal, production checks, approval). Terraform/AWS steps are operator-attended sessions on the operator's machine.
- Every phase except 196 and 197 closes only after PERF-05 (197) is green; their work runs in parallel with it. Satisfied 2026-11-29: Phase 197 closed on evidence.
- PERF-04 sits with LOAD-05/06 in Phase 207 (one staging session, PERF-04 before the load run); LOAD follows PERF-02/03 (198) and the UX work (205), and precedes the runbook (210). ADMIN-04 is Phase 208 (wave C), ADMIN-05/06 Phase 209 (wave D). OPS-04 is last (210).
- A11Y-10 sits in automated Phase 200; A11Y-13 joins the manual sitting of Phase 206 with I18N-10, I18N-11 and A11Y-08.

- Wave A planned 2026-11-28 on branch `feat/v2.18-contestant-production` (operator: a feat branch, since execution follows). No CONTEXT.md for 196–200 (operator chose to plan without discuss-phase) and no UI-SPEC for 199/200; each plan records its discretionary choices.
- Cross-phase execution conventions, written into every E2E-running plan: (1) every `tests/scripts/e2e-run.sh`, `openvaa-stack-up`, `yarn db:reset` and every red-step revert/stash-run-restore of a served file runs under the E2E lock (see the lock convention below); (2) tree-state rule: a green run is evidence only if it starts with no uncommitted source edits and no plan in any phase holding an open red window, otherwise it is re-made, not diagnosed; (3) test-count deltas include the named deltas of sibling plans already in HEAD; (4) planning-id diff grep with the anchored plan-number form.
- **E2E lock convention (supersedes the 2026-11-28 form):** `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '...'`, the re-point form. The old `~/.openvaa-e2e.lock` is held forever by dockerd (it inherited the lock); never use it. `-o` matters because `openvaa-stack-up` can start dockerd inside the locked shell.
- Operator ruling 2026-11-28: A11Y-10 / Phase 200 SC2 amended to name the logout modal's unsaved-changes state (profile, question, nomination-details editors) plus empty states; PreventNavigation's native `window.confirm` is a stated limit.
- FIX-05 is planned in its strict reading: every in-entity navigation (question→question included) refreshes the entity.
- Execution ordering beyond the roadmap: 200-03 waits (pre-flight gate) for 199-02/199-03; 200-04 for 199-01/199-03. Phase 197's evidence batches (plans 04, 06, 07) need sibling sessions paused and an idle box.

**Phase 197 (closed 2026-11-29)**

- **Operator decision 2026-11-29, "Close 197 on evidence":** the slow first load is not reproducible at 3 workers; criterion 1 is closed as not reproducible, with class 4 (cold transforms during concurrent first loads) the leading candidate; no fix was made and criterion 2 (negative control) is waived. Plans 197-05 and 197-06 were skipped. PERF-05 is ticked, annotated "closed on evidence (operator decision 2026-11-29)". Record: `197-DIAGNOSIS.md` § Operator decision.
- Closing runs `197-07-full-1..3` at `8d843c8e7`: 750/750 each, cold reopens 0, depsChanged 0. Todo `2026-11-01-e2e-intermittent-slow-first-route-load.md` closed.
- 197-04: `197-baseline` (3 workers, `--vite-debug`) 750/750 is the phase timing reference. No stressor reproduced the signature at `6acf1eed8` (burst K=3/K=5 ×2 each, a 6-worker full run, all green). Closest miss: 6-worker cold first `/contestant` 9075 ms (30 s redirect wait) and first login form 7168 ms (10 s budget); optimizer, reloads, route toggles and outside load ruled out.
- `e2e-run.sh` writes `host-state.log` (5 s, PSI, verdict-neutral) on every run and has `--vite-debug`, `--grep` and `--workers`.
- `tests/scripts/e2e-timing.mjs` writes `timing.json` (ratio by phase, Vite first requests, crawl end, reload counts, heartbeat by phase, failed-window host state, cold-reopen count), verdict-neutral. `signInFromCold` annotates every opening whose 10 s wait runs out as `cold-reopen`; zero cold-reopen across closing full runs is a phase metric.
- The `coldStartBurst` probe (`--project _probes --grep @cold-burst`, `COLD_BURST_CONTEXTS=K` 1..5) is the PERF-05 control: red = any first-round leg over its suite budget or errored.

**Phase 198 (closed 2026-11-29)**

- Migration 00006 is `00006_account_lookup_indexes.sql`; sibling phases take 00007 or later, in wave order.
- `auth.users` carries one project trigger, `sync_identity_match_value`, which keeps `private.identity_match_values`. The project never adds an index to an auth table.
- The server writer verifies through `locals.safeGetSession` via the optional `SupabaseAdapterConfig.verifySession`; other arms keep their own `getUser()`-then-`getSession()`.
- A `--project perm-closed-project` run covers the whole gate suite except `_probes` (129 of 130 projects); use it as the single covering targeted run when a phase's projects span both the identity-provider and the admin-access chains.
- Verification was `human_needed` only because no full run had 00006 applied; resolved by `v218-merged-full-2` after `yarn db:reset` (see 198-VERIFICATION.md § Resolution).
- **Lesson:** the closing run of a phase that adds a migration must reset the database, or check the applied migrations (`supabase_migrations.schema_migrations`), before running. 198-full and v218-merged-full were green against a database at 00005.
- Environment notes: a fresh worktree needs `npx svelte-kit sync` in `apps/frontend` before vitest; run `yarn lint:check` with `TURBO_ENV_MODE=loose` so deno sees `DENO_CERT`.

**Phase 199 (closed 2026-11-29)**

- FIX-05: the entity load registers `app:contestant-entity`; the entity layout invalidates it (`invalidate(CONTESTANT_ENTITY_DEPENDENCY)`) from `afterNavigate` on every in-app navigation inside one entity, question to question included, applying only changed data and keeping the last good data on failure. It does not refresh on enter, on a navigation that changes or leaves the entity, or on Back/Forward.
- **Operator "Keep as built" for 199-01:** no server read on Back/Forward (`popstate`). Refreshing there broke contestant-entity-selection's pin "Back to the home reads nothing from the server"; `b2a8eaf0e` returns on `popstate`. A Back/Forward shows the browser's copy until the next in-app navigation.
- Phase 201 can use `invalidate(CONTESTANT_ENTITY_DEPENDENCY)` from `$lib/contestant/utils/entityDependency` instead of `invalidateAll()`. The `contestantQuestionsOverviewPage.expectPageVisible` / `goToPage` wait is `TIMEOUTS.slowPage`.
- FIX-06: the select-multiple effect is guarded with a local `ids` array and a type-guard filter; no `$bindable([])` default, no write to `value`.
- FIX-07: `MultipleTextPart` rows use a container query (`@container`, `basis-full @min-[22rem]:basis-0`, buttons `ms-auto`); the hidden language label is `sr-only` (kept for `aria-labelledby`).
- FIX-08: the shared Layout closes the open drawer on Escape from a `<svelte:window onkeydown>` listener, skipping a `defaultPrevented` key and any open modal via `openDialogs.hasOpenDialog()`; focus returns to the menu button through `closeDrawer()`. One Escape may dismiss a Term popup and the drawer together.
- FIX-09: fixed minimally — `formatLinkListItem` formats one item, the `@html` path keeps `checkUrl` per item and `sanitizeHtml` on the joined HTML; DOMPurify still strips `target=_blank`.
- FIX-10: `t()` passes `withEmptyDefaults(params)` (a Proxy answering `''` for absent string keys) to compiled Paraglide messages; `getOverride` fills omitted ICU arguments with `''` and returns `undefined` (fallback to the compiled message) on a missing date/time argument or a parse/format error; a catalogue guard in `compiledMessages.test.ts` holds every compiled message to this.
- Closing run `199-full` 758/758 at `ffe330b0e`; 0 `reading 'map'` lines in the dev-server log. Phase 199's six todos (`resolves_phase: 199`) moved to `.planning/todos/completed/`.

**Phase 200 (closed 2026-11-29)**

- Tabs: APG automatic activation, one shared `${id}-panel` per instance, consumers mark their panel with `tabPanelAttributes`. A tab-driven `goto()` passes `keepFocus: true`; `focusNavigationTarget` leaves focus on a tab inside a tablist.
- Expander: a native disclosure button, `aria-controls` only while open, content absent while collapsed; fixtures select a disclosure by `button[aria-expanded]`.
- Form-control edge: `--control-edge-color: var(--color-secondary)` under `:root`, drawn by the un-sublayered `.vaa-control-edge` utility on input rows, textareas, multiple-text items and Select (disabled controls keep it). Non-text contrast is measured with `measureControlBoundaryContrast` (the visible boundary, not the inner input's border).
- A11Y-10 as amended: the logout modal's unsaved state is scanned over profile, question and nomination details; the native `window.confirm` of PreventNavigation is a stated limit. Unsaved-logout scans hold the page clock still and route the sign-out to a failure before every press, so a red reach never signs out a stored session.
- `--project voter-prefs-tracking` covers the whole anchor and the perm chain. Closing run `200-full` 773/773 at `3954fabd3`.
- **Lesson from 200-02:** a plan that changes a shared component's DOM must run the whole frontend unit suite, not only the component's own tests.
- New pending todo: `2026-11-28-dark-theme-custom-variables-never-apply.md`.

**Code review 197–200 (2026-11-29)** — `200-*/197-200-REVIEW.md`, `197-200-REVIEW-FIX.md`: WR-02, WR-03, WR-04, WR-05 and WR-07 fixed; WR-01 and WR-06 checked against the code and found wrong (not changed); IN-01..IN-08 filed as todos `.planning/todos/pending/2026-11-29-*.md` (`893c297a3`).

**Wave B (closed 2026-12-02)** — operator decisions `.planning/v2.18-OPERATOR-DECISIONS-2026-12-01.md`

- Executed in parallel, one worktree and branch per phase (`gsd/v2.18-phase-20N-exec`), E2E deferred to the merged tree; merged in wave order on `gsd/v2.18-wave-b-merge`. Migrations renumbered at merge: 00008 (201 nomination write integrity), 00009 (202 project default locale), 00010 (203 candidate mail locale and brand); pgTAP 61/62/63.
- Fixes found only by the merged browser runs: 202's spec expected `/<locale>/` (SvelteKit serves `/<locale>`); 201's new specs (four test-side fixes); `ConstituencySelector` emptied a chosen-first constituency implying no election (app fix, 201); 205's "answer all" page bound `valid` to `undefined` (app fix). Operator ruling: the voter constituency page disables Continue when the choice implies no election.
- Red-first browser runs made only for 202, 203, 204 (and 202-05's Finnish overlay run); 201/205 perm-chain reds not shown (operator ruling § 5). 202-05's served column walk carried to Phase 207.
- Verification: all five passed. 204 warning A (page-path stack frames could carry an entity id) fixed in `3bf152326`; 205's autosave follow-up-save entity warning filed for Phase 207 (`2026-12-02-205-autosave-retry-after-leaving-the-entity.md`).
- Parent-party ruling: a nomination's parent may be an unconfirmed party ("Other"); no refusal built. PostHog `$exception` leg kept; arrival checked in Phase 210.
- Downstream (deploy-nuortenvaalikone, workstream nuorten-2027) was sent two hand-offs: `BOOTSTRAP_DEFAULT_LOCALE=fi` / `projects.default_locale='fi'`, and `translationOverrides['dynamic.appName']` for the mails.
- [Phase 208]: 208-01: every Phase 208 operation is authorized by project.edit_entities
- [Phase 208]: 208-01: admin_audit_log holds column names only; actor_id ON DELETE SET NULL, entity_id without FK; answers.write and nominations.write reserved for 208.1
- [Phase 208]: 208-01: mask spec default {keepStart:7, keepEnd:1, mask:'***'}; private.mask_identity_value never throws
- [Phase 208]: 208-01: audit read policy in 302-rls.sql, audit helpers in 507 (the blanket private EXECUTE grant in 301 must not reach them); private.audit_record is executable by authenticated and checks project.edit_entities itself
- [Phase 208]: 208-01: admin_create_invitation is its own RPC beside admin_replace_invitation; OV007 is admin_update_entity's row-version refusal
- [Phase 208]: 208-03: callerAuthority, signInLink and mailTemplates live in functions/_shared; LINK_APPS/LinkApp moved with signInLink.ts and account-access/contract.ts re-exports them
- [Phase 208]: 208-03: mask spec from optional env IDENTITY_MATCH_MASK (plain Deno.env.get) over the default, set by Terraform identity_provider.identity_match_mask; no per-provider default in claimConfig.ts
- [Phase 208]: 208-02: admin-contestants is a leaf on data-setup-base (empty session, serial, own testMatch) in PERM_CHAIN_ANCHOR; its hooks restore the reserved rows (names, image, confirmed, nominations' confirmed), invitations and editor grants and assert no leftovers; no teardown project
- [Phase 208]: 208-02: reserved base rows ca-admin-contestants-{a,b,c,fix,idp} and or-admin-contestants, nominations stated confirmed: false (the dev-seed writer defaults an unstated confirmed to true), symbols 801-806
- [Phase 208]: 208-02: the identity-provider persona is made as identity-callback makes one (placeholder 010190-123X@bank-auth.placeholder, no password, app_metadata signicat-ftn / sub / 010190-123X); the prefix e2e-admin-contestants- joins INVITATION_ADDRESS_PREFIXES
- [Phase 208]: 208-03: contestant-admin wire is snake_case, every operation carries project_id and entity_type, a malformed optional field refuses the body; PAGE_SIZE 50 is never read from a request
- [Phase 208]: 208-04: account state = identity-provider / signed-in by the first editor account (grant created_at, user id), invited on any unclaimed invitation (expired included), else none; organizations show every account and account_count
- [Phase 208]: 208-04: free-text search covers the text columns (names, real addresses, masked identifiers, external_id, election symbols); account state and confirmed are narrowed by filters; never party, alliance or constituency names, placeholder addresses or unmasked identifiers
- [Phase 208]: 208-04: privileged = any grant other than entity editor on a candidate/organization of the project, only in private.admin_account_privileged; an invitation link is refused privileged when its address belongs to a privileged account, before a throttle slot is taken; invitation creation/re-issue are not refused for such an address
- [Phase 208]: 208-04: history shows the acting admin's address to fellow project admins (null when gone); the page total is a separate count so a page past the end keeps it
- [Phase 208]: 208-05 OPERATOR FLAG: the row-version guard is accepted as locked — any write to the row (disjoint fields included, e.g. an admin confirming) refuses the contestant's next save once; the draft is kept, the entity reloaded, the save resolves `changed`, one action re-saves; versions chain through #enqueue so a contestant's own writes are never refused
- [Phase 208]: 208-05: refusal order on upsert_answers / update_entity_properties: NULL version 22023, lock OV002, guarded UPDATE, then private.entity_write_refused: unreadable -> not found (P0001), newer -> OV007, same version -> 42501 (a readable row the caller does not edit is now 42501, not P0001)
- [Phase 208]: 208-05: update_entity_properties whitelist = candidate first_name/last_name/image, organization name/short_name/image/color; property writes under the lock resolve a new `locked` arm (state: failure); versions travel as the exact PostgREST string
- [Phase 208.1]: 208.1-01: audit actions answers.write, nominations.write and a new profile.write for update_entity_properties
- [Phase 208.1]: 208.1-01: an unchanged contestant-writer save records no audit row; one changing save = one row
- [Phase 208.1]: 208.1-01: D-47 needs no SQL; enforce_nomination_confirmation keys on nomination.confirm (pinned in pgTAP 70)
- [Phase 208.1]: 208.1-01: admin reads mirror editor reads; projections live in private definer helpers both gates call; admin_get_entity_user_data adds confirmed
- [Phase 208.1]: 208.1-02: ActAsState = { entityType, entityId, contestantLock }; ContestantLock = 'closed' | 'locked' | 'nominationsLocked' | null, the closed app winning
- [Phase 208.1]: 208.1-02: confirmed is optional on LocalizedEntityData, set only by the asAdmin read; open-link label 'Open in Contestant App' (adminApp.contestants.page.openInContestantApp)
- [Phase 208.1]: 208.1-03: Act-as refused while access.adminApp is false: 303 to AdminAppContestant
- [Phase 208.1]: 208.1-03: Preferred-locale write skipped in act-as; refusals redirect into the Admin App, never 404
- [Phase 208.1]: 208.1-03: A failed project-grants read is logged and treated as neither act-as nor admin-only
- [Phase 208.1]: 208.1-03: ActAsState.entityType narrowed to ServedEntityType
- [Phase 208.1]: 208.1-04: EntityUserDataStateOptions carries an optional asAdmin getter; writer calls add asAdmin only when true
- [Phase 208.1]: 208.1-04: The contestant context's answersLocked/nominationsLocked are effective locks, false in act-as; the contestant's lock is actAs.contestantLock
- [Phase 208.1]: 208.1-05: the act-as banner is a section labelled by a visible h2 in the entity layout, above the page and the read-failure view; it reads actAs.contestantLock and writes no top-bar setting
- [Phase 208.1]: 208.1-05: nameState/isNameEditable take an optional actAs answering 'locked-act-as'; the context's requiredNameMissing still calls them without it (plan 04's file, left for a later decision)
- [Phase 208.1]: 208.1-06: the Contestant App root layout is the single writer of the top bar's logout, set from a boolean $derived of page.data.actAs; the closed-app maintenance page gives way in act-as
- [Phase 208.1]: 208.1-06: Open in Contestant App is a plain link rendered only when the contestant was read; requiredNameMissing in act-as stays an open item for a later plan (fixing it would change plan 04's guarded file)
- [Phase 209]: 209-01: contestant_requests holds name requests and decided name/parent notices; SELECT-only policies (project.edit_entities holders; the entity's own editors via caller_entity_ids); writes only through definer RPCs and the cleanup_contestant_* triggers
- [Phase 209]: 209-01: a name request refuses 42501 (not the entity's editor), OV002 (locked), OV009 (unconfirmed entity), 22023 (shape); nominationsLocked admits it
- [Phase 209]: 209-01: placeholder = private.nomination_is_placeholder (unconfirmed org/alliance nomination, created_by set and not admin_account_privileged), revoked from every API role; INVOKER callers need a gated helper
- [Phase 209]: 209-01: a writer that decides a request writes the nomination or entity first and the notice after, or the cleanup trigger dismisses it
- [Phase 209]: 209-01: caller_entity_ids is a lint-schema 9001 mechanism helper; a private function defined before 301 gets its blanket grant, so revoke it in a later file and mirror the ACL in the migration
- [Phase 209]: 209-01: covering run 209-01-perm-closed-project-2 926/926 (all deltas 0); the first covering run lost one admin-account-flows Sign in click (no request sent), root cause open in deferred-items.md
- [Phase 209]: 209-04: contestant-admin notify answers { mailed, failed }; a claim of any other shape sends nothing and answers internal; nothing is retried
- [Phase 209]: 209-04: request-outcome notice: reason only on rejected/removed with non-blank text; party name in the recipient locale, then the project default, then any; subject holds only the app name
- [Phase 209]: 209-04: the notify wire body is { operation, project_id, batch_id } with no entity_type
- [Phase 209] 209-05: AdminTable renders every cell element; a column's snippet renders content only and is called with (row, column id); NominationCell now renders cell content, its class and test id on the column
- [Phase 209] 209-05: AdminTable selection is caller-held (selected ReadonlySet in, onChange(new Set) out); the header select-all toggles only the page's ids; latest targeted run 209-05-admin-contestants, admin-contestants 46 (delta 0)
- [Phase 209]: 209-06: EntityProfileFields renders the profile identity, image and colour fields from props (no contestant context); image only when passed, colour only when passed and offered; testIdPrefix is prepended to the descriptor test ids
- [Phase 209]: 209-06: the profile keeps its sections as identityFrame/editableFrame snippets around the component (DOM unchanged); props omit the div color attribute; latest targeted run 209-06-perm-candidate-editing, 732/732, perm-candidate-editing 36 (delta 0)
- [Phase 209]: 209-02: admin_nomination_actions is SECURITY INVOKER with one sub-transaction per action; outcomes done/changed/parent-required/forbidden/duplicate/ambiguous/not-found/failed (index 0-based); OV008 parent-required and OV010 ambiguous are new codes; a created party is confirmed; merge/delete only on placeholders via private.nomination_placeholder_checked; batch_id null when no notice landed
- [Phase 209]: 209-03: admin_pending_tasks (authenticated DEFINER, project.edit_entities gate, NULL otherwise) pages the five kinds oldest first, limit clamped 1..50, may_resolve = nomination.confirm; groups per (election, requested_name_key), alliance group ids suffixed :alliance; admin_request_notice_claim (service role) claims decided unmailed notices of the batch with decided_by = p_actor, dedups the whole notice per contestant; latest targeted run 209-03-admin-contestants, admin-contestants 46 (delta 0)
- [Phase 209]: 209-07: getNotices throws on a failed or malformed read and answers undefined only for a refused read (parse-posture guard; data writer read convention)
- [Phase 209]: 209-07: nominationActions answers failure unless its results are exactly one per action with index 0..n-1
- [Phase 209]: 209-08: the Pending tasks page reads the queue from the URL (kind, election, q, page) on the server, 50 a page, oldest first; no nav badge
- [Phase 209]: 209-08: an admin without project.edit_entities sees the load-failure alert; every ADMIN_GRANTS role holds it today
- [Phase 209]: 209-09: one ?/apply form action takes a JSON actions list (NominationActionsSchema) and answers { type: 'done', results, noticeFailed }; plan 10's single-row dialogs post to it
- [Phase 209]: 209-09: the pending-tasks load reads the parent lists only when mayResolve; parents is null otherwise or on a failed read
- [Phase 209]: 209-09: the queue selection is a SvelteSet cleared on a query change and after done; the bulk bar, checkboxes and apply form render only under mayResolve
- [Phase 209]: 209-10: the resolve dialog is hosted by the page (RowActions.onResolve) so the logo-failure message outlives the queue reload
- [Phase 209]: 209-10: a created party's logo is posted with fetch + deserialize to ?/uploadPartyImage (requireAdminAction first, type fixed to organization), after the create, to its id and version
- [Phase 209]: 209-11: per-row nomination Confirm / Remove confirmation ask inline beside the row; Confirm all asks in a modal
- [Phase 209]: 209-11: Edit nominations sits in the contestant page heading beside Open in Contestant App
- [Phase 209]: 209-11: a refused nomination write answers 422 nominationRefused; a mixed Confirm all answers partial; all-changed is 409
- [Phase 209]: 209-12: a name request is offered only in locked-confirmed while contestant editing is not locked; act-as shows the request and notices read-only
- [Phase 209]: 209-13: a removed parent notice names no party; its details hold only the deleted entity's id
- [Phase 209]: 209-13: linked/created name the nomination's current parent when it is the notice's party, else an accepted sentence names the requested name
- [Phase 209]: 209-14: the merge test's placeholder is a contestant-made party (editor d) merged into the reserved E2E Review Party
- [Phase 209]: 209-14: editor a stores Finnish, the others English; the fixture resets stored locales before each test
- [Phase 209]: 209-14: creating a party from the resolve dialog returns focus to the result report heading (onCreated)
- [Phase 209]: 209-15: the first panel test links A through admin_nomination_actions; the queue UI link is proven by the third conflict test
- [Phase 209]: 209-15: every panel write in the E2E waits for the panel to be drawn afresh (writeInPanel), because the page re-keys it on each version change after announcing the result
- [Phase 209]: 209-15: a pending name request beside a decided notice is made by un-dismissing the rejected request with the service role
- [Phase 209]: 209-16: fillNameRequest keeps its unbounded click; the Pending tasks search placeholder's constituency promise is deferred (deferred-items.md)
- [Phase 206]: 206-01: the shared clip step (pageGeometry.expectNothingClipped) judges text lines against the viewport and the nearest overflow-x clipping ancestor, horizontally only; viewport = min(innerWidth, documentElement.clientWidth)
- [Phase 206]: 206-01: a fit test that measures through a page fixture's own fit step (contestantNominationsPage.expectFitsViewport) needs its own pageGeometry.expectNothingClipped call; targeted run 206-01-perm-contestant-nominations 741/741, perm-contestant-nominations 164 (delta 0)
- [Phase 206]: 206-02: the non-en lang poll lives in one helper, expectDocumentLocale (tests/tests/utils/documentLocale.ts), apart from localePath.ts; it returns at once for en
- [Phase 206]: 206-02: path and copy assertions of the contestant page objects take the locale as an explicit trailing parameter (default 'en'), not as fixture state
- [Phase 206]: 206-02: contestantSetPasswordGate.expectPasswordErrorShown(locale) added (expectFieldError asserts no text); contestantQuestionPage threads expectSaveReason only, it has no open step
- [Phase 206]: 206-03: an input row's in-row label carries wrap-anywhere, so a word wider than the whole label breaks instead of running over the control (OD-206-03-1)
- [Phase 206]: 206-03: the clip step measures only elements with visible text; an element whose only text is sr-only is skipped
- [Phase 206]: 206-04: the fi/sv 320 px identity-provider tests sit in a describe of their own inside each en twin's parent describe, so the matrix hooks are the twins'
- [Phase 206]: 206-04: startIdentityProviderFlow polls the document lang after the provider's round trip (expectDocumentLocale, no-op for en); a red plant in a deep closure is gated on the project name
- [Phase 206]: 206-05: the review sheet is CSV (UTF-8 BOM, CRLF, RFC 4180) with a JSON twin; ids catalogue:<locale>/<file>#<key>[#i/<match>] or mail:<CONST>.<locale>.<part>
- [Phase 206]: 206-05: sheet sections 1 Contestant App (flow order), 2 Mails, 3 Admin App drafts, 4 sv voter strings, 5 also used elsewhere; a row lands in the first section it qualifies for; fi 1030 / sv 1033 rows at fa6f705cc
- [Phase 206]: 206-05: the Contestant App closure starts at routes/contestant/**, lib/contestant/**, the root layout/error files and routes/auth/confirm/**; comments, lib/types/generated and tests are not uses
- [Phase 206]: 206-05: apply refuses unknown id, stale or edited current, placeholder/tag change, unconfirmed same-as-en, non-unique mail literal, key-set change; one refusal cancels the write; exit 0/1/2
- [Phase 206]: 206-07: witnessOf refuses a symbol-only shape with a single symbol character; the sitting guard matches Chrome/Firefox/Safari by the start of source and needs every named manager on both surfaces
- [Phase 206]: 206-08: the walk registers four suite-reserved e2e/base candidates and --teardown restores them to the dataset's state (OD-206-08-1)
- [Phase 206]: 206-08: the walk seeds with yarn db:seed --template e2e/base --project-id <suite project>; a data-setup-base run deletes its dataset through its paired teardown
- [Phase 206]: 206-10: phase 206 open: gap round required. Walk passed (operator report, 2026-12-08), password part skipped (OD-206-10-1), no native-review text changes (OD-206-10-2); findings F-01 (Button href role), F-02 (C.16–C.19), F-03 (C.20)
- [Phase 206]: 206-11: no corrections, no run
- [Phase 206]: 206-12: F-01 fixed: a `Button` with `href` is an `<a>` with no role (link), a disabled/loading one `role="link"` with `aria-disabled`, a `<button>` `role="button"`; no `href` Button acts, so no call site passes `role="button"`; 7 E2E locators and 8 unit assertions moved to link; covering run `206-12-perm-closed-project` 1018/1018 (`207-full` 1017 + `perm-candidate-editing` +1)
- [Phase 206]: 206-12: 'Jobs Monitoring' cannot be planted red in admin-access, perm-closed-project or the perm-candidate-editing setup (their closures hold the admin anchor projects that sign in through it); proven through `expectAdminHome` in admin-account-flows and invitation-landing
- [Phase 206]: 206-13: F-02 (C.16–C.19) carried by name to 207-09 with a local coverage map by test title (`evidence/206-13-carry.md`), F-03 (C.20) is 207-09 step 10; a non-pass outcome there is a pending todo naming A11Y-08 and does not reopen 206. Full run `206-full` 1018/1018 at `d8666e2dd` closes the phase; 207-09 deploys that HEAD. I18N-11 and A11Y-08 complete; I18N-10 and A11Y-13 waived (OD-206-10-2, OD-206-10-1), left unticked
- [Phase 206]: 206-08: the default edge runtime serves account-access only with apps/supabase/supabase/functions/.env; the walk's recipe makes it with the suite project id and removes it afterwards
- [Phase 206]: 206-06: review screenshots are opt-in (PLAYWRIGHT_REVIEW_SHOTS): full-page PNGs at 390 px for the entry flow and 320 px for the nomination editor, artefacts not baselines
- [Phase 206]: 206-06: the 24 sheet rows no screen shows stay in the sheets, listed in the README as probably unused (OD-206-06-1)
- [Phase 206]: 206-09: the visual container's host prerequisites are the stack up (data-setup-base seeds the suite project in the run, no reset or seed) and the host server started with PUBLIC_PROJECT_ID set to the suite project
- [Phase 207]: 207-01: thumbnail format is one 100x100 cover rendition from Storage's render endpoint; uploads carry STORED_IMAGE_CACHE_CONTROL '31536000, immutable'; no backfill; Avatar falls back thumbnail -> original -> initials
- [Phase 207]: 207-06: the shared load-check pieces (K6_IMAGE, STAGING_URL, STAGING_SUPABASE_REF, the target rule, KEY_CHECK_JS) live in infra/scripts/load-check/common.sh, sourced by every load-check wrapper
- [Phase 207]: 207-06: the only Supabase origin of a load journey is https://cofbsatfrdysyphajsky.supabase.co for the staging base (pin tested against the staging tfvars) and http://host.docker.internal:54321 for a local base
- [Phase 207]: 207-06: staging-journey.json asks the 50 portraits as render URLs (width=100&height=100&resize=cover); session 1 re-records it as the authoritative check; k6 measures the JPEG upper bound
- [Phase 207]: 207-06: --no-relay drops the relay post and threshold; figure.mjs's met rule is unchanged, so a no-relay run is read for bytes_received_per_journey and storage_bytes_per_journey alone
- [Phase 207]: 207-03: the autosave keeps one saver per question from answerSaver(), bound to the entity and draft loaded at stage()/saveAgain(); saveAnswers = answerSaver()(ids) for every other caller
- [Phase 207]: 207-03: a write queued for an entity left or replaced since carries the later of the version it was asked with and the version the store's last stored write of that entity answered (#answeredVersions by draft key, cleared on reset)
- [Phase 207]: 207-04: load template = 20 Likert-5 opinion questions, one info category (longText biography + short motto, not required), 1 election/group/constituency, 8 orgs, 5000 candidates and nominations, prefix load_, portraits: false
- [Phase 207]: 207-04: load-served = load with app_settings { count: 0 }; seeding the served project writes no settings
- [Phase 207]: 207-04: Template.portraits (false skips the writer's portrait pass); absent keeps uploads, so the E2E setup is unchanged
- [Phase 207]: 207-05: seed:teardown takes --project-id; it clears that project only and never reopens a project; a non-local URL without --project-id is refused
- [Phase 207]: 207-05: load-accounts reaches only a local stack or staging: a hosted run needs --allow-remote and --confirm-ref equal to the URL subdomain and the project_ref read from infra/envs/staging/supabase/terraform.tfvars; DEV_SEED_ALLOW_REMOTE is not honoured
- [Phase 207]: 207-05: account teardown pages every Auth user (perPage 1000) before deleting; verify-clean reads 0 users under the prefix, 0 load_ candidates and no project row
- [Phase 207]: 207-05: load addresses <prefix><NNNN>@<domain> (load-207-, example.org), concurrency 4 max 8, create --offset picks later candidates; accounts file 0600 outside the repo, never a password
- [Phase 207]: 207-02: voter-portrait-cache runs both results loads in a new browser context made from the walked page's storageState, so load 1 starts with empty caches (Network.clearBrowserCache on the walked context did not reliably empty them); each rendition URL must be fetched from the network once in load 1
- [Phase 207]: 207-07: the candidate journey reads its per-move requests from the measured shape file (one invalidated __data.json and one upsert_answers per move; no Supabase read)
- [Phase 207]: 207-07: k6 signs in through the frontend form with Origin and Accept: text/html (303), never /auth/v1/; the version is read once with get_entity_user_data and chained from every reply
- [Phase 207]: 207-07: one account per session, the wrapper refuses a short accounts file; the run aborts on page/save errors only (operator decisions 207-07-A..C)
- [Phase 207]: 207-08: the phase full run is judged against 1017 (209-full-2 973 + phase 206 +43 + 207-02 +1); 207-full green 1017/1017, 0 removed, 44 added
- [Phase 207]: 207-08: operator session 1 is evidence/207-session-1.sh (steps 0-11, --copy override primary, gates exit 3, writes after y, --from STEP); the operator deploys the HEAD after 207-08, code-identical to be0fb64ab
- [Phase 210]: 210-01: infra/scripts/contestant-access.sql is the settings command: PUBLIC_PROJECT_ID required, CONTESTANT_ACCESS_SET <key>=<value> (contestantApp, contestantEditing, underMaintenance, candidateRegistrationModes); unset = read only (BEGIN READ ONLY, works under default_transaction_read_only=on)
- [Phase 210]: 210-01: a set builds missing parents, reads the value back per level, and requires contestant_editing_in, contestant_app_served_entity_types_valid and get_public_app_settings to accept the whole new row; a row already refused blocks every set (210-01-A)
- [Phase 210]: 210-01: check-contestant-access.sh (instance contestant-access-check, port base 55700) runs in sql-lint after the bootstrap check; neither file has a package.json key; sql-lint timeout 30
- [Phase 210]: 210-02: posthog-read exception-count filters on the top-level property clientBuild (the record's build), not a search inside $exception_list; its first use is the sitting's read, and a count that stays 0 is checked in PostHog's SQL editor before any conclusion
- [Phase 210]: 210-03: the runbook documents that contestantApp=false does not refuse a signed-in candidate's write (no policy reads it); closing pairs it with contestantEditing=locked (210-03-A)
- [Phase 210]: 210-04: the sitting is one script with parts (evidence/210-session.sh); the rehearsal part is steps 0 to 3, its helpers copied from 207-session-1.sh (210-P2)
- [Phase 210]: 210-04: the rehearsal's exit trap switches maintenance off and restores the running digest through the step's two-change plan gate; after a failed apply or a differing plan it applies nothing and records RESTORE_PENDING=yes (210-P3)
- [Phase 210]: 210-04: the maintenance title is not in the server-rendered HTML (A4 false); the sitting reads underMaintenance from the served page's embedded settings instead
- [Phase 210]: 210-04-A: the todo's check 2 rests on serverCredential.test.ts; the local edge runtime holds the secret and answered 401 refused
- [Phase 210]: 210-Q3: the sign-in budget halves the sitting checks are the --budget flag of the staging-auth part, set by plan 210-06 from 207-09's record
- [Phase 210]: 210-Q4: the sitting's production part writes nothing; closing the production Contestant App before launch is the runbook's hand step, not a script step
- [Phase 210]: D-97 is kept by a read-only transaction (PGOPTIONS default_transaction_read_only=on) for every production database call, the probe's own included, read back and gated
- [Phase 210]: 210-05-A: the budget verdict also takes the operator's optional auth-log answer as proof the limit was reached, since both sign-in paths answer a rate-limit refusal as a wrong password
- [Phase 210]: 210-05-B: the production part takes only an sb_publishable_ key; the email half needs SMOKE_CONTESTANT_EMAIL from the shell
- [Phase 207]: 207-09: session 1 on staging (2026-12-09) shows PERF-04 (CDN_STATUS_P2=HIT:50, immutable new uploads, 1.8 MB a voter journey against 30.3 MB) and LOAD-05 (25 candidate sessions a minute with the D-85 configuration); PERF-04 and LOAD-05 Complete
- [Phase 207]: 207-09: LOAD-06 not met (PEAK_MET=no figure=25 peak=50), bound auth: Supabase Auth's per-address budget of the one frontend task; the binding key is inferred as rate_limit_token_refresh (150 per 5 min), not rate_limit_otp (UNCONFIRMED); routed to /gsd-plan-phase 207 --gaps and session 2
- [Phase 207]: 207-09: C.16-C.19 not walked on staging (environment, operator 2026-12-09); one pending A11Y-08 todo per row; the 202 column walk (C.20) left two open points in a pending todo
- [Phase 207]: The hosted key limiting the password sign-in (POST /auth/v1/token?grant_type=password) is rate_limit_token_refresh (150 per 5 min, burst 30), not rate_limit_otp: auth v2.199.0 source, the platform docs and session 1 agree
- [Phase 207]: Staging sets rate_limit_token_refresh = 600 per 5 min in its tracked tfvars, from 5x(50x2+17)=585 rounded up; the module default stays 150; rate_limit_verify is not raised (207-10-A to C)
- [Phase 207]: k6's signin_refused per step is the count of record for refused sign-ins; the frontend's log lines are a lower bound
- [Phase 207]: 207-11: session 2 passes --skip-steps 3,4,10; PERF-04 and the column walk are not repeated (207-11-A)
- [Phase 207]: 207-11: the sitting script builds the deploy snapshot itself (temporary index, no .planning/, pushed without force) (207-11-B)
- [Phase 207]: 207-11: with --apply-auth-limits the auth-budget-below-peak gate runs at step 0 on the tracked value, before the deploy
- [Phase 207]: 207-14: the sizing rule for rate_limit_token_refresh (5 × (peak sign-ins a minute × 2 + first-hour sessions / 60) per 5 min, burst 30 fixed) lives in the example root and the hosted-settings page; the table keeps the module's defaults; rate_limit_verify and the Sb-Forwarded-For header (secret key only, per-project opt-in) are routed to phase 210's pre-launch todo
- [Phase 207]: 207-12: LOAD-06 met at session 2 — rate_limit_token_refresh 600 applied to staging through the staging Supabase root and read back; the same load test on the same served build (snapshot 953763b55 = c07971dfe outside .planning) signed in 75 sessions a minute against peak 50, 0 refused at every step (evidence/207-12-session-2.md)
- [Phase 207]: 207-12: BOUND stays unnamed with PEAK_MET=yes; the figure 75 is a lower bound (highest step tested); headroom ends first at task CPU (step 5 avg 61 %, max 71 %, scaled to 2 tasks)
- [Phase 207]: 207-12: staging Auth's admin API failed intermittently under sustained admin writes at concurrency 4 (network errors, one 503) — an observation for phase 210, not a LOAD-06 bound; the session script pre-cleans and balances across resumes (0be5d3180, 37e6e5e18)
- [Phase 207]: 207-13: Supabase types are generated on a freshly reset database, without the pgTAP helpers, as CI's supabase-types-drift job does (207-13-A, overrides the phase brief's rule)
- [Phase 207]: 207-13: dompurify moved within its range to 3.5.1 for GHSA-hrxw-jjj6-2g2j rather than accepted into the audit baseline
- [Phase 207]: 207-15: the code review and the verification are closed by option A (207-15-A): WR-01, 03, 04, 05, 06 fixed, WR-02 and the verifier's human items routed to phase 210, IN-01..IN-10 not taken; LOAD-06's session-2 figures predate WR-06's stricter accounting and stand
- [Phase 207]: 207-15: the dev server drops a hot update of a .svelte-kit/generated file whose content is unchanged (142a5c410); a late watcher notice under host load no longer full-reloads open pages
- [Phase 210]: 210-07-A: three false statements of the approved runbook corrected in prose plus a dated pooler read-only sentence; no command or When line changed (hash equal at APPROVAL_HEAD)
- [Phase 210]: 210-07-B: OPS-04 stays Pending until the rehearsal's $exception count is read in PostHog; the pre-launch auth todo stays pending (sign-in budget not run)
- [Phase 210]: 210-07-C: the confirm-page race (Continue pressed before hydration) fixed in the E2E fixture c9e7db150; the product's early press is a todo
- [Phase 210]: 210-08: checks 4 and 5 of the production checks bind an id exported at the head of the section (\getenv + \bind); the rollback reads running-image-digest.sh's status on its own line; the budget reads as not yet measured. The approved commands changed in three places, CMD_HASH_FIX=3d0936b3..., re-approval in 210-10
- [Phase 210]: 210-09: step 12 of the sitting script pairs the record's last PROBE with the last step3_date before it and the first CLIENT_ERROR_POST after it, so an aborted later step 3 cannot mis-pair
- [Phase 210]: 210-09: the database derivation runs for the rehearsal part only; the exception-count part makes no database or Management API call under the staging secrets file
- [Phase 210]: 210-10: OPS-04 set Complete from REAPPROVAL=approved (CMD_HASH_SHOWN = CMD_HASH_FIX) and PH_EXCEPTION_EVENTS=1; decision 210-07-B reversed for its PostHog half, the pre-launch todo stays pending

### Carried to later phases

- **Phase 207 (LOAD-05/06):** FIX-05's refresh makes the answering flow send one extra background entity request (`__data.json`) per question-to-question move; full-load hydration of the questions overview measured about 5 to 6 s in dev mode on this box. Both belong in the load model.
- **Phase 206 (manual sitting):** the visual sign-off of the control edge (`--control-edge-color`) in both themes on shaded and unshaded pages; the stale opt-in `visual-regression` baselines (`voter-results-*`, `contestant-preview-*` and every baseline containing a form control); the native `window.confirm` of PreventNavigation, whose keyboard and screen-reader behaviour is part of the walk.
- **Phases 207/210 (staging and production sitting):** `projects.default_locale = 'fi'` on the staging and production projects, and `BOOTSTRAP_DEFAULT_LOCALE=fi` in `infra/envs/nuorten-2027` (downstream) for any fresh bootstrap; after boot the server log holds no line with `but this build's base locale is`. Until then a Finnish-overlay deployment requires party names in the column's locale (Phase 202). **Read on the production project on 2026-12-11 (phase 210 sitting, `phases/210-launch-runbook/evidence/210-session.md`):** `DEFAULT_LOCALE=fi` (done for production); `APP_NAME_OVERRIDE=absent` (open: the `dynamic.appName` override of Phase 203 is not set, todo `2026-12-11-210-production-app-name-override-absent.md`); `BASE_LOCALE_LINES_30D=not-read` with `LOG_READ=failed` (open: todo `2026-12-11-210-production-start-up-log-not-read.md`). `BOOTSTRAP_DEFAULT_LOCALE=fi` downstream is not read by the sitting and stays open with todo `2026-12-02-nuorten-2027-default-locale-fi.md`.

### Performance Metrics

| Plan | Duration | Tasks | Files |
|------|----------|-------|-------|
| 197-01 | — | 2 | 1 |
| 197-02 | ~2 h | 3 | 5 |
| 197-03 | ~35 min | 2 | 2 |
| 197-04 | ~2 h | 3 | 2 |
| 197-05 | skipped | 0 | 0 |
| 197-06 | skipped | 0 | 0 |
| 197-07 | ~2 h 20 min | 3 | 6 |
| 198-01 | ~1 h 45 min | 3 | 10 |
| 198-02 | — | 2 | — |
| 198-03 | ~1 h 05 min + 42 min run | 2 | 4 |
| 199-01 | ~250 min | 3 | 13 |
| 199-02 | ~107 min | 2 | 4 |
| 199-03 | ~125 min | 2 | 3 |
| 199-04 | ~65 min | 3 | 5 |
| 199-05 | ~50 min | 2 | 2 |
| 199-06 | ~60 min | 2 | 7 |
| 208-03 | ~35 min | 3 | 33 |
| 208-04 | ~45 min | 2 | 6 |
| 208-05 | ~95 min | 3 | 25 |
| 208.1-06 | ~63 min (55 min run) | 2 | 5 |
| 208.1-07 | ~3 h 5 min | 2 | 11 |
| Phase 210 P01 | 25 min | 3 tasks | 6 files |
| Phase 210 P02 | 3min | 2 tasks | 2 files |
| Phase 210 P03 | 10min | 3 tasks | 7 files |
| Phase 210 P04 | 17min | 3 tasks | 4 files |
| Phase 210 P05 | 15min | 3 tasks | 4 files |
| Phase 207 P09 | 2 days (sitting 2h16m) | 3 tasks | 21 files |
| Phase 207 P10 | 30 min | 2 tasks | 8 files |
| Phase 207 P11 | 20 min | 3 tasks | 4 files |
| Phase 207 P14 | 10 min | 2 tasks | 4 files |
| Phase 207 P12 | about 7 h 40 min | 3 tasks | 10 files |
| Phase 207 P13 | about 10 h 35 min | 3 tasks | 5 files |
| Phase 210 P07 | 150 min | 3 tasks | 18 files |
| Phase 210 P08 | 5 min | 2 tasks | 3 files |
| Phase 210 P09 | 2h 25min | 3 tasks | 7 files |
| Phase 210 P10 | 25min | 3 tasks | 6 files |

- Operator rulings 2026-11-30 on wave B: UX-04 reorders with Move up / Move down buttons (drag-and-drop may follow on the same code); UX-01 category headings only with two or more info categories; Phase 204 keeps its own same-origin endpoint (not the Sentry PRs #776/#778) and gets the client errors into PostHog, either from the app through the analytics relay's provider or via CloudWatch, the route chosen in the 204 revision.
- Wave B execution rules (2026-11-30, from the independent plan check):
  - **Migrations:** each phase takes highest-on-branch + 1 at execution (the migration gate refuses gaps) and is renumbered in wave order 201, 202, 203 at merge, manifest sha recomputed; pgTAP prefix 61 likewise (201 keeps 61, then 62, 63).
  - **Shared local database:** before every `test:db`, pgTAP and E2E run, check `supabase_migrations.schema_migrations` against the tree under test; otherwise `yarn db:reset` under the E2E lock, then `openvaa-stack-up`.
  - **E2E budget:** a `--project <perm-…>` run pulls in most of the perm chain (~45 min here); merge red runs, drop covered runs, and defer a plan's targeted run to a later covering run only as an explicit decision with a no-intervening-code-commit check.
  - **Red-first reverts:** reverse-apply only the plan's own diff, with a `trap … EXIT` restore set before the edit.

- Phase 204's PostHog leg (revision 2026-11-30, operator to confirm): route (a), the app forwards the cleaned record through the analytics relay's queue and PostHog provider, opt-in by `ANALYTICS_PROVIDER=posthog`, in its own droppable plan 204-02; the CloudWatch line stays the complete record; no visit or person id, no consent prompt, nothing forwarded under Global Privacy Control; errors with no known page stay CloudWatch-only. Route (b), CloudWatch subscription → Lambda → PostHog, recorded as an alternative, not built.
- Wave B E2E lock budget after the revisions: about 45 min per perm run; 201 needs ~10–11 runs (~8 h), 202-02 alone ~2 h 10 min, 205 ~9 runs. Several plans hand their targeted run to the next plan's covering run (201-02→201-01, 201-04→201-05, 202-03→202-04, 203-01..03→203-04's full run, 205-02→205-03, 205-04→205-05), each with a no-other-code-commit check. 202-05 holds the lock ~15 min with a temporary fi overlay.
- Downstream hand-off: 202-06 files a todo for `BOOTSTRAP_DEFAULT_LOCALE=fi` in `infra/envs/nuorten-2027`; copy it into the `deploy-nuortenvaalikone` workstream.

| Phase 208 P01 | 15 min | 3 tasks | 13 files |
| Phase 208.1 P01 | 61min | 3 tasks | 10 files |
| Phase 208.1 P02 | 55min | 2 tasks | 18 files |
| Phase 208.1 P03 | 66min | 3 tasks | 14 files |
| Phase 208.1 P04 | 25min | 2 tasks | 7 files |
| Phase 208.1 P05 | 7min | 3 tasks | 22 files |
| Phase 208.1 P09 | 85min | 2 tasks | 9 files |
| Phase 209 P01 | 105min | 3 tasks | 11 files |
| Phase 209 P04 | 25min | 2 tasks | 6 files |
| Phase 209 P05 | 18min | 2 tasks | 7 files |
| Phase 209 P06 | 52min | 2 tasks | 7 files |
| Phase 209 P02 | 1h05m | 2 tasks | 7 files |
| Phase 209 P03 | 25min | 2 tasks | 8 files |
| Phase 209 P07 | 25min | 3 tasks | 20 files |
| Phase 209 P08 | 75min | 2 tasks | 23 files |
| Phase 209 P09 | 70min | 2 tasks | 23 files |
| Phase 209 P10 | 70min | 2 tasks | 23 files |
| Phase 209 P11 | 20min | 2 tasks | 15 files |
| Phase 209 P12 | 55min | 2 tasks | 9 files |
| Phase 209 P13 | 70min | 2 tasks | 13 files |
| Phase 209 P14 | ~5h | 3 tasks | 13 files |
| Phase 209 P15 | ~1.5h | 2 tasks | 3 files |
| Phase 209 P16 | ~1.6h | 2 tasks | 9 files |
| Phase 206 P01 | 2h25m | 2 tasks | 6 files |
| Phase 206 P02 | 85 min | 3 tasks | 16 files |
| Phase 206 P03 | 130 min | 3 tasks | 13 files |
| Phase 206 P04 | 170 min | 2 tasks | 6 files |
| Phase 206 P05 | 20 min | 3 tasks | 11 files |
| Phase 206 P07 | 15 min | 2 tasks | 2 files |
| Phase 206 P08 | about 25 min | 2 tasks | 5 files |
| Phase 206 P06 | 2h | 3 tasks | 16 files |
| Phase 206 P09 | 25 min | 2 tasks | 5 files |
| Phase 207 P01 | 35 min | 3 tasks | 11 files |
| Phase 207 P06 | 25 min | 3 tasks | 8 files |
| Phase 207 P03 | 30 min | 2 tasks | 11 files |
| Phase 207 P04 | 30 min | 2 tasks | 12 files |
| Phase 207 P05 | 20 min | 3 tasks | 12 files |
| Phase 207 P02 | 90 min | 2 tasks | 4 files |
| Phase 207 P07 | 45 min | 3 tasks | 12 files |
| Phase 207 P08 | 110 min | 2 tasks | 6 files |
| Phase 206 P12 | 195 min | 3 tasks | 16 files |

### Prerequisites recorded (Phase 196, 2026-11-30)

- **OPS-01:** v2.17 Phase 189.1.2 verified 2026-11-29T14:10:00Z (`.planning/workstreams/deployment/phases/189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/189.1.2-VERIFICATION.md`, `status: passed`; ticked in `.planning/workstreams/deployment/ROADMAP.md`). Staging observed serving on the publishable key with the legacy keys disabled on 2026-11-29 (`evidence/189.1.2-15-disable-legacy.md`, `LEGACY_ANON_STATUS_AFTER=401`). 189.1.2's closing full run `E2E_GATE=green` (`evidence/189.1.2-16-closing-e2e.md`). Merged into this branch at `5616eda41`; this branch's phase-end full run `PHASE_E2E=green tests/e2e-runs/196-full` (773/773 at `94df882d2`). Scope: staging only; the `nuorten-2027` project's own key move is owned downstream (its Phases 193/195) and by Phase 210.
- **OPS-02:** v2.16 Phase 178 verified 2026-10-16T16:45:00Z, accepted 2026-11-30, completed 2026-11-30; Phase 179 verified 2026-10-22T17:30:00Z, accepted 2026-11-30, completed 2026-11-30 (sources: `.planning/phases/178-sign-in-email-code-registration/178-VERIFICATION.md`, `.planning/phases/179-identity-provider-registration-coverage-close/179-VERIFICATION.md`, `.planning/ROADMAP.md`, `.planning/v2.16-OPERATOR-DECISIONS-2026-11-30.md`). Delivered code present on `94df882d2` per checks B3_1 to B3_5 (REG-14's guard script retired, recorded as `REG14_GUARD_RETIRED=`).
- The 178/179-named todos cited by A11Y-08/09/13, I18N-10/11 and PERF-02 are this milestone's requirements or closed notes, not open v2.16 work.
- **Last full run on record is now `tests/e2e-runs/196-full`**, 773/773 at `94df882d2` (the 189.1.2 merge plus phases 197-200), 0 flaky, 0 skipped, wrapper exit 0, no void marker, migrations 00001..00007 applied (database reset before the run after the 00006→00007 renumbering). It is the baseline for wave B's test-count deltas.

### Blockers / Concerns

- **Phase 207 LOAD-06 (2026-12-09): resolved.** Session 1 did not serve the peak (25 a minute against 50, bound `auth`); after `rate_limit_token_refresh` was raised to 600 through the staging Supabase root, session 2 served 75 a minute with no refused sign-in (`PEAK_MET=yes figure=75 peak=50`, `evidence/207-12-session-2.md`). LOAD-06 is complete.
- Phase 196 closed 2026-11-30 (see "Prerequisites recorded" above).
- Migration renumbered at the merge: this branch's account lookup indexes are `00007_account_lookup_indexes.sql` (deployment's `00006_storage_secret_key.sql` is applied on staging). Wave B reserves 00008 (201), 00009 (202), 00010 (203); renumber at merge if execution order differs.
- Wave B cross-phase points from planning, to settle before or during execution:
  - 201: the "parent among the listed parties" rule (write-path todo item 3) is an operator decision, not built; 201-07 files it as a pending todo (the editor itself sends an unlisted stored party on a constituency move).
  - 202/203: on a Finnish-default instance a mail whose request names no locale links to `/fi/auth/confirm?…`; 202's `/<base>/…` → unprefixed 307 keeps the query, so it works with one hop.
  - 203: the account-access mails read `app_settings` overrides, not `instance/messages`; Nuorten vaalikone's mails carry its name only if its imported `app_settings` set `translationOverrides['dynamic.appName']`. Every default account-access subject changes; the fi/sv wording joins Phase 206's native review.
  - 204: no Content-Security-Policy exists in the tree today; the report endpoint is same-origin. Rate limit is one shared bucket per server task.
  - 205: UX-04 "reorder by pointer" is planned as Move up / Move down buttons, not drag-and-drop; autosave writes one answer at a time (rate recorded for 207); the date-format half of the autosave todo stays open.
  - 202-04 holds the E2E lock about 15 minutes with a temporary fi overlay that changes every dev server's build on the box.
  - Shared files across 201–205 (each plan names its handling): `tests/playwright.config.ts`, `07-rpc-security.test.sql` census, `migrations.manifest.json`, `packages/supabase-types` (regenerate after merge), the data writer, the protected contestant layout load, message catalogues.
### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|

## Deferred Items

Items acknowledged and deferred at milestone close, most recent first:

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| debug_sessions | 172-closing-run-red-on-slow-host | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | 179.1-wr16-drafts-tabs-timer | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | 179.1-wr16-login-inputs | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | 179.1-wr16-logout-modal-a11y | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | 179.1-wr16-signout-session-end | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | idura-bank-auth-empty-client | awaiting_human_verify | 2026-12-12 | v2.18 |
| debug_sessions | input-ownership-invalid-mutation | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | nomination-line-twice-answers-locked | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | seed-determinism-across-resets | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | slow-first-route-load-179-1-66 | decided_recording_added | 2026-12-12 | v2.18 |
| debug_sessions | uat-179-1-confirm-page-background | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | uat-179-1-header-logout-button | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | uat-179-1-lock-icon-colour | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | uat-179-1-nomination-radios | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | uat-179-1-password-input-subtype | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | uat-179-1-registered-notice-spacing | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | uat-179-1-remove-image-trash-icon | diagnosed | 2026-12-12 | v2.18 |
| debug_sessions | voter-journey-category-intro | awaiting_human_verify | 2026-12-12 | v2.18 |
| deferred_items | Phase 199/deferred-items.md: dev-seed seed-CLI locality-guard tests time out under load (found by 199-07) - File: packages/dev-seed/tests/cli/localityGuard.test.ts , describe('seed CLI loca | acknowledged | 2026-12-12 | v2.18 |
| deferred_items | Phase 200/deferred-items.md: From plan 200-02 - **RESOLVED (199-02's 4a0ce8b9e, merged in f0ff7524e; the guard now reports 0 violations).** yarn assert:comment-hygiene exited 1 on a file th | acknowledged | 2026-12-12 | v2.18 |
| deferred_items | Phase 201/deferred-items.md: Phase 201 deferred items (out of scope, found during execution) - yarn format:check flags apps/docs/src/routes/(content)/developers-guide/quick-start/+page.md : | acknowledged | 2026-12-12 | v2.18 |
| deferred_items | Phase 202/deferred-items.md: Phase 202 — deferred items (out of scope) - **Load-sensitive frontend unit tests** (found in 202-06's repo yarn test:unit , 2026-12-02): apps/frontend/src/route | acknowledged | 2026-12-12 | v2.18 |
| deferred_items | Phase 203/deferred-items.md: Phase 203 deferred items - apps/docs/src/routes/(content)/developers-guide/quick-start/+page.md fails yarn format:check on the branch base ( 5df4e2151 ); not to | acknowledged | 2026-12-12 | v2.18 |
| deferred_items | Phase 205/deferred-items.md: Phase 205 — deferred items (out of scope, not fixed) 1. yarn format:check warns on apps/docs/src/routes/(content)/developers-guide/quick-start/+page.md , a file | acknowledged | 2026-12-12 | v2.18 |
| deferred_items | Phase 208/deferred-items.md: From 208-05 - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.integration.test.ts , run locally against the cloud box's stack with CON | acknowledged | 2026-12-12 | v2.18 |
| deferred_items | Phase 209/deferred-items.md: 209-01: a lost Sign in click in admin-account-flows (observed once, not caused by 209-01, root cause not found) - **Run:** tests/e2e-runs/209-01-perm-closed-pro | acknowledged | 2026-12-12 | v2.18 |
| deferred_items | Phase 209/deferred-items.md: 209-16: the Pending tasks search placeholder promises a constituency search - adminApp.pendingTasks.search.placeholder reads "Name, party or constituency" (en;  | acknowledged | 2026-12-12 | v2.18 |
| deferred_items | Phase 210/deferred-items.md: From 210-01 - ** yarn test:unit:infra is red on macOS when TMPDIR ends with / ** (measured 2026-12-08, HEAD 19c0b5b2e ). infra/scripts/load-check.test.ts candid | acknowledged | 2026-12-12 | v2.18 |
| todos | 2026-03-28-investigate-migrating-candidate-answer-store.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-05-09-rewrite-parent-answer-imputation.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-05-10-incorporate-luxembourg-and-danish-vaa-changes.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-05-11-e2e-01-single-locale-runtime-override.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-05-12-settings-02-voter-authoring-product-gap.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-05-12-settings-03-voter-required-product-gap.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-05-13-filtergroup-or-mode-ui-product-gap.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-05-16-extend-e2e-tests-to-cover-election-and-constituency-scoped-q.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-05-23-remove-automatic-sentinel-fan-out-from-dev-seed-pipeline.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-05-23-remove-customdata-question-vertical-redundant-with-questions.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-05-30-vite-plugin-paraglide-tree-shake-translations.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-09-derive-base-shades-from-opacity-instead-of-hardcoded-hex.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-09-intro-step-list-renders-before-data-ready.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-20-process-all-akita-ship-stack-review-findings.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-22-ban-svelte-motion-store-contracts.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-22-cjs-require-form-not-covered-by-store-guard.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-22-edge-function-fourth-idtoken-verifier-copy.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-22-frontend-lint-script-covers-only-src.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-23-build-gate-cache-replay-is-not-a-measurement.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-23-package-tests-outside-tsconfig-include.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-24-cold-results-navigation-crashes-dev-server.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-24-emitter-multichoice-selection-constraints.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-24-external-id-namespace-collision-con-prefix.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-24-harden-anon-rls-guard-scope-and-error-handling.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-26-146-dead-font-weight-utility-classes.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-26-146-docs-site-google-fonts-link.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-26-146-e2e-base-empty-external-id-prefix.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-26-146-select-election-walk-path-nondeterministic.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-27-147-plan-supplied-verify-scripts-measure-a-proxy.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-27-147-reach-proof-login-url-matched-against-full-url.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-27-147-register-convention-record-injection-text-verbatim.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-27-147-soft-required-badge-assertion-left-in-place.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-153-cfg-02-ci-observation-blocked-on-pr-to-main.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-153-skill-drift-gate-trigger-sensitivity.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-153-tsbuildinfo-prevention-via-tsbuildinfofile.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-admin-login-supabase-independence.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-banner-static-component-arbitrary-header-content.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-dangling-schema-citations-database-skill.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-dev-seed-hardcoded-election-date-is-in-the-past.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-dev-seed-whitespace-only-external-id-accepted.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-edge-runtime-secrets-local-wiring.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-feedback-ip-salted-hash.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-header-style-settings-refactor.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-id-jsonb-foreign-key-linkage.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-promote-e2e-freshness-probe-to-hard-failure.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-questions-layout-start-param-e2e-coverage.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-28-reintroduce-the-local-data-adapter.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-29-153-extension-bearing-specifier-class-wider-than-js.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-29-153-pre-commit-eslint-red-on-mjs-and-apps-docs.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-29-153-turbo-cache-replays-torn-declaration-emit.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-08-29-dev-seed-silent-supabase-url-defaults.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-01-admin-factor-analysis-route-missing.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-01-spike-streamed-root-load-ssr-parallelism.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-02-chain-d-n1-planning-reference-scan.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-159-i18n-translate-helpers-after-app-shared-extraction.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-159-identity-provider-default-remove-request.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-159-rename-getalliancesummary-to-alliances.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-163-sql-in-lintstaged-prettier-glob.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-bg-shell-tracked.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-ci-e2e-ssr-500.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-consolidate-supabase-hosting-ci-jobs.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-datawriter-row-erasure-absorbs-rpc-nullability.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-deno-edge-functions-do-not-consume-supabase-types.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-dependabot-alert-list-is-stale-against-main.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-lint-schema-strict-mode.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-triage-main-history-secret-findings.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-03-uat-2-choice-and-multi-select-question-inputs.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-07-declare-a-client-sub-objects-disposition-map.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-07-exclude-string-literal-spans-from-the-project-scoped-query-guard.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-07-run-escape-hatch-and-schema-hop-checks-outside-the-adapter-directory.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-07-typecheck-lint-and-format-the-project-scoped-query-fixtures.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-07-widen-the-client-binding-rule-to-the-whole-initialiser.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-14-markdown-only-changes-can-break-tests-but-never-trigger-ci.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-14-non-discriminative-skill-descriptions.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-14-spike-findings-skill-routing-depth.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-18-verify-e2e-runs-and-teardowns-isolated-to-own-project.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-21-refactor-number-opinion-input-layout.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-24-data-model-vs-db-nomination-constraints.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-09-27-adapter-selection-entrypoints.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-01-claude-md-stale-claims-found-by-docs-rewrite.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-01-docs-link-check-on-pull-requests.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-01-nominations-created-by-readable-by-anon.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-02-oidc-callback-does-not-verify-nonce.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-02-readme-comment-and-skill-drift-found-by-docs-rewrite.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-02-routing-and-locale-findings-from-docs-rewrite.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-02-tracked-260930-kxi-gate-evidence-files.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-02-voter-statement-weights-and-live-top-results-not-implemented.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-03-auth-cookie-cache-control-vs-route-setheaders.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-03-ci-yarn-dedupe-check-decision.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-03-dev-host-docker-credential-helper-and-image-reclaim.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-03-docs-scripts-tsconfig-does-not-typecheck.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-03-edge-email-functions-have-no-e2e-coverage.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-03-llm-move-system-template-to-instructions.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-03-remove-bindable-no-useless-assignment-disables.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-03-remove-docs-vitest-browser-config.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-03-root-glob-devdependency-has-no-importer.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-03-typescript-7-held.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-03-watch-first-main-run-of-release-and-docs-workflows.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-03-widen-dependabot-after-v2-15-merge.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-05-native-speaker-review-contestant-app-names.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-05-publishers-guide-contestant-app-naming.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-05-voter-loaders-merge-static-settings-only.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-06-172-admin-confirm-requires-editor-acceptance.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-06-173-no-entity-name-on-answering-pages.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-07-174-account-access-log-does-not-name-an-unset-variable.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-07-174-announcing-invitations-by-mail.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-07-174-auth-service-otp-endpoint-tells-registered-addresses.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-07-174-claim-invitations-has-no-in-database-guard-on-public-sign-up.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-07-174-first-time-invitee-with-no-contestant-grant-is-refused-after-setting-a-password.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-07-174-identity-provider-registration-never-claims-an-invitation.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-07-174.1-nominations-page-overflows-by-5px-at-320.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-08-admin-ui-first-update-the-most-crucial-admin-features.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-175-e2e-steps-that-work-around-a-missing-shared-step.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-175-election-colour-reaches-style-unparsed-and-the-colour-parser.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-175-input-row-gives-its-label-less-than-its-width.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-175-local-storage-volume-holds-gigabytes-no-row-accounts-for.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-175-no-database-shape-check-for-entity-names.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-175-seven-reads-the-ui-contract-leaves-to-a-person.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-175-small-rulings-and-repetitions-the-plans-left-open.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-175-states-held-by-component-cases-and-seen-in-no-browser.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-176-rules-and-helpers-written-twice.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-176-seven-reads-the-ui-contract-leaves-to-a-person.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-176-small-rulings-and-loose-ends-the-plans-left-open.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-176-states-and-assertions-the-phase-left-unexercised.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-09-176-the-previews-gate-rests-on-a-database-that-reads-its-own-write.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-10-tailwind-numeric-classes-to-t-shirt-sizes-and-one-css-entry.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-10-voter-journey-category-intro-red-under-load-on-a-cold-server.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-11-177-cap-of-ten-counts-an-editors-own-nominations.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-11-177-election-round-conformity-across-the-app.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-11-177-election-specific-symbol-type-setting.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-11-177-several-constituencies-per-election-for-one-entity.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-11-analytics-event-allowlist-and-denylist-setting.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-11-answer-events-differential-privacy-or-order-masking.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-15-178-check-whether-password-sign-in-timing-can-be-exploited.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-16-177.1-dev-seed-templates-cannot-seed-invitations.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-16-178-browser-suggested-passwords-against-the-rule-list.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-16-178-entry-flow-strings-at-320-px-in-six-locales.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-16-178-entry-screens-with-two-browsers-and-one-password-manager.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-16-178-sixty-five-seconds-against-the-servers-sixty.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-18-177.1-a-confirmed-nomination-under-an-unconfirmed-parent-nomination-is-unobserved-in-the-voter-app.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-18-native-per-worktree-stack-and-cli-bump-spike.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-18-pg-delta-migration-authoring-after-freeze.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-21-179-account-linking-for-two-accounts-of-one-person.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-21-migrate-openvaa-org-dns-from-cloudflare-to-route-53.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-22-179-auth-service-email-change-tells-taken-addresses-accepted.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-26-179.1-project-editor-exempts-one-entity-from-the-answers-lock.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-10-26-179.1-rethink-election-types-and-their-hiding-rules.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-10-179-1-fr-lb-strings-native-reader.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-11-179-1-da-sv-strings-native-reader.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-12-179.2-admin-app-admits-global-and-account-editors.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-16-cache-the-frontend-static-folder-at-the-edge.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-17-local-supabase-ports-in-ephemeral-range.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-20-189-restore-drill-into-the-throwaway-project.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-20-189-unobserved-statements-about-the-deployed-stack.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-25-ci-job-timeouts.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-27-delete-aws-plan-role-arn-variable.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-access-code-for-locked-apps.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-admin-edit-reprompt-question-info.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-ai-generated-entity-summaries.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-answer-null-checks-use-value.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-avatar-lightbox.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-boolean-question-filter.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-button-auto-loading-on-async-onclick.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-centralise-voter-question-flow-routing.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-combined-rich-content-model-for-pages.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-constituency-selector-respect-sort-order.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-constituency-selector-search-and-select-all.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-contestant-cross-tab-saved-data-sync.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-contestant-preview-with-nomination.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-dark-aware-custom-colour-utilities.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-dark-theme-custom-variables-never-apply.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-data-driven-political-map.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-data-package-zod-schemas.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-delete-answers-of-deselected-categories.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-drawer-open-on-mount-only-if-isopen.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-drop-questions-of-elections-without-nominations.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-dynamic-question-ordering-uncertainty.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-entity-opinions-question-filtering.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-expand-data-test-data-explicit-expectations.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-expire-user-preferences-by-age.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-getlinktext-public-suffix-and-idn.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-hide-empty-parent-nominations.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-independent-candidates-in-results.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-input-textarea-autosave-and-date-formats.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-language-selection-question-preset.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-lint-check-todo-comments.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-localized-publisher-logo.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-located-layout-nominations-status-derived.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-maintenance-page-poll-and-reload.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-matching-mendez-missing-answers.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-next-milestone-contestant-app-ui-fixes.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-next-milestone-docker-free-local-supabase.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-optional-floating-feedback-button.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-parameterize-entity-types-in-translations.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-per-election-results-card-contents.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-pipeline-lint-commitlint-issue-templates.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-plugin-deep-customisation-design.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-preference-order-question-type.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-prompt-preferred-language-switch.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-prototype-llm-digital-twin-chat.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-question-applicability-exclusion-filters.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-reconcile-category-selection-on-located-change.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-remove-null-from-component-prop-types.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-research-embedding-matching-categorical-questions.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-returning-voter-saved-answers-notice.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-runtime-theme-colors-and-font.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-setting-question-numbering.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-shared-email-address-validator.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-signicat-signed-request-or-par.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-test-error-thrown-from-voter-component-code.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-track-category-selection-and-skip.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-validate-app-settings-semantic-conflicts.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-validated-env-and-layered-static-settings.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-video-playlist-and-custom-captions.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-voter-app-embeddable.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-voter-app-seo-meta-and-sitemap.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-voter-educational-game-mode.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-voter-favourites-list.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-voter-help-page-and-contextual-help.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-voter-pinned-questions.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-28-voter-results-match-distribution.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-29-account-lookups-narrowed-matching-semantics.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-29-broken-translation-override-logged-at-debug.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-29-contestant-a11y-spec-header-hard-coded-counts.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-29-entity-pages-fixture-orphaned-tsdoc.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-29-env-posture-expected-workers-ignores-override.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-29-icu-element-types-magic-numbers.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-29-identity-match-values-trigger-on-auth-write-path.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-29-tabs-aria-controls-without-panel.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-30-intermittent-gate-tests-tcpforward-and-workflow-errexit.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-30-new-majors-outside-the-169-hold-table.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-11-30-source-only-commit-recipe-rm-cached-needs-force.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-01-201-nomination-editor-items-left-open.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-01-supabase-cli-3-follow-ups.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-02-183-in-06-state-bucket-noncurrent-versions.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-02-183-in-12-scratch-root-origin-and-removal.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-02-183-in-23-validation-glob-depth.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-02-nuorten-2027-default-locale-fi.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-02-tar-resolution-re-check.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-08-206-dialog-delayed-autofocus-takes-focus-from-a-field-in-use.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-09-a11y-08-c16-identity-provider-panel-at-phone-width-not-walked-on-staging.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-09-a11y-08-c17-ci2-three-classes-not-walked-on-staging.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-09-a11y-08-c18-ci1-five-variants-not-walked-on-staging.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-09-a11y-08-c19-ci1-use-a-different-address-mis-press-not-walked-on-staging.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-09-c20-served-column-walk-name-fallback-unshown-and-sv-served-once.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-10-207-d85-dashboard-values.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-10-207-portrait-cache-lifetime-on-delete.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-11-210-confirm-page-press-before-hydration.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-11-210-production-app-name-override-absent.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-11-210-production-probe-rows-read-whole.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-11-210-production-start-up-log-not-read.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-11-261211-txy-runbook-rollback-reapproval.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | 2026-12-12-v2-18-tech-debt-carried-to-v2-19.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | getidtokenclaims-negative-tests.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | rename-admin-writer.md | (presence-only) | 2026-12-12 | v2.18 |
| todos | results-url-refactor-followups.md | (presence-only) | 2026-12-12 | v2.18 |

## Session Continuity

**Last session:** 2026-12-12
**Stopped At:** Milestone v2.18 completed and archived
**Resume File:** None
**Next:** v2.18 is closed (override closeout, 2026-12-12; see `MILESTONES.md`). Start v2.19 with `/gsd-new-milestone`. Before launch: W1 runbook rollback re-approval, W2 `rate_limit_verify` sizing and the pre-launch todo `2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md` (queued for v2.19).

## Operator Next Steps

- Start the next milestone with /gsd-new-milestone
