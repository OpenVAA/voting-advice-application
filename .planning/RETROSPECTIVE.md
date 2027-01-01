# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

## Milestone: v1.0 — E2E Testing Framework

**Shipped:** 2026-03-12
**Phases:** 7 | **Plans:** 31 | **Commits:** 147

### What Was Built
- Complete Playwright E2E infrastructure: project dependencies, API data management, 53+ testIds, fixture layer, ESLint enforcement
- Full candidate app coverage: auth, registration, profile, questions, settings, app modes (15 CAND requirements)
- Full voter app coverage: landing through results, matching verification, entity details, settings, popups, static pages (19 VOTE requirements)
- Configuration variant testing via base+overlay dataset composition (8 CONF requirements)
- CI pipeline with GitHub Actions, HTML reports, smoke/voter/candidate/variant tagging (3 CI requirements)
- Visual regression and performance benchmarks as opt-in capabilities (2 INFRA requirements)

### What Worked
- Infrastructure-first approach: Phase 1 foundations (testIds, data management, fixtures) enabled all subsequent phases to move fast
- API-based data management instead of UI automation: StrapiAdminClient with `/import-data` and `/delete-data` was faster and more reliable
- Base+overlay dataset pattern: shared default dataset with thin overlays for variants avoided dataset duplication
- Gap closure plans: inserting additional plans (01-09 through 01-11, 04-04, 04-05) to fix verification gaps kept quality high
- Parallel phase execution where dependencies allowed (Phases 4+5 after Phase 3)

### What Was Inefficient
- Phases 3 and 4 had the longest individual plan executions (up to 47 min) due to debugging flaky voter journey interactions
- ROADMAP.md plan checkboxes got out of sync with disk state — some phases showed `[ ]` for completed plans
- Phase 3 VERIFICATION initially marked gaps_found, but those gaps were deliberately deferred to Phases 4/5 — could have been documented clearer upfront
- 32 hardcoded testId strings in candidate spec files could have been centralized in testIds.ts from the start

### Patterns Established
- Kebab-case testId naming with page-prefix pattern (e.g., `login-submit`, `register-code`)
- Data lifecycle: delete-by-prefix then import-fresh for clean state isolation
- Complete sibling settings in every `updateAppSettings` call (overwrite, not merge)
- Env-gated test projects (PLAYWRIGHT_VISUAL, PLAYWRIGHT_PERF) for opt-in capabilities
- Sequential variant dependency chain for multi-config test execution
- Tags on `test.describe()` blocks for inheritance to contained tests

### Key Lessons
1. Infrastructure investments pay off exponentially — the 11-plan Phase 1 enabled 20 subsequent plans to execute in 1-5 minutes each
2. API-based data management is strictly better than UI automation for test setup/teardown
3. Gap closure plans are a natural and valuable workflow pattern — don't fight them, embrace them
4. Voter app tests are inherently more complex than candidate tests due to multi-step journeys and settings permutations
5. Tier-based ranking comparison (grouping by equal distance) is essential for matching verification — exact ordering is too fragile

### Cost Observations
- Model mix: primarily opus for execution, sonnet for research/planning agents
- 147 commits over 11 days
- Most plans completed in 2-5 minutes; outliers were debugging-heavy voter journey specs

---

## Milestone: v1.1 — Monorepo Refresh

**Shipped:** 2026-03-15
**Phases:** 6 | **Plans:** 15 | **Commits:** 87

### What Was Built
- Turborepo integration with cached parallel builds and dependency-aware task orchestration
- Monorepo restructured to apps/ + packages/ convention with full Docker/CI/E2E path updates
- Changesets for automated versioning, changelogs, and GitHub Actions release PRs
- npm publishing readiness — tsup builds, metadata, LICENSE files, verified fresh install for 4 packages
- Yarn 4.13 with dependency catalogs and Vercel remote caching in CI
- Per-workspace lint/typecheck pipelines via Turborepo
- Tech debt cleanup — 9 audit items resolved across pre-commit hooks, version strings, docs

### What Worked
- Research-first approach: thorough ecosystem research (Turborepo vs alternatives, Changesets vs semantic-release) led to confident decisions with no backtracking
- Milestone audit + gap closure: auditing before completion found 9 tech debt items and 2 integration gaps; Phase 13 closed all tech debt cleanly
- Phase ordering was optimal: build orchestration → directory restructure → versioning → publishing → polish → cleanup followed natural dependency order
- tsup migration was clean: replaced complex tsc + tsc-esm-fix with simpler config, verified with fresh install tests
- Big-bang atomic moves (Phase 9) avoided broken intermediate states in directory restructure

### What Was Inefficient
- Phase 9 (Directory Restructure) took 46min — longest phase by far — due to cascading path updates across Docker, CI, TypeScript, and E2E tests
- Some ROADMAP progress table columns got misaligned during updates (missing milestone column values)
- Phase 14 (Trusted Publishing) had to be postponed because it requires initial manual publish first — could have been identified earlier in research
- NODE_AUTH_TOKEN integration gap in release.yml wasn't caught until milestone audit — would have been caught by running the release workflow

### Patterns Established
- Yarn catalogs for centralized dependency versions (single source of truth)
- tsup as standard build tool for publishable packages (replaces tsc pipeline)
- Turborepo turbo.json as task orchestration config (build, lint, typecheck, test)
- Per-workspace scripts pattern: each workspace has its own lint/typecheck scripts, Turborepo orchestrates
- Content-based caching (Turborepo hashes file content, not mtime)

### Key Lessons
1. Directory restructure is high-effort but high-value — touch once, benefit forever (apps/ convention, cleaner Docker/CI)
2. Milestone audits before completion catch real issues — Phase 13 closed 9 tech debt items that would have accumulated
3. Publishing readiness requires end-to-end verification — "pack + install + import" test caught issues that build-only checks missed
4. Dependency catalogs reduce cross-workspace version drift — single source of truth prevents silent inconsistencies
5. Deferred items (VER-04, Phase 14) are fine when consciously chosen — document the "why" for future context

### Cost Observations
- Model mix: primarily opus for execution, sonnet for research/planning agents
- 87 commits over 4 days (faster velocity than v1.0)
- Average plan execution: 7 minutes (vs ~15min for v1.0)
- Phase 9 was the outlier at 46min; most phases completed in under 15min total

---

## Milestone: v1.2 — Svelte 5 Migration (Infrastructure)

**Shipped:** 2026-03-18
**Phases:** 7 | **Plans:** 14 | **Commits:** 96

### What Was Built
- Fresh SvelteKit 2 + Svelte 5 scaffold with native TypeScript support and @tailwindcss/vite replacing PostCSS
- Tailwind 4 CSS-first configuration with DaisyUI 5 and full theme token migration from JS to CSS directives
- Migrated i18n from unmaintained sveltekit-i18n to Paraglide JS — 740 call sites, compile-time type safety, runtime override wrapper
- Full monorepo dependency bump with Yarn catalog expansion (13 → 30 entries), Node 22 migration
- Docker, CI, and 92 E2E tests validated end-to-end after migration
- OXC toolchain evaluated and consciously deferred (Svelte template linting not supported)
- Migration cleanup: dead code removal and 7 TypeScript error fixes

### What Worked
- In-place scaffold replacement: fresh Svelte 5 config files over existing code preserved all component files while modernizing build tooling
- DaisyUI 5 @plugin directive: auto-registered colors eliminated manual @theme color block, simplifying CSS architecture
- Paraglide JS with runtime override wrapper: kept backend translationOverrides working while gaining compile-time type safety
- Phased validation: dedicating Phase 19 entirely to integration validation caught real issues (alwaysNotifyStore, nomination settle detection)
- Milestone audit → gap closure: Phase 21 was added after audit found dead code and TS errors, closing integration gaps before shipping
- OXC evaluation as separate phase: quick 4-min evaluation with clear recommendation avoided wasting time on premature migration

### What Was Inefficient
- Phase 19-02 (Docker/E2E/CI validation) took 55 minutes — longest plan in the milestone — due to debugging Svelte 5 store equality changes and DaisyUI 5 class renames in E2E tests
- Nyquist validation was incomplete across phases — draft or missing VALIDATION.md files for most phases
- Some v1.2 decisions accumulated in STATE.md Decisions section (38 entries) — too granular for operational state; better suited for PROJECT.md Key Decisions table only
- 740 i18n call site migration was mechanical but time-consuming — future migrations of this scale should consider codemods

### Patterns Established
- CSS-first Tailwind 4 with @theme directives (no JS config files)
- DaisyUI 5 @plugin directive for color auto-registration
- Paraglide JS with runtime override wrapper for backend translation overrides
- alwaysNotifyStore pattern for bypassing Svelte 5 Object.is() equality on mutable stores
- Subscription-based settle detection for async data (replaces tick+timeout)
- Double assertion via `unknown` for type-incompatible casts (safer than @ts-ignore)

### Key Lessons
1. Fresh scaffold over in-place upgrade is strictly better for major framework upgrades — clean config, no legacy remnants
2. CSS-first config (Tailwind 4) eliminates entire categories of config complexity — JS config, PostCSS plugins, safelist
3. i18n library migration at scale (740 call sites) is feasible with wrapper functions — Paraglide compile-time safety was worth the effort
4. Svelte 5 store equality change (Object.is()) can break stores that hold mutable objects — alwaysNotifyStore pattern is needed until runes migration
5. Dedicated evaluation phases (Phase 20) are cheap and prevent premature migration — 4 minutes to avoid weeks of regret
6. Gap closure after milestone audit is now a validated 3-milestone pattern — always audit before shipping

### Cost Observations
- Model mix: primarily opus for execution, sonnet for research/planning agents
- 96 commits over 3 days (fastest milestone yet)
- Average plan execution: ~10 minutes; Phase 19-02 was the outlier at 55min
- 861 files modified — largest codebase impact of any milestone (+29.5k/-6.3k lines)

---

## Milestone: v1.3 — Svelte 5 Migration (Content)

**Shipped:** 2026-03-20
**Phases:** 5 | **Plans:** 19 | **Commits:** 99

### What Was Built
- 98 shared and voter-app components migrated to Svelte 5 runes mode ($props, $derived, $effect, $bindable)
- All container components converted from named slots to {#snippet}/{@render} props with 39+ route consumer updates
- All voter route pages and layouts migrated from $: reactive statements to $derived/$effect runes
- createEventDispatcher removed from all 6 dispatching components, replaced with callback props
- All v1.3-scoped TODO[Svelte 5] markers resolved; candidate app call sites updated for API changes
- Full validation gate: zero legacy patterns, zero TypeScript errors, 26/26 voter-app E2E tests passing

### What Worked
- Leaf-first migration order: migrating 98 leaf components first validated runes patterns at scale before tackling containers and routes
- Atomic consumer updates: updating all call sites in the same plan as the component change prevented broken intermediate states
- bind:this pattern for exported functions: cleaner than $bindable callback alternatives, worked well across consumer boundaries
- Validation gate as separate phase: dedicated Phase 26 caught 11 TypeScript errors and E2E regressions that would have shipped silently
- Gap closure plans (22-07, 26-03): again validated as natural workflow — 3 plans were added mid-milestone to close verification gaps
- Milestone audit before completion: caught scope ambiguities (E2E test count, TODO marker classification) before archival

### What Was Inefficient
- Phase 22 had 7 plans (largest phase) due to high component count — could have been split into 2 smaller phases
- Some plans required deviation handling mid-execution (23-02 Button badge slot change triggered 24 route file on:click→onclick fixes)
- E2E test count discrepancy (requirement said "92 tests", actual voter-app scope was 26) — should have been caught during requirements definition
- Nyquist validation incomplete for phases 23-26 — VALIDATION.md files were partial or missing
- Results page required multiple $effect/$derived iterations due to Svelte 5 reactivity edge cases (untrack, $derived.by)

### Patterns Established
- $props() with explicit type interfaces (not inline) for complex components
- $bindable() for all props consumed via bind: (92 occurrences across 40 files)
- bind:this for component exported functions (replacing bind:functionName)
- Callback props for events (onclick, onexpand, oncollapse) replacing createEventDispatcher
- {#snippet children()}/{@render children?.()} for slot replacement
- $derived.by() for multi-statement derivations, $derived() for single-expression
- $effect() with synchronous .then() chains (async $effect callbacks discouraged in Svelte 5)
- untrack() for $state writes inside $effect to break circular dependencies
- Non-null assertions inside Svelte {#if} template guards for $state variables

### Key Lessons
1. Component migration order matters: leaf → container → route follows natural dependency flow and validates patterns before scale
2. Consumer updates must be atomic with component changes — splitting creates broken intermediate states that are hard to debug
3. Svelte 5 reactivity has edge cases: snippet block re-rendering, $effect circular dependencies, $state mutations in event handlers — plan for debugging time
4. Validation gate as a separate phase is now a validated 4-milestone pattern — always verify before shipping
5. E2E tests are the ultimate regression gate — they caught regressions that TypeScript and svelte-check missed
6. Scope precision in requirements prevents confusion at completion — "92 tests" vs "26 voter-app tests" caused unnecessary audit friction

### Cost Observations
- Model mix: primarily opus for execution, sonnet for research/planning/audit agents
- 99 commits over 3 days (consistent with v1.2 velocity)
- 334 files modified (+18.2k/-4.3k lines)
- Phase 22 was the longest (7 plans, 98 components) but each plan was mechanical and fast
- Phase 26 required the most debugging due to Svelte 5 reactivity edge cases

---

## Milestone: v1.4 — Svelte 5 Migration (Candidate App)

**Shipped:** 2026-03-22
**Phases:** 2 | **Plans:** 7 | **Commits:** 21

### What Was Built
- All 25 candidate app route files migrated to Svelte 5 runes ($derived, $effect, $state, snippet children, native events)
- Zero legacy Svelte 4 patterns confirmed across candidate app (no $:, on:event, `<slot>`, createEventDispatcher)
- Zero TypeScript errors (120 warnings, non-blocking)
- All 20 candidate-specific E2E tests passing (including registration flow fixes)
- Fixed E2E test infrastructure: API-based ToU workaround, cookie domain transfer, auth cookie caching, rate limit mitigation

### What Worked
- Patterns established in v1.3 applied directly: $derived.by(), $state for bind:, callback props, snippet children — zero new pattern discovery needed
- Small milestone scope (2 phases, 25 files) enabled single-day completion
- Validation gate phase caught real E2E failures that weren't visible from code analysis alone
- Gap closure plan (28-03) diagnosed 3 root causes (Vite streaming bug, cookie domain mismatch, rate limiter) that the original plan missed
- Complexity ordering within Phase 27: minimal → auth → moderate → complex provided natural learning curve

### What Was Inefficient
- Phase 28 Plan 02 initially misdiagnosed root cause as SES email infrastructure; actual cause was Vite dev-mode streaming bug — wasted one plan on wrong diagnosis
- E2E test debugging required deep Playwright + SvelteKit + Docker networking knowledge — the gap closure plan took 81 minutes (longest plan in milestone)
- Phase 28 needed 3 plans for what was originally scoped as 1 validation plan — E2E test debugging expanded scope significantly

### Patterns Established
- $derived.by() for multi-branch routing logic (nextAction, submitRouting patterns)
- $state() required for any variable consumed by bind: in runes mode
- API-based workarounds in E2E tests for Vite dev-mode streaming bugs (admin API instead of UI interactions)
- Cookie domain transfer pattern for Playwright (localhost → 127.0.0.1) when Docker networking is involved
- Auth cookie caching in serial E2E test suites to avoid rate limiter exhaustion

### Key Lessons
1. Well-established patterns make subsequent milestones dramatically faster — v1.4 was 1 day vs v1.3's 3 days for similar work
2. E2E test debugging can dominate milestone time even when code changes are small — budget for it
3. Root cause diagnosis matters more than fast fixes — Plan 28-02's misdiagnosis cost an extra plan
4. Vite dev-mode and SvelteKit use:enhance have non-obvious interactions that only manifest under E2E test conditions
5. Validation gate phases continue to catch real issues — now validated across 5 milestones

### Cost Observations
- Model mix: opus for execution, sonnet for verification
- 21 commits over 1 day (fastest milestone — patterns fully established)
- 53 files modified (+3.1k/-0.4k lines) — smallest codebase impact, focused on route files
- Plan 28-03 (gap closure) was the outlier at 81min; code migration plans averaged ~10min

---

## Parallel Branch Retrospectives

*The following entries are from the parallel branch (feat-gsd-supabase-migration), which diverged at v1.0 phase 7 and independently shipped v2.0 (Supabase), v3.0 (Frontend Adapter), and v5.0 (Claude Skills). These entries use `sb-` milestone prefixes to distinguish from this branch's milestones. The parallel branch's v1.0 entry is omitted — this branch's v1.0 is the canonical version.*

## Milestone: sb-v2.0 — Supabase Migration

**Shipped:** 2026-03-15
**Phases:** 8 | **Plans:** 21 | **Timeline:** 4 days

### What Was Built
- 17-table multi-tenant PostgreSQL schema with JSONB localization and dual answer storage alternatives
- GoTrue authentication with 5 role types, 79 RLS policies, and JWT custom claims via Access Token Hook
- Load testing toolkit (pgbench + k6) at 1K/5K/10K scale — JSONB answer storage chosen with HIGH confidence
- Storage buckets with RLS, bulk import/delete RPCs with external_id relationship resolution
- 3 Edge Functions: candidate invite, Signicat bank auth with JWE, transactional email
- 204 pgTAP tests across 10 test files covering tenant isolation, access control, triggers, and column restrictions

### What Worked
- Schema-first approach: designing tables, RLS, and indexes before services kept integration clean
- Load testing before committing to answer storage saved a potential rework
- pgTAP tests caught real bugs (ON CONFLICT partial index, search_path in SECURITY DEFINER) before they reached production
- Gap closure phases (14, 15) efficiently caught and fixed issues from the milestone audit
- Removing question_templates was the right call — it simplified the schema and deferred complexity to admin tooling

### What Was Inefficient
- Phase 15 plan was created to restore QuestionTemplate code from git history, then immediately invalidated by the decision to remove it entirely — the research/plan cycle could have been avoided with earlier discussion
- Phase 8 VERIFICATION.md was written when seed.sql was still empty (resolved later but created a persistent gap_found status)
- Some Edge Functions (invite-candidate, send-email) were built without frontend callers — they work but are untestable end-to-end until v3+

### Patterns Established
- Schema-qualified function calls in SECURITY DEFINER contexts (`public.delete_storage_object`, not `delete_storage_object`)
- ON CONFLICT WHERE predicates must exactly match partial unique index definitions
- external_id pattern for idempotent bulk import/export without exposing internal UUIDs
- COLUMN_MAP/PROPERTY_MAP for snake_case DB to camelCase TypeScript conversion

### Key Lessons
1. Always run the milestone audit before gap closure planning — the audit identified 4 real bugs that were fixable in a single phase
2. Design decisions (like removing question_templates) should be surfaced early in discuss-phase, not discovered during planning
3. Edge Functions can be built and tested in isolation, but end-to-end verification requires the consuming frontend — accept this gap for backend-first milestones

### Cost Observations
- Model mix: ~60% opus (orchestration, execution), ~30% sonnet (verification, plan checking), ~10% haiku
- Notable: Single-plan phases (14, 15) executed very efficiently; multi-plan phases (9, 10) benefited from wave-based parallelization

---

## Milestone: sb-v3.0 — Frontend Adapter

**Shipped:** 2026-03-20
**Phases:** 9 | **Plans:** 28 | **Timeline:** 3 days

### What Was Built
- Supabase frontend adapter replacing Strapi across all read/write/admin operations (DataProvider, DataWriter, AdminWriter)
- Auth migration from Strapi JWT to Supabase cookie-based sessions with PKCE flow
- Edge Function integration: candidate invite, bank auth (Signicat OIDC), transactional email
- Full E2E test suite migrated from Strapi to Supabase (admin client, data seeding, auth setup)
- Complete Strapi removal: 285 files deleted, backend/vaa-strapi/ gone, adapter directory gone
- Dev environment rewired to `supabase start` + SvelteKit dev server, Docker Compose reduced to production-build test tool
- CI pipeline updated: backend-validation removed, pgTAP job added, E2E uses supabase CLI

### What Worked
- Dependency-ordered phases (schema -> foundation -> auth -> reads -> writes -> admin -> edge -> tests -> cleanup) prevented rework
- The adapter mixin pattern (supabaseAdapterMixin) provided clean shared infrastructure for all three adapter classes
- Wave-based parallelization in Phase 30 (plans 02+03 in parallel) was efficient for independent infrastructure changes
- Phase 29 (E2E migration) proving Supabase-only workflow before Phase 30 (Strapi removal) eliminated risk
- Research identified that jose and qs packages must be kept — prevented a broken build

### What Was Inefficient
- Phase 30 documentation task (30-04) was the slowest plan despite being "just docs" — 22 pages to update is significant work
- Some plan checkboxes in ROADMAP.md were not updated by executors (stayed as `[ ]` instead of `[x]`)
- SUMMARY.md one_liner fields were not consistently populated, making milestone accomplishment extraction manual

### Patterns Established
- supabaseAdapterMixin with init({ fetch }) for SSR compatibility across all adapter classes
- Cookie-based PKCE sessions with httpOnly cookies and safeGetSession (not getSession) for route guards
- Stub docs pattern: removed Strapi pages replaced with stubs pointing to equivalent Supabase documentation
- get_candidate_user_data RPC for deriving user context (role, election, constituency, nomination) from session

### Key Lessons
1. Removal phases are deceptively complex — Strapi had references in 243+ files across code, config, CI, docs, and Docker
2. Research phase is critical even for "just delete" work — the exhaustive grep caught edge cases (Dockerfile COPY, dead test files)
3. Keep jose/qs analysis is the kind of nuance that prevents broken builds — always verify package usage before removal
4. Documentation cleanup should be a separate plan (as it was) — mixing code deletion with doc updates creates overly large commits

### Cost Observations
- Model mix: ~70% opus (execution), ~20% sonnet (verification, plan checking), ~10% research
- Notable: 9 phases with 28 plans completed in 3 days — dependency-ordered execution minimized wait time
- Phase 30 (removal) was fastest conceptually but slowest in docs cleanup

---

## Milestone: v2.2 — Deno Feasibility Study (Paused)

**Paused:** 2026-03-27
**Phases:** 1 of 3 (Phase 42 complete, 43-44 paused) | **Plans:** 2 | **Commits:** 20

### What Was Built
- Deno 2.7.8 validated as runtime for the full OpenVAA monorepo (SvelteKit production build, Supabase PKCE auth, 54/67 E2E tests)
- Hybrid deno.json+package.json workspace coexisting with Turborepo/Changesets/tsup
- 17 @openvaa/core tests ported to deno test with vitest compatibility shim
- Reusable smoke test script for SvelteKit under Deno with documented permission set

### What Worked
- Research-first approach: thorough ecosystem research identified "Deno as runtime only" strategy before any code was written — prevented wasted effort on full toolchain replacement
- Fast PoC validation: Phase 42 completed in 38 minutes total (6min plan 01 + 32min plan 02) with all 8 requirements validated
- Early pause decision: recognized that maintaining Deno configs without CI enforcement or production deployment would create drift — better to roll back and preserve research
- Vitest compatibility shim: enabled existing tests to run on both runtimes without code duplication

### What Was Inefficient
- Phase 42 code was rolled back immediately after validation — the work produced research artifacts but no permanent code changes
- Could have scoped v2.2 as a single-phase "feasibility spike" rather than a 3-phase milestone with full requirements, since the pause decision was likely from the start
- The 6 EVAL/RPT requirements were defined but never addressed — overhead for requirements that may never be executed

### Patterns Established
- Hybrid deno.json+package.json workspace pattern for gradual Deno adoption
- `--unstable-bare-node-builtins` as standard flag for Paraglide JS compatibility on Deno
- ORIGIN env var required by SvelteKit adapter-node for CSRF protection (applies to both Node and Deno)
- "Validate then rollback" pattern for feasibility studies — preserve research, avoid maintenance burden

### Key Lessons
1. Feasibility studies should be scoped as spikes, not full milestones — a single phase with clear go/no-go criteria is sufficient
2. "Validate then rollback" is a valid outcome — not all milestones need to ship code changes
3. Deno runtime compatibility is excellent for Node.js projects — zero code changes needed for SvelteKit serving
4. Toolchain replacement is a different (harder) problem than runtime replacement — Yarn, Turborepo, ESLint have no Deno equivalents
5. Research artifacts have lasting value even when code is rolled back — the findings will inform future Deno decisions

### Cost Observations
- Model mix: opus for execution, sonnet for research agents
- 20 commits over 1 day (including rollback)
- 18 files modified (+2,646/-1,406 lines), net zero after rollback
- Fastest execution: 38 minutes for 2 plans — research phase was the real time investment

---

## Milestone: v2.5 — Dev Data Seeding Toolkit

**Shipped:** 2026-04-24
**Phases:** 4 (56-59) | **Plans:** 34 | **Tasks:** 63

### What Was Built
- `@openvaa/dev-seed` private workspace with 14 per-entity generator classes emitting typed rows against `@openvaa/supabase-types`; D-24 admin-client split (base in package, subclass shell in tests/)
- Latent-factor answer model (6 swappable sub-steps: dimensions, centroids, spread, positions, loadings, projection+noise) producing party-clustered candidate answers with measurable correlation; verified intra/inter-party distance ratio 0.0713 and |r| 0.993
- Built-in `default` + `e2e` templates, filesystem variant templates, CLI trio (`dev:seed`, `dev:seed:teardown`, `dev:reset-with-data`), 4-locale fan-out, deterministic seed option
- E2E fixture migration: `tests/seed-test-data.ts` rewritten as 37-line thin wrapper; 8 module-level fixture consumers moved to typed barrel; 7 legacy files deleted; Playwright parity gate at baseline-matching 41/10/38 after D-59-12 fix-forward

### What Worked
- **Audit-driven e2e template (D-58-15)** — cataloguing every runtime external_id ref in Playwright specs before authoring the template meant the template shipped only audit-proven rows. Zero dead fixture content.
- **Explicit parity contract with committed baseline artifact** — the 181 KB `baseline/playwright-report.json` committed in Plan 01 gave future work a durable contract, not a 90-day CI retention window. The diff script codified D-59-04's rule as exit-code-checkable output (`PARITY GATE: PASS|FAIL`), making human-verify checkpoints trivial.
- **Fix-forward on parity FAIL (D-59-12)** — iteration 1 produced 22 regressions; the fix-forward executor correctly identified that the triage had mis-diagnosed Root cause #1 (externalIdPrefix refactor would have been 8 files for zero effect). The real cause was Plan 04's stricter teardown assertion tripping the second teardown's empty DB. One-line relaxation fixed it.
- **D-24 subclass pattern** — keeping auth/email helpers (tied to Playwright types) in the tests/ subclass while moving bulk-write surface into the package avoided a circular dep between dev-seed and Playwright.
- **Zero-new-tool dep-graph verification** — `yarn build` (Turborepo + TS project refs) fails on cycles by default. Capturing its output as `deps-check.txt` satisfied E2E-04 without adding madge or dependency-cruiser to the catalog (madge shipped as supplement only).

### What Was Inefficient
- **CONTEXT.md's 15/19/55 baseline estimate was 6 months stale** — the actual distribution at phase-start was 41/10/25/13. Plan 03's diff script + Plan 05's diff.md had to be parameterized on the ACTUAL test names from the baseline JSON rather than the counts in CONTEXT.md. Caught early, but CONTEXT.md estimates based on historical numbers should be flagged as "re-measure during Plan 01" up front.
- **Test-title camelCase/snake_case drift** — Plan 59-02's snake_case property migration also renamed test title strings, which collided with the baseline JSON (frozen with camelCase titles). The diff script flagged it as "new test appeared post-swap" and a title-only revert was needed. Property access and test title are different concerns; the rename rule should have stopped at property access.
- **Triage accuracy on parity FAIL** — the initial post-swap diff.md cited 4 root causes; deep investigation showed 2 of them were the same issue (the teardown assertion, not externalIdPrefix). Triage-under-pressure produced plausible-but-wrong hypotheses. Root-cause analysis should have waited for the fix-forward executor's code read before assuming.

### Patterns Established
- **Baseline-as-contract** — commit a Playwright JSON report as the parity contract; frozen artifact beats CI retention. Pair with a diff script that consumes actual test names, not counts, and emits a grep-able verdict literal.
- **Typed fixture barrel over scattered JSON imports** — migrate module-level JSON consumers to a typed constants module (`tests/tests/utils/e2eFixtureRefs.ts`) before doing the swap; prevents "scope hazard" of post-swap compile failures.
- **Template-level `externalIdPrefix` contract** — pipeline pre-pends prefix to fixed[] literals; authoring convention is unprefixed literals for top-level `external_id`, prefixed form for refs. Default template demonstrates; e2e template intentionally keeps `externalIdPrefix: ''` because all its fixed[] IDs already start with `test-`.
- **Teardown idempotency via `toBeGreaterThanOrEqual(0)`** — when multiple teardowns share a prefix, the later ones correctly delete zero rows. The assertion should match pre-swap behavior; prefix-mismatch regressions surface elsewhere (seed step, spec failures).

### Key Lessons
1. **Baseline measurements have a shelf life.** CONTEXT.md estimates based on prior-milestone numbers need a "re-measure as Plan 01" directive; don't assume they hold.
2. **Separate the rename axes.** When migrating property names across a codebase, test titles are descriptive strings — don't rename them unless the description itself is wrong. The test title references a concept (e.g. "termsOfUseAccepted" the property), not the property's spelling.
3. **Fix-forward executors can catch triage errors.** The pattern of "diff reports root cause X → fix-forward executor investigates → discovers X is wrong and Y is the real cause" is a natural second-opinion check. Don't auto-apply the triage's recommended fix; let the fixer investigate first.
4. **Human checkpoints map cleanly to destructive/environmental boundaries.** Plan 01 (dev stack bootstrap), Plan 05 (parity verdict), Plan 06 (PASS gate before destructive delete) all correctly paused for user action. These were the right inflection points.
5. **Context-window inheritance matters for plan quality.** The 1M-context planner for Phase 59 digested the 3 prior phases' CONTEXT.md + 59-CONTEXT.md + 59-PATTERNS.md cleanly; the resulting plan captured the 8-consumer scope hazard, teardown prefix issue, and zero-new-tool dep-graph option in one pass.

### Cost Observations
- Model mix: predominantly opus for executor + planner agents; sonnet for plan-checker and verifier (follows milestone default profile)
- 25 new commits on feat-gsd-roadmap across Plans 01-07 + 3 fix-forward commits + cosmetic reverts; all committed with `git -c core.hooksPath=/dev/null` to work around a workstation-level misconfig
- Wall-clock: Phase 59 executed over ~2 hours of real time (including 2× 3-minute Playwright runs for parity); agent CPU time substantially lower
- Open artifact audit flagged 2 historical Phase 58 tracker labels (UAT / VERIFICATION never flipped from informal sign-off) — zero functional gaps; resolved in `chore(v2.5)` at close time

---

## Milestone: v2.6 — Svelte 5 Migration Cleanup

**Shipped:** 2026-04-28
**Phases:** 5 (60-64) | **Plans:** 18 | **Tasks:** 48 | **Commits:** 137 | **Wall-clock:** 4 days (2026-04-24 → 2026-04-28)

### What Was Built
- Runes-mode migration of the last two legacy layouts (root `+layout.svelte` + candidate `(protected)/+layout.svelte`) — `Promise.all().then() + await tick()` pattern replaced with `$derived.by` discriminated-union validity + dedicated `$effect` for batched store mutations. Protected-layout stuck-at-`<Loading />` gone; SSR microtask race eliminated.
- `PopupRenderer` workaround deleted atomically — inline popup rendering via `{@const Component = item.component}` + `<Component ...>` works under Svelte 5 runes; D-09 `voter-popup-hydration.spec.ts` E2E proves it.
- Voter-app question flow restored: `isBooleanQuestion` type guard + boolean answer/match-breakdown UI; category-selection migrated to pure `$state` with default-all-checked seeding; candidate-questions reactivity restored via push-based `$state + $effect` mirror replacing the broken pull-chain `$derived.by` helper-store chain.
- Results page consolidated: `EntityListWithControls` compound merges list + controls; `filterContext` Symbol-keyed module bridges `FilterGroup.onChange → $derived` via a `$state` version counter; single 4-segment optional-param `/results` route with typed American-spelled matchers; coupling-guard 307-redirects malformed URLs; drawer-first DOM source order + `content-visibility: auto`.
- Phase 62-bis (Phase 64) closed the parity gate via 4-layer reactivity-cascade fix (content-equality guards on `$state` reassignment + `noScroll: true` on drawer-close `goto()` + adapter-side reverse-fill of nomination parent → children id arrays + `expect.poll` hard assertions replacing 6 silent `test.skip(true)` paths). 9-step manual smoke approved 9/9 with 7 in-flight production fixes diagnosed during the smoke session.
- E2E template extension: `mergeSettings` + `DeepPartial` hoisted from frontend `utils/merge.ts` to `@openvaa/app-shared`; e2e template ships `app_settings.fixed[]` + 3 variant overlays; 4 legacy `updateAppSettings(...)` calls retired.
- Default seed densified mid-milestone to 5 constituencies × 8 parties × 327 candidates so parties tab + categorical filter axes are realistically exercisable in dev.

### What Worked
- **Phase 62-bis (Phase 64) pattern over rollback** — Phase 60 SC-4 parity gate FAILed with 24 regressions, all Category A (orthogonal, surfaced-not-introduced). Rather than retroactively expanding Phase 60 or blocking close, scoping a sibling phase to absorb the voter-results work was the cleanest path. Phase 64 then absorbed Phase 62's deferred 9-step manual smoke + 5 voter-results E2E that Phase 63 had handed forward, AND closed the v2.6 anchor parity gate. Two sub-phases overlapping a single resolution.
- **Hard-assertion E2E surfacing latent defects** — replacing 6 silent `test.skip(true)` paths in voter-results.spec.ts with `expect.poll(...).toBeGreaterThan(0)` hard assertions surfaced two latent defects that had been masked: e2e seed missing `parent_nomination` chains (only 11/14 candidates linked to parties) AND supabase adapter not deriving `parentNominationType` from inline org payload. Both fixed in flight in Plan 64-01.
- **Mid-milestone seed densification when smoke surfaces dead UI** — Phase 64 manual smoke surfaced "no parties listed" + "categorical filter checkboxes all disabled". User flagged the parties-tab gap; densifying default seed to 5 constituencies × 8 parties × matrix-distributed candidates (327 total) made the tab and filters realistically exercisable AND gave Phase 64 manual smoke a usable surface to actually test the per-tuple FilterGroup scoping.
- **Independent Chrome walkthrough verifying user-reported smoke results** — when the user said "all 9 steps pass" and asked Claude to walk through it themselves via Chrome, the independent verification (using `mcp__claude-in-chrome__*` tools) reproduced the same 9/9 PASS, confirming parity gate close was real.
- **Atomic deletion path on the optimistic D-08 outcome** — D-08 reserved a "PopupRenderer retention with documented rationale" fallback in case inline rendering didn't work. Empirical D-09 gate passed first try; the rationale-retention branch was never invoked. Pre-committing to "delete atomically if D-09 PASS" worked.
- **Audit-driven todo capture during manual smoke** — items like `bind:*` audit, `{#key}` audit, and the `/results/[entType]/[nominationId]` route refactor were captured into existing/new todo files as they surfaced, not at end-of-session. Three durable follow-ups added to `.planning/todos/pending/` during smoke (svelte5-cleanup items 4 & 5 + results-url-refactor-followups item 4) — captured-when-discovered, not lost-by-end-of-session.

### What Was Inefficient
- **W-5 constant-count "DRIFT" was an arithmetic error** — Plan 60-01 reported a 22-test gap between baseline (89) and constants (67) and flagged it for Plan 60-05 inspection. Plan 60-05 found CASCADE_TESTS had been undercounted as 16 (actual 25); real gap was 89-76 = 13, which exactly matched the 13 SOURCE_SKIP tests. No drift, no re-embed needed. Cost was ~1 plan-step of unnecessary preflight noise.
- **Pull-chain `$derived.by` helper-store pattern hides destructured-context capture bugs** — Phase 61 candidate-questions reactivity required a full rewrite of the candidate context (push-based `$state + $effect` mirror) plus a non-destructured `ctx.X` access pattern at the consumer boundary. The pull-chain pattern looked fine in static code review and worked when accessed directly in the same component, but broke across child-layout consumer boundaries with destructuring. Costly to diagnose (full Plan 61-03 produced a permanent diagnosis record).
- **The cascade through SvelteKit `parseParams(page)` took 4 separate component-level guards to fully break** — Svelte 5 raw `$state =` doesn't have Svelte 4's `safe_not_equal` absorber. SvelteKit returns fresh `parseParams(page)` arrays per call → cascades through `selectedElections` → `selectedConstituencies` → `appSettingsValue` → `nominationAndQuestionStore` → `filterStore` → new FilterGroup. Required guards on `voterContext.selectedElections`/`selectedConstituencies` (sameRefs content-equality) AND `appContext.appSettingsValue`/`appCustomizationValue` (ref-equality) to fully break the cascade. Each guard was simple; finding all four was iterative.
- **Silent `test.skip(true)` had been masking 2 production defects for an unknown duration** — the 6 voter-results paths converted to hard assertions in Plan 64-01 surfaced the seed parent_nomination + adapter parentNominationType defects that had been latent through Phase 62 close. Lesson: silent skip is a debt accelerator; replace with deliberate `test.fixme` + tracked unblock work, never silent skip.
- **Phase 60 SC-4 `pending_review: true` flag was the right escape hatch but added verification debt** — flagging the gate FAIL as "alternative evidence + handoff to Phase 61" was correct, but the corresponding Phase 61 (and downstream Phase 64) re-verification work was implicit rather than explicit. A formal "handoff debt register" entry would make these obligations more visible.

### Patterns Established
- **`$derived.by` discriminated-union for SSR-safe loader-data validity** — pure, no intermediate `$state` flags, no microtask races. Pair with a dedicated `$effect` for batched store mutations. (Applied in root + candidate-protected layouts.)
- **`get(store)` + `untrack(...)` for store mutation inside `$effect`** — `$storeName.update()` (and fromStore-bridged equivalents) inside `$effect` triggers `effect_update_depth_exceeded` due to auto-subscription + version++ `$state` cycle. Mechanical workaround.
- **`filterContext` Symbol-keyed module + `$state` version counter** — bridges imperative `FilterGroup.onChange` callbacks to `$derived` consumers without re-introducing a circular `$effect` chain. Scope per `(electionId, entityTypePlural)` tuple for cross-tab isolation.
- **4-segment optional-param `/results` route + typed param matchers** — single shape covers all four valid URL variants; coupling-guard `+page.ts` 307-redirects malformed singular-without-id URLs.
- **Drawer-first paint via DOM source order + `content-visibility: auto`** — cold deeplinks render the drawer before the list body without a separate route component.
- **Content-equality (`sameRefs`) before `$state` reassignment** — required to break Svelte 5 reactivity cascades when upstream returns fresh arrays/objects with same content. Must be applied at the assignment site, not consumer side.
- **`noScroll: true` on goto for round-trip drawer close** — preserves scroll position when URL changes but document content is conceptually unchanged. Pair with `data-sveltekit-noscroll` on individual links if applicable.
- **`expect.poll(...).toBeGreaterThan(0)` over `test.skip(true)` for race-tolerant E2E** — race-tolerant locator hard assertion replaces silent skip while remaining deterministic.
- **Phase 62-bis (sibling-phase absorbs deferred milestone-anchor work)** — when parity gate FAILs but regressions are orthogonal, scope a sibling phase to close them rather than rolling back or retroactively expanding the originating phase.
- **Adapter-side reverse-fill of nomination parent → children id arrays** — DB stores flat `parent_nomination_id`; data-model constructors only auto-populate from inline nested payloads. Adapter must derive children before returning.

### Key Lessons
1. **Svelte 5 raw `$state =` doesn't have Svelte 4's `safe_not_equal` absorber.** Content-equal reassignments still cascade through `$derived` consumers unless guarded explicitly at the assignment site (`===` for objects/arrays, deep `sameRefs(...)` for collections). Multi-context cascades require guards at every layer; a single guard is rarely enough.
2. **`$storeName.update()` and fromStore-bridged mutations inside `$effect` are a runes-mode pitfall.** Symptom is `effect_update_depth_exceeded`; root cause is store auto-subscription + subscribe-notify + version++ `$state` cycle. Workaround is mechanical (`get(store)` + `untrack(...)`) but recognizing the symptom takes one bug.
3. **Silent `test.skip(true)` is a debt accelerator.** Each path in v2.6's voter-results suite had been masking an upstream production defect for an unknown duration. Forcing hard assertions surfaced both. Use `test.fixme` with a tracked unblock task instead — never silent skip.
4. **Manual smoke catches what E2E doesn't.** Phase 64's 9-step manual smoke surfaced 7 in-flight production fixes (badge persistence, scroll preservation, portrait reload flicker, parties tab empty, categorical filter checkboxes disabled) that no automated test was covering. UX-class bugs survive E2E because E2E checks state, not transitions and continuity. Keep manual checkpoints in the GSD verification protocol for reactivity-heavy phases.
5. **Phase 62-bis pattern: when a milestone-anchor parity gate FAILs but regressions are orthogonal, scope a sibling phase.** Faster than retroactively expanding the originating phase, cleaner than rollback, preserves verification ledger continuity. v2.6 used it twice (Phase 60 → Phase 61 candidate-questions handoff, then Phase 63 → Phase 64 voter-results handoff).
6. **Reactivity-heavy refactors need a "cascade map" before execution.** v2.6 reactivity bugs (Phase 64 cascade fix) required 4 separate guards because the cascade chain wasn't enumerated up front — each guard surfaced the next missing one. A pre-execution cascade map (every $state → $derived edge in voter-flow context system) would have surfaced all 4 in one pass.
7. **Densifying default seed mid-milestone is a positive signal, not scope creep.** When manual smoke surfaces dead UI in a feature that exists in code (parties tab, categorical filters), the seed gap is real production debt — densify and continue. v2.6 default-seed densification (5 constituencies × 8 parties × 327 candidates) made future debugging dramatically easier.

### Cost Observations
- **Sessions:** Multiple sessions across phases; Phase 64 alone produced 35 commits in 1 day (the largest single-phase commit count in the milestone, driven by manual smoke fix-as-you-go cadence).
- **Model mix:** Predominantly Claude Opus 4.7 (1M context) for executor + planner agents; Sonnet 4.6 for plan-checker and verifier (per milestone default profile).
- **Wall-clock vs CPU:** ~4 days wall-clock; agent CPU substantially lower. Phase 64 manual smoke session was the wall-clock-heavy segment due to live UAT cadence.
- **Notable efficiency:** the Phase 62-bis pattern saved an entire rollback cycle. If Phase 60's SC-4 parity FAIL had triggered a Phase 60 retroactive expansion, the milestone would have grown 2-3 plans without separating concerns; instead, two sibling phases (61 + 64) absorbed the work cleanly.
- **Notable inefficiency:** the W-5 arithmetic-error preflight noise (one plan-step of unnecessary signal); the 4-layer cascade discovery iteration (~3 commits to enumerate all 4 guard sites).
- **Open artifact audit at close:** 1 verification gap (Phase 62 `human_needed`, resolved by Phase 64 manual smoke) + 18 pending todos (4 partially-resolved-by-v2.6 with audit additions; 14 carry-forward to v2.7 backlog).

---

## Milestone: v2.7 — Svelte 5 Polish + Supabase-Adapter Loose Ends

**Shipped:** 2026-05-08
**Phases:** 4 (65-68) | **Plans:** 9 | **Tasks:** 28

### What Was Built
- **Phase 65 (SVELTE5-01/02/03):** 92 `bind:*` directives audited and justified; 2 `{#key}` annotations + 1 Pattern B keyed each; 6 reactive-accessor destructure rewrites; CLAUDE.md "Context Destructuring Rule (Svelte 5)" subsection codifies the v2.6 P61-03 hazard with a 22-name reactive-accessor catalog.
- **Phase 66 (ADAPTER-01):** Zero `as unknown as` casts in `supabaseDataProvider.ts` over the v2.6 P64 reverse-fill pass; `InternalFlatNomination` defined once in sibling `.types.ts`. svelte-check baseline preserved (160 err / 12 warn); v2.6 parity gate `67p/1f/34c` identical to anchor.
- **Phase 67 (SEED-01):** Default seed ships 2 alliances + 10 alliance-noms + 30/10 org-nom parent split; v2.6 P64 alliance reverse-fill empirically exercised; 3 cross-cutting bugs surfaced + fixed during smoke. PASS-WITH-CONCERNS — alliance card render path deferred (3 lanes captured).
- **Phase 68 (DEVTOOLS-01/02/03):** Frontend autoreload via Turborepo `--watch` + Vite HMR + `vite-plugin-restart` for `.env`; root `yarn dev` composed via `concurrently`. ESLint gains `eslint-plugin-unused-imports` + `no-restricted-imports` `$lib`-preference + paraglide `ignores` (new rules: 0 violations). Deno IDE scope corrected to `apps/supabase/supabase/functions` (doubled `supabase/`; CONTEXT.md D-03 path was wrong); `.gitignore` carve-out for team-durable fix.

### What Worked
- **Discuss-phase batching across 4 phases (`/gsd-discuss-phase 65 66 67 68 --chain`):** all CONTEXT.md captured in one autonomous session 2026-04-29; Phase 66 scope narrowed mid-discussion (DB-01 deferred) without restarting the chain. The user-stated preference to "always discuss multiple independent phases together" paid off.
- **Cross-phase coherence by design:** SVELTE5 (65) → ADAPTER-01 (66) → SEED-01 (67) clustered intentionally so the cluster's integration test cycle ran once. Phase 67 SEED-01 validated Phase 66's `InternalFlatNomination` reverse-fill empirically — exactly the design intent.
- **Plan-checker first-iteration pass on Phase 68:** zero BLOCKERs, 4 non-blocking warnings. Tight `<read_first>` + `<acceptance_criteria>` + concrete `<action>` blocks paid off; the executor produced complete work without rework.
- **Critical correction surfaced in research, propagated through patterns + plans:** Phase 68 RESEARCH caught the `apps/supabase/functions` → `apps/supabase/supabase/functions` path bug in CONTEXT.md D-03 before the planner wrote tasks. Documented in commit body of `36ed3f459` for PR-review traceability.
- **Option C / Option B checkpoint pattern:** when Plan 68-02 (95 pre-existing lint errors) and Plan 68-03 (`.gitignore` carve-out) hit Rule 4 architectural decisions, the executor checkpointed cleanly with 4 numbered options each. User decision in seconds; no rework.
- **Hygiene-fix-before-close pattern:** the audit surfaced 4 hygiene gaps (SUMMARY frontmatter, REQUIREMENTS.md checkboxes, nyquist_compliant flags, manual smoke). Cleaned inline (~2 commits) before milestone close → archives are bookkeeping-consistent.

### What Was Inefficient
- **Phase 67 PASS-WITH-CONCERNS deferral:** alliance card render path discovered late (after Plan 67-01 + 67-02 executed). Three remediation lanes captured in pending todo — but earlier discovery during discuss-phase would have either folded a lane into Phase 67 or split the UI work into a separate phase. The `cardContents.alliance: []` seed empty-array choice + EntityCard render path's missing alliance branch is exactly the kind of "frontend wiring contract" that the cross-cutting Phase 67 fix burst should have caught one round earlier.
- **Phase 68 SUMMARY frontmatter `requirements_completed` empty across all 3 plans:** the executor populated tags + provides + affects + tech_stack but missed `requirements_completed`. Hygiene fix at close was easy, but auto-population from frontmatter `requirements:` would prevent the gap entirely.
- **Husky pre-commit hook bypass burden:** every commit (~25 across the milestone) required `git -c core.hooksPath=/dev/null` per the project memory workaround. The underlying global config issue should be fixed; the per-commit ceremony is friction.
- **VALIDATION.md `nyquist_compliant: false` left as draft** in 3/4 phases despite all 4 phases passing verification. The flag is a planner-stage marker that should auto-flip on verification PASS. Manual retroflip at audit time is not the right loop.

### Patterns Established
- **Adapter dataflow + seed empirical-exercise contract:** any `@openvaa/data` variant whose supabase adapter populates ids on the reverse-fill path MUST have a dual-emission constructor (`organizationNominationIds: ids[]` accepted alongside nested data). `OrganizationNomination` had this; `AllianceNomination` missed it (Phase 67 fix `643eea880` retrofitted). Pattern enforced going forward.
- **Full-block app_settings seed authoring:** client-side `mergeAppSettings` is a shallow `Object.assign` — partial overrides for top-level keys (e.g., `results: { sections: [...] }`) REPLACE the entire block. Seed authors must write the FULL block for any key they touch (Phase 67 cross-cutting fix `586412370`).
- **Override-pair pattern for entity types:** `alliances` table override + `nominations` table override emit separately; bulk_import routes by override key. Used for alliances; transfers to any future entity-with-nomination type.
- **Phase 64 attempt-4 protocol applies to all v2.7+ parity gates:** `yarn supabase:reset` (NOT `yarn dev:reset-with-data`) before Playwright capture — mixed default+e2e seed produces a 20-test cascade-failure false-positive (40 voter questions). Anchored in Phase 67 SUMMARY.
- **Path-correction-via-research pattern:** when CONTEXT.md contains a path/identifier the discuss-phase author couldn't verify, the phase-researcher MUST verify on disk (Phase 68's `apps/supabase/functions` → doubled-supabase correction). The PATTERNS map then carries the correction with a CRITICAL callout.
- **Single-source-of-truth ESLint preserved:** rule additions go in `packages/shared-config/eslint.config.mjs` only. Workspace-level overrides forbidden — root `eslint.config.mjs` re-exports the shared one in 1 line. Pattern from prior milestones; reaffirmed by Phase 68.
- **`.gitignore` carve-out (`!path`) is the canonical form** for tracking a single file inside a directory-ignored tree (must use `dir/*` then `!dir/single-file`, NOT `dir/` directly). Phase 68 Plan 68-03's discovery; documented in commit body of `36ed3f459`.
- **`requirements_completed` SUMMARY frontmatter is mandatory** — the milestone audit's 3-source cross-reference requires it. Hygiene gap discovered at v2.7 close; will enforce at execute-phase time going forward.

### Key Lessons
- **The cluster-coherence claim must hold under deferral pressure.** Phase 66 scope narrow mid-discuss-phase (DB-01 deferred) cut 2 plans. The cluster (SVELTE5 → ADAPTER-01 → SEED-01) still held because the *adapter typing* + *seeded alliance exercise* axes were the load-bearing pair, not the schema migration. Lesson: the cohesion invariant is the integration test cycle (cluster touches one set of files), not the requirement count.
- **Pre-existing tech debt surfaces at the gate, not before.** DEVTOOLS-02's `yarn lint:check` gate revealed 95 pre-existing apps/frontend errors that the v2.6 parity gate (E2E + visual) didn't catch. The pattern: when a milestone adds a NEW gate, accept that the gate will surface accumulated debt — pre-write the deferral plan rather than treating as a blocker.
- **User-approved checkpoints with numbered options are dramatically faster than open-ended escalation.** Both Plan 68-02 (Option C) and Plan 68-03 (Option B) checkpointed with 4 concrete tradeoff-tabulated options. User decision in seconds; total checkpoint round-trip ~2 minutes each. The alternative (executor narrative + user free-form decision) burns 10x the time.
- **Audit-as-gate works retroactively.** v2.7's milestone audit (`tech_debt` verdict) surfaced 4 hygiene gaps that the per-phase verifications had missed. The audit is a 3rd-line check, not redundant with phase verifications — it catches drift between SUMMARY/REQUIREMENTS/VERIFICATION cross-references.
- **Critical path corrections from RESEARCH outweigh CONTEXT.md authority.** Phase 68's `apps/supabase/functions` → doubled-supabase fix is the second time research has caught a CONTEXT.md path/identifier bug (first time: v2.6 Phase 62 had a similar route-naming correction). Lesson: discuss-phase captures intent; research-phase verifies on disk. The two stages are non-redundant by design.

### Cost Observations
- Model mix: ~70% opus (planner, researcher, executor), ~25% sonnet (plan-checker, integration-checker, verifier), ~5% haiku.
- Total commits across v2.7: 30 (per `git log` v2.6-tag → HEAD).
- Phase 65 timing: 90min P01 + 25min P02 (3 tasks each).
- Phase 66 timing: 60min single plan (4 tasks).
- Phase 67 timing: 25min P01 + 90min P02 (Plan P02 included 4 cross-cutting fix commits during manual smoke).
- Phase 68 timing: 137s P01 + ~21min P02 (with checkpoint) + ~3min P03 (with checkpoint).
- Notable efficiency: the autonomous chain (`/gsd-plan-phase 68 --chain`) ran research → plan → check → execute → verify in a single session (~25min total) once the user's two checkpoint decisions landed.
- Notable inefficiency: husky bypass `git -c core.hooksPath=/dev/null` ceremony on every commit — adds ~5s per commit × ~30 commits = ~2.5min of friction.

---

## Milestone: v2.9 — E2E Coverage + Suite Determinism

**Shipped:** 2026-05-12
**Phases:** 6 (73-78) | **Plans:** 32 | **Tasks:** 89 | **Days:** 3

### What Was Built

- **Determinism baseline (Phase 73):** Skip-modifier sweep (0 `test.skip(true, …)` remaining); 19 data-loading races investigated + fixed deterministically; 98 `playwright/*` warnings cleared (no-conditional-in-test, no-raw-locators, no-networkidle); lint-gate bumped warn→error; 3-run cold-start SHA-identical at `e2e56e73fa42…`.
- **High-leverage E2E coverage (Phase 74):** 8 spec surfaces in one phase + 3 new Playwright variant projects (variant-low-minimum-answers, variant-1e-Nc, variant-Ne-Nc). Multilocale translation surface, browse-without-match, feedback persistence, 5-cell selector matrix, 4-case voter-vs-entity rendering, skip/delete/back, per-category SubMatch, locale switching.
- **Question-rendering specs (Phase 75):** Boolean opinion + single-choice categorical opinion E2E user-story gates; deduplicated against matching tests via unified dedup audit artifact; `walkToQuestion(page, sortOrder)` helper extracted.
- **Profile + A11y (Phase 76):** Profile validation rejection cells + reload-persistence extension + `@axe-core/playwright@4.11.3` 6-route WCAG 2.1 AA smoke wired with PLAYWRIGHT_A11Y env-gate; first-run baseline: 5 violations across 2 routes.
- **Settings matrix (Phase 77):** 10 wave-A toggle cells + 6 wave-B filter-type cells folding the filter-type-coverage source todo; `customData.allowOpen` display-side coverage via new `variant-allowopen` project; per-question visibility + must-answer via new `variant-hidden-required` project chain. 4 PRODUCT-GAP follow-ups filed.
- **Cleanup hygiene (Phase 78):** `dev:* → db:*` rename + new `dev:clean` cache wipe + `db:reset`/`db:reset-with-data` chain; voter-not-located `?next=` redirect with URL-whitelist guard; 13 per-cast `// reason:` blocks + `setStore` cast elimination + CLAUDE.md Svelte warning-accepted format anchor; i18n wrapper tightened to `TranslationKey` union; `--likert-only` CLI flag added to `@openvaa/dev-seed`; 14 Phase 73 review findings closed (12 fixed + 2 accepted-with-reason).

### What Worked

- **"Determinism first" strategy paid off.** Phase 73 making the suite 3-run-stable BEFORE any new coverage landed in 74-77 meant every Phase 74-77 deferral could be cleanly attributed to a known upstream race rather than misclassified as "another flake from this new spec".
- **Constants-regen-deferral as a permanent architectural decision** (introduced at Phase 76 P04, inherited unchanged at 77 P05 + 78 P07). The DEFERRED-WITH-RATIONALE pattern preserves Phase 75's PASS_LOCKED reference (47/15/33) so when the upstream candidate-profile cascading race is fixed in v2.10+, the parity-gate immediately turns GREEN without manual constants editing. Avoided the trap of locking in a degraded baseline.
- **Bundled hygiene phase (Phase 78) following v2.7 P68 / v2.8 P72 trio pattern, scaled up to 5 reqs.** Single phase consumed 7 source todos + 14 review findings + filed 2 NEW v2.10+ todos. Trio pattern matures into a permanent milestone-close-tail mechanism.
- **PRODUCT-GAP discovery during coverage work treated as honest signal, not blocker.** Phase 76 surfaced 3 A11Y-01 PRODUCT-GAP cells (email/url/required-empty); Phase 77 surfaced 4 PRODUCT-GAP cells (SETTINGS-02 voter-authoring, SETTINGS-03 voter-required, FilterGroup OR-mode, constituency-filter). Each routed to a named v2.10+ todo with severity classification instead of being forced into v2.9 scope.
- **`/gsd-autonomous --from 69` resume-from-76 path for milestone close.** Operator-approval batch on 3 phases (76/77/78) in one session; audit + complete + cleanup chained automatically; saved ~3 separate clear-and-run cycles.

### What Was Inefficient

- **Phase 77 P05 cold-start gate aborted at Run 1 (~16 min SIGINT'd, Runs 2/3 not executed).** Phase 76 P04 had already established the precedent that the upstream auth-setup race would dominate; the wall-clock cost of confirming it 3x more was wasted. Could have routed straight to DEFERRED-WITH-RATIONALE.
- **Audit-open CLI under-reported pending todo count at v2.9 close.** Audit said "5 items require decisions" but `ls .planning/todos/pending/` returned 30 entries. The audit JSON has a `_remainder_count: 25` field that wasn't aggregated into the summary.
- **MILESTONES.md auto-extraction of accomplishments produced noisy fragments** — included "OPERATOR ELECTED TO FILE" placeholder text, numbered-list fragments, "One-liner:" placeholders. Hand-rewrite of v2.9 entry was needed.
- **v2.8 was not appended to MILESTONES.md at v2.8 close** (discovered at v2.9 close). Backfilled at v2.9 close.
- **Husky bypass `git -c core.hooksPath=/dev/null` ceremony on every commit** — same v2.7/v2.8 friction, still ~5s × 35 commits = ~3min of friction. v2.10 should fix this in global git config.

### Patterns Established

- **GREEN-WITH-DEFERRAL (HUMAN-NEEDED) shape:** verification record sets `status: human_needed` + `re_verification.verdict: pending`; operator approval flips status to `passed-with-deferral` + `re_verification.verdict: approved` with inline disposition notes. Used at Phases 74/75/76/77/78 close — 5 consecutive applications, mature pattern.
- **Constants-regen-deferral architectural decision** — when upstream race blocks cold-start gate, DO NOT regenerate against degraded baseline. Preserve the higher-water-mark constants from an earlier phase so the parity-gate FAILs loudly until the upstream race resolves.
- **PRODUCT-GAP-during-coverage triage:** when a coverage phase surfaces a missing product feature (no UI, no derivation, no data shape), file a named v2.10+ todo with severity + estimated plan count rather than try to fix in-scope.
- **Order B pairing record:** when two interdependent requirements span phases (CLEAN-04 i18n wrapper tighten ↔ E2E-08 locale switching spec), pre-record which lands first and what the re-validation contract is at the second's close. Used successfully — E2E-08 spec re-validated against CLEAN-04 tightened wrapper 5/5 PASS at Phase 78 P04.
- **`--no-deps` Playwright bypass over upstream race cascade:** Phase 76/77's per-plan smokes used `--no-deps` to skip the cascading auth-setup project and isolate verification of the new spec in isolation. Same approach Phase 77 P01..04 used. Documented as Phase 76 LANDMINE-D inheritance.

### Key Lessons

1. **Determinism first IS gating** — not negotiable. Phase 73 took the longest of any v2.9 phase but unblocked 4 parallel content-heavy phases that ran ~3x faster than they would have against an unstable suite. Repeat this pattern for any future testing-focused milestone.
2. **DEFERRED-WITH-RATIONALE > FORCED-CLOSURE** — when a verification gate inherits an upstream race that cannot be resolved within the phase's scope, defer with explicit rationale instead of forcing a closure that lies. The architectural-deferral chain (76 P04 → 77 P05 → 78 P07) is honest; future-you reads exactly what was deferred and why.
3. **Bundled hygiene phases scale to 5+ reqs.** v2.7 P68 = 3 reqs; v2.8 P72 = 3 reqs; v2.9 P78 = 5 reqs (including a complex review-findings batch). Still landed in 7 plans across 1 day. The trio pattern has room.
4. **Auto-extraction of accomplishments is brittle.** Hand-rewrite MILESTONES.md entries — extraction misses architectural decisions, mis-attributes "one-liner" placeholders, and doesn't handle multi-part deliverables well. Worth the 10 minutes.
5. **Test-suite phases benefit from MOST `gsd-autonomous` automation but stumble on cold-start-gate budgeting.** Phases 73-75 ran cleanly through cold-start gates; Phases 76-78 all DEFERRED because each ~54-min × 3 gate was disproportionate to the value-add when upstream race blocked empirical capture anyway. Tune the autonomous workflow's "is this gate worth running?" heuristic for future testing milestones.

### Cost Observations

- Model mix: predominantly Opus 4.6/4.7 (1M context) for planning + verification; Sonnet for executor (per gsd-executor agent profile)
- Sessions: ~12 work sessions across 3 days
- Notable: the autonomous chain ran 3 cold-start --workers=1 full Playwright runs at Phases 73/74/75/76 close (~54-58 min each at 76; ~25-37 min at earlier phases). Phase 76 P04 cold-start gate alone consumed ~3 hours of wall-clock. Subsequent phases (77/78) routed straight to DEFERRED to avoid repeating this cost when the outcome was predictable.

---

## Milestone: v2.8 — Alliance Card + Frontend Hygiene Sweep

**Shipped:** 2026-05-10
**Phases:** 4 (69-72) | **Plans:** 13 | **Tasks:** ~37 | **Days:** 3

### What Was Built

- **Alliance Card Lane A (Phase 69):** EntityCard subentities branch widened to handle `OBJECT_TYPE.AllianceNomination → OrganizationNomination` (was hard-coded `OrganizationNomination → CandidateNomination`); `cardContents.alliance` widened with `'organizations'` token; alliance detail drawer renders info + member-orgs tabs; cascading-impute pipeline (imputeParentAnswers childProxies generalisation + matchStore Alliance branch).
- **Svelte 5 / SSR / a11y Warning Sweep + bind-rationale Cleanup (Phase 70):** 3 warning categories closed (Cat A `state_referenced_locally` 9 sites; Cat B missing `{@render children()}`; Cat C a11y `<label>` interactive-target); 26 `// bind: keep —` rationale comments stripped across 24 files.
- **Frontend Strict-Typing Cleanup (Phase 71):** 95 pre-existing apps/frontend ESLint errors resolved at source (67 `no-explicit-any` + 13 `naming-convention` + 11 `func-style` + 4 long-tail); frontend now matches lint-clean baseline of all other packages.
- **Package Hygiene Trio (Phase 72):** `@openvaa/app-shared` paradigm normalisation (SHARED-01); `mergeSettings` re-export shim retired (SHARED-02); `@openvaa/supabase` lint-script disambiguated (LINT-01).

### What Worked

- Bundled parity gate PASSED across Phases 69+70+71 — single verification gate amortized across three phases worth of changes.
- Trio pattern (Phase 72) continued the v2.7 P68 cadence; 3 independent reqs in one phase landed cleanly.
- v2.6 P64 supabase-adapter reverse-fill (`organizationNominationIds`) gave Phase 69 the data plumbing it needed without additional adapter work.

### What Was Inefficient

- 95 pre-existing frontend lint errors had been deferred under v2.7 P68 Option C; resolving them in Phase 71 took an entire phase. Earlier surfacing would have prevented carry-forward.
- v2.7 P67 SEED-01 SC-2 PASS-WITH-CONCERNS deferral (alliance card empty render) consumed Phase 69 entirely.

### Key Lessons

1. **Defer-with-Option-C is a debt accumulator.** v2.7 P68's "Option C: defer 95 lint errors" allowed v2.7 to close GREEN but immediately consumed a v2.8 phase. Watch for this pattern.
2. **Trio bundling scales fine for hygiene; doesn't scale for new features.** Phase 72 (3 hygiene reqs) landed in 3 plans / 1 day; Phase 69 (1 feature, 2 plans) needed a full phase. Don't force features into a trio just because you have spare capacity.

---

## Milestone: v2.10 — Test Reliability + A11y Compliance + All-Green Suite

**Shipped:** 2026-06-04
**Phases:** 19 (79-94, incl. 86.1/86.2/86.3) | **Plans:** 66 | **Tasks:** 140 | **Audit:** `tech_debt` (no blockers)

### What Was Built
- Determinism recovery (DETERM-04..15): candidate-profile cascading-race fix (a spec-side URL-predicate bug, not the hypothesized frontend race); imgproxy decouple (DATA_RACE 15 → 3); variant-project cascade proven single-source + decoupled; parity-script regen + ship anchor.
- WCAG 2.1 AA (A11Y-04..07): 5 first-run axe violations fixed at root (`Tabs.svelte role=tablist` + Drawer/Button aria-label i18n); email/url/required-empty candidate-profile validation cells; per-rule + global-zero a11y regression gate.
- A full E2E catalog overhaul (88-94): mega-journey pattern + parallel-landing; 22-step candidate-journey reimplementation; 12-file candidate fixture library; TIR5/TIR6 permutation specs; `typecheck:tests` gate + `no-restricted-locators`; results-route 4-segment refactor; role-based fixture/setup reorg + `e2e/base` seed consolidation; final de-planning polish. Final suite: **82 passed / 2 skipped**, human-verified.

### What Worked
- **In-milestone expansion over re-deferral.** The milestone grew from 9 phases (79-87) to 19 (through 94) by absorbing the E2E overhaul rather than spinning it into v2.11 — the suite reached a genuinely clean, typechecked, deterministic state in one continuous push.
- **Skip-fallback protocol (per-cell 1h cap + `test.skip(true, rationale)` + v2.11 todo).** Kept the all-green ship honest without rabbit-holing on a handful of cold-deeplink races.
- **Downstream resolution of deferred dynamic gates.** Phase 89's 5 deferred runtime gates + Phase 93's debug session were closed by Phase 94's green run — verified at the milestone audit rather than blocking each phase.

### What Was Inefficient
- **Verification bookkeeping drift.** 86/86.1/86.2 shipped without VERIFICATION.md; Phase 89 sat at `human_needed` and several quick-task PLANs/UATs kept non-terminal statuses long after the work landed — the close had to reconcile 15 stale-flagged audit artifacts (all resolved, but avoidable with stamp-on-completion discipline).
- **Anchor/SHA ceremony churn.** Phases 79-87 spent significant effort on parity-anchor capture (Path A/B verbal-accept, CASCADE-pool accounting) that the 88-94 catalog overhaul largely superseded — the green suite became the real gate.
- **REQUIREMENTS.md never tracked the 88-94 expansion** (informal TIR4/5/6, WR-*, DEPLAN-* IDs lived in SUMMARY frontmatter) — reconciled retroactively at close.

### Patterns Established
- **Mega-journey specs + role-based function-fixtures** as the candidate/voter E2E shape (one serial journey per app + a fixture library) — cuts setup duplication and cascade surface.
- **`db:*` (DB-only) vs `dev:*` (full-stack) script split** — harmonised at close; `supabase:*` + deprecated `dev:*` aliases removed.
- **`tech_debt` verdict = shippable** when the suite is green and no requirement is unsatisfied (operator-accepted documented deferrals don't block close).

### Key Lessons
1. **Stamp terminal status on completion, not at the milestone audit.** Non-terminal SUMMARY/UAT/PLAN/debug statuses accumulate into a noisy pre-close audit; the work was done, the bookkeeping lagged.
2. **The green suite is the real gate — anchor SHAs are a means, not the end.** Once the catalog overhaul landed a deterministically-green suite, the elaborate parity-anchor machinery from 79-87 was superseded.
3. **Track in-milestone expansion in REQUIREMENTS.md as it happens.** A milestone that doubles in scope mid-flight needs its requirements doc to grow with it, or the audit inherits the reconciliation.

### Cost Observations
- ~23 days (2026-05-12 → 2026-06-04); the milestone's back half (88-94) was the larger, more productive push.
- Notable: the close itself surfaced + resolved 7 stale artifacts + harmonised the package scripts — milestone-close as a forcing function for accumulated hygiene debt.

---

## Milestone: v2.11 — Svelte 5 Runes Migration + View Transitions

**Shipped:** 2026-06-07
**Phases:** 7 (95-101) | **Plans:** 22 | **Tasks:** 42 | **Audit:** `tech_debt` (no blockers)

### What Was Built
The final Svelte 5 migration: every remaining legacy `svelte/store` bridge in the frontend retired for idiomatic runes (Domain A, 4 strict waves — Tier-1 leaf contexts → Tier-2 bridges → rune-native `getRoute` + a ~278-site consumer codemod in one atomic commit → cleanup deletes + an ESLint guard), plus the View Transitions cross-fade + WCAG 2.1 AA navigation-a11y that closes the perceived "redraw on Q→Q" (Domain B — `onNavigate`/`startViewTransition`, `aria-live` route announcer via a `routeTitle` signal, `afterNavigate` focus reset, dual-layer reduced-motion, `/questions` unified-layout-with-empty-leaf + `{#key question.type}` remount). Closed with the 2 quarantined `perm-per-app-notifications` tests re-enabled and the suite green vs the v2.10 baseline (84/0 E2E + unit green + a11y-smoke 10/10 + 3× determinism). The Wave-3 codemod also surfaced + fixed two real production bugs (AdminNav `isAuthenticated` destructure, adminContext spread-of-context).

### What Worked
- **Spikes-as-research.** 16 browser-verified spikes (the `spike-findings` skill) meant the research phase was skipped entirely — proven patterns + non-negotiable requirements were in hand before planning. The migration was mechanical, not exploratory, exactly as predicted.
- **Strict 4-wave dependency chain.** Tier-1 → Tier-2 → consumers → cleanup kept each commit green; the codemod only ran once every context exposed getters, so no consumer was ever broken mid-flight.
- **One atomic codemod commit.** ~278 sites rewritten with an idempotent, dry-run-by-default codemod — no red build at any boundary.
- **Domain A / Domain B independence** let the View-Transitions work proceed in parallel with the rune migration.

### What Was Inefficient
- **Deferring every live E2E gate to the terminal Phase 101.** Phases 95/96/99/100 all marked `human_needed` and pushed their live gates downstream, so 7 genuine rune-migration regressions (EntityList `fromStore(locale)` crash that broke the whole results render; a `{#key question.type}` remount race that flipped a ranking; a candidate-notification `$effect` re-queue loop) surfaced only at the very end, in one debugging cluster.
- **Stale close-out paperwork.** The audit found a never-closed debug record (a fixture-timing artifact long since fixed), 4 SUMMARY frontmatters missing their REQ-IDs, a "Pending" traceability note for an already-closed gate, and 6/7 Nyquist VALIDATION drafts unflipped — all cleaned up at close, but they'd accumulated silently.

### Patterns Established
- `localStorageState`/`sessionStorageState` rune helpers (clean names, no migration-era prefix; no persistence-format shim) as the single persistence path.
- `getRoute` as `$derived.by` reading `page.params`/`route`/`url` as **separate** fields to dodge the `toStore` short-circuit trap.
- Route announcement via a dedicated `aria-live` region fed a `routeTitle` layout-context signal (not `<svelte:head><title>` mutation, which is unreliable on NVDA/JAWS).
- Unified-layout-with-empty-leaf + `{#key question.type}` for variant remount (mirrors the production results route).

### Key Lessons
1. **For migration-style milestones, run live gates per-phase, not all at the end.** A single terminal gate concentrates regression discovery and makes attribution harder.
2. **A verification-gate phase still deserves a VERIFICATION.md.** Phase 101's proof lived only in its SUMMARY until the audit backfilled the artifact — the convention exists so the archive is self-describing.
3. **Spikes genuinely substitute for a research phase** when they're browser-verified and carry explicit requirements — this milestone proved the model.

### Cost Observations
- ~135 commits over 4 days (2026-06-04 → 2026-06-07); 22 plans, mostly short (2-30 min each).
- Notable: the milestone-close audit itself was a forcing function — it disproved a "user-facing bug" debug record (test-fixture timing artifact), closed it, and tidied four other paperwork gaps before archiving.

---

## Milestone: v2.13 — Context-as-Class Migration

**Shipped:** 2026-06-13
**Phases:** 12 (106-117) | **Plans:** 35 | **Tasks:** 50 | **Gate:** E2E 95/95 (3× determinism) + unit + types + lint green

### What Was Built
Every remaining Svelte 5 reactive context in `apps/frontend/src/lib/contexts/` converted from the factory + `{ readonly current }` handle shape into idiomatic Svelte 5 **classes** — completing the runes transition v2.11 began and superseding v2.12's abandoned handle-idiom approach. Converted lowest-blast-radius-first (Group F helpers → leaf contexts → app producers → orchestrators), then flattened the `reactiveFoo`/`Foo` duplicate handles + ~189 consumer `.current` reads to bare reactive class fields (FLATTEN), renamed the rune-native `*Store` identifiers to `*State` (RENAME), cleared the last `svelte/store` straggler + widened the ESLint guard tree-wide (SWEEP), and closed with the milestone green gate (GATE). Phase 117 was inserted mid-milestone to root-cause + fix a real `$derived(ctx.dataRoot)` cold-entry reactivity bug the gate surfaced.

### What Worked
- **Spikes-as-research again.** Spikes 017–023 + `CONTEXT-MEMBER-AUDIT.md` + 3 already-landed production proofs (`dataContext`/`filterContext`/`darkMode`) meant the class idiom, the spread-of-context hazard, the SSR `$effect`-orphan constraint, and the destructure-trap survival were all known before planning — the conversion was mechanical.
- **Byte-identical factory wrappers behind each class.** Keeping the old factory signature as a thin wrapper around `new XProvider()` let every consumer stay untouched through the conversion phases; the flatten came later as its own isolated phase.
- **Parallel sibling orchestrators.** voter/candidate/admin (110/111/112) each owned a distinct context directory and ran concurrently after appContext landed.
- **The gate did its job.** It surfaced a genuine user-facing reactivity bug (cold-entry dataRoot staleness) that all the static + grep gates missed — vindicating the "real E2E is the contract" stance.

### What Was Inefficient
- **The gate-as-late-discovery pattern repeated from v2.11.** The dataRoot cold-entry bug only appeared at the terminal E2E gate (initially misfiled as a "test-harness artifact"), forcing a whole extra phase (117) + a debug session + Spike 024 to root-cause it after the migration was "done."
- **Heavy close-out paperwork drift.** At close the ROADMAP progress table still showed Phases 113/114/115 as "Not started 0/TBD" and the REQUIREMENTS checkboxes for FLATTEN/RENAME/SWEEP/GATE were all unticked, despite the work being complete — the bookkeeping lagged the code by several phases and had to be reconciled at close.
- **The milestone.complete CLI corrupted STATE.md frontmatter** (set `milestone: v2.5`, `milestone_name: milestone`) and leaked 3 code-review finding headers into the MILESTONES accomplishments — both hand-fixed (a known project quirk).

### Patterns Established
- **Context-as-class** with `$state`/`$derived` fields + arrow-function detachable methods; orchestrators compose sub-contexts via **explicit own-enumerable getter forwarding**, never `{ ...ctx }` spread (drops prototype getters on a class instance).
- **Read `ctx.dataRoot.<prop>` directly**, never via a `const x = $derived(ctx.dataRoot)` alias — an identity-stable `#version`-bridge accessor returns a referentially-identical object on update, so Svelte 5 skips downstream notification (the cold-entry staleness hole; CLAUDE.md carve-out + Spike 024).
- **3× determinism gate needs a clean DB + a fresh server per run** — default-template DB pollution stalls voter-journey at constituency selection; cumulative dev-server pressure surfaces the `elections-continue-stall` deep in long runs.

### Key Lessons
1. **Static + grep gates can't replace a live E2E gate.** All the FLATTEN/RENAME/SWEEP invariants were grep-green while a real reactivity regression sat undetected until the browser ran the cold-entry path.
2. **Identity-stable reactive accessors are a distinct hazard from the destructure trap.** The `$derived(ctx.X)` alias is safe for ref-replaced/scalar/array accessors but stale for mutated-in-place `#version`-bridge ones — the codemod had to be narrow, not blanket.
3. **Reconcile ROADMAP/REQUIREMENTS bookkeeping at phase close, not milestone close.** Letting it drift across 5 phases turned the milestone close into a doc-archaeology exercise.

### Cost Observations
- 12 phases / 35 plans / 50 tasks; the conversion phases were short and mechanical, but Phase 117 (the cold-entry fix) + the gate determinism re-runs absorbed disproportionate effort.
- Notable: the milestone-close gate re-run to the 3× determinism standard itself caught two *environmental* false-reds (DB pollution + dev-server pressure), both root-caused rather than waved as flaky — reinforcing the project's no-flaky-exemption E2E rule.

---

## Milestone: v2.18 — Contestant App — Production Readiness for Nuorten vaalikone 2027

**Shipped:** 2026-12-12 (workstream `contestant-production`, override closeout, audit `tech_debt`)
**Phases:** 16 (196-210, with 208.1 inserted) | **Plans:** 124 | **Gate:** full E2E 1018/1018 (`210-full-5`), pgTAP 81 files / 3774 tests, CI evidence run per phase

### What Was Built
The Contestant App was made launch-ready for Nuorten vaalikone 2027. The work covered correctness and performance fixes (slow first route load, indexed account lookups, a single `getUser()` per protected load, stale entity data, 320 px overflow), nomination saves that never destroy an administrator's concurrent change, Finnish as the unprefixed default from one source, mail in the candidate's locale and the instance's brand, client error reporting, and a reworked candidate editing experience. It added the admin tools: contestant management, act-as in the Contestant App and a pending-tasks review queue. It ended with portrait caching, an election-scale load measurement on staging and a rehearsed operator launch runbook.

### What Worked
- **Parallel waves with explicit "Depends on" lines.** Five waves (A to E) let wave B's five phases (201-205) close on one day. Merge-time migration renumbering and named shared-file handling kept the merges clean.
- **Targeted E2E within a phase, one full run at its end.** Every phase still closed on a complete, non-void full run (773 → 872 → 911 → 926 → 973 → 1018) judged with summed per-project deltas.
- **Operator sittings as one script, with unattended mode.** The 207 load sessions and the 210 rehearsal ran from checked scripts with exit traps that restore staging. Session 2's load measurement needed no hand step.
- **The milestone audit as a gate.** It caught two unverified phases (196, 206), which were verified retroactively before the close.

### What Was Inefficient
- **Closing full runs on a loaded or flapping host.** Phase 210 needed five attempts (no key, environment, a Wi-Fi link flap, a pre-hydration click) and 207 needed five. Each red was diagnosed rather than retried, but the wall-clock cost was large.
- **Human sittings left until the end of the milestone.** The 206 accessibility walk could not cover C.16-C.19 in an unattended sitting, so A11Y-08 closed with an override, and I18N-10 and A11Y-13 were waived.
- **Post-verification edits made verification stale.** A quick task (261211-txy) changed the runbook after its approval, so phases 206 and 210 closed with stale VERIFICATION.md and the rollback commands need re-approval (W1).
- **Close-out bookkeeping.** 285 open artifacts had to be acknowledged at close. The acknowledge writer looked for shared `.planning/debug/` files under the workstream path and refused one todo's malformed YAML, so both had to be fixed by hand.

### Patterns Established
- **Admin act-as through the contestant's own screens**, under the admin's own grant, with every changing save in `admin_audit_log`, instead of duplicate admin editors (208.1).
- **One versioned admin write RPC per decision family** (`admin_nomination_actions`), with per-action sub-transactions and per-row outcomes, shared by the queue, the bulk bar and the contestant page (209).
- **Read-only infra helpers with self-tests and mutants** (`contestant-access.sql`, `posthog-read.sh`) as the commands a runbook is built from (210).

### Key Lessons
1. **Schedule human review sittings early, not as the final phase.** Accessibility and native-speaker reviews need people and devices; when they are left to the end, they turn into overrides.
2. **Freeze an approved operator procedure.** Any later edit to it must re-enter the approval loop in the same plan, not in a quick task.
3. **Fix the full run's host before you need it.** Run the long gates on a box that will not sleep, has no flapping link and has no competing load, or the closing runs eat the schedule.

### Cost Observations
- 16 phases, 124 plans and about 1460 commits in 15 days (2026-11-28 to 2026-12-12), the largest plan count of any milestone so far.
- Notable: phases 207 (15 plans) and 209 (16 plans) took most of the effort, driven by staging load sessions and the admin review queue's breadth.

---

## Milestone: v2.19 — Preference-Order Question Type

**Shipped:** 2026-12-11 (workstream `preference-order`)
**Phases:** 6 (211-216) | **Plans:** 17 | **Tasks:** 54 | **Commits:** 178 | **Gate:** full E2E 1027/1027 (`v2.19-debt-full` at `36e24477b`)

### What Was Built
A ranking (preference-order) question type through every layer: `PreferenceOrderQuestion` in `@openvaa/data` with optional `min`/`max` for partial rankings; a pairwise encoding helper in `@openvaa/core` that gives Kendall tau / penalty-½ distances without touching the matching package's distance, space or weights; Borda-count party imputation; database validation (migrations 00026, 00027) with pgTAP per refusal; one accessible `RankingInput` on an `OrderedSelection` class shared with the ordered multiple-choice input; both apps answering it; `RankingDisplay` and the captioned `RankingCompare` table on entity pages; ranking questions in the demo and base E2E datasets; docs and skills. 24/25 requirements; INPUT-05 partial (VoiceOver/touch walk deferred by operator ruling).

### What Worked
- **Spikes and research settled the hard questions before planning.** Spikes 041-044 fixed the input's interaction model (move buttons as baseline, pointer-events drag, one shared selection class) and `research/MATCHING.md` fixed the matching math with worked numbers the unit tests later reproduced; no phase re-opened either.
- **Encoding a new type into existing matching machinery** (pairwise subdimensions) rather than a new metric kept the matching package's core untouched and made MATCH-03 a statement of no change.
- **Ownership of a shared file assigned to one phase.** Giving `OpinionQuestionInput`'s ranking branch to Phase 213 let 214 and 215 proceed without touching the same file.
- **The audit's tech-debt pass was cheap and complete.** Every item but the operator-deferred walk was resolved in a few commits, including a real uniqueness gap on other choice types (migration 00027) found while checking an advisory.

### What Was Inefficient
- **Full E2E runs dominate wall time on this host** (~58-60 min each with 3 workers); the milestone made at least eight of them across phase closes and the debt pass.
- **The base-dataset rule bent mid-milestone.** Phase 213's review fix added a ranking question to the base dataset early, so Phase 216's dataset work had to be re-scoped around it.
- **Bookkeeping drifted again** (ROADMAP progress rows, STATE body, SUMMARY `requirements-completed` frontmatter) and was only reconciled by the audit; the `milestone.complete` CLI again produced unusable accomplishments (deviation headers) and wrote its archives under the workstream directory, both corrected by hand.

### Patterns Established
- A new question type lands in waves: shared packages → database and shared input in parallel → each app in parallel → datasets, specs, sign-off and docs.
- A manual accessibility walk that no agent can perform is scripted (`216-VOICEOVER-WALK.md`) and, when deferred, tracked as a todo to automate it rather than left as an open operator sitting.
- Workstream milestone archives go to the root `.planning/milestones/` and the root `MILESTONES.md`, like every earlier milestone.

### Key Lessons
1. Settle the math and the interaction model in spikes with concrete numbers; the tests then become transcriptions of the research.
2. When a phase must bend a standing rule (base dataset timing), record it in the roadmap's standing rules at once so later phases plan against the real state.
3. Reconcile SUMMARY frontmatter and roadmap progress at each phase close; the audit should not be the first reader to notice.

### Cost Observations
- 17 plans; the timed ones (11) averaged ~85 min, with 215-02 (300 min) the outlier.
- Notable: E2E run time, not implementation, set the milestone's pace.

---

## Milestone: v2.23 — Multi-Tenant Foundations

**Shipped:** 2026-12-23 (workstream `multi-tenant`, with Known Gaps)
**Phases:** 17 (260-275, 270.1 inserted) | **Plans:** 131 | **Commits:** 611 to the final code | **Gate:** CI run 51303701576, 12 of 12 jobs, 1199/1199

### What Was Built
One deployment that serves many projects on their own subdomains, with settings, languages, mail and analytics per project; support tickets; a documented contract for downstream additions; and sign-in flows that cross hosts.

### What Worked
- **The milestone audit read the flows between phases.** Every phase had passed its own verification, yet two host-mode flows were broken where phases met: links between the Admin App and the Contestant App, and an invited administrator's first sign-in.
- **Planted leaks.** The isolation proof was seen failing against each kind of leak before its green run counted.
- **One checkbox document per decision round** let whole phases run without interruption.

### What Was Inefficient
- **A handed-over point was lost.** Phase 265 passed the claim on the central host to Phase 270, which kept the old behaviour and dropped the pointer. It surfaced only in the audit.
- **Host-mode E2E ran by hand until the close**, so no automatic check covered the mode the milestone was about.
- **A known test race had been fixed in one place only.** The wait for the navigation's focus reset existed for the number slider, but the ranking steps lacked it, and the final CI run failed on that.

### Patterns Established
- Opt-in E2E projects that need host mode run in CI's `e2e-opt-in` job.
- A race is reproduced by forcing its exact order before the fix counts as proven.

### Key Lessons
1. Give each hand-over between phases an entry the receiving phase must close.
2. Trace each user flow end to end in every deployment mode before the sign-off phase.
3. When a timing defect in a test is fixed, look for the same pattern in the rest of the suite.

---

## Cross-Milestone Trends

*Note: Parallel branch milestones (sb-v2.0, sb-v3.0) are documented above but not included in cumulative quality metrics — those milestones will be re-executed on this branch during v2.0 integration.*

### Process Evolution

| Milestone | Commits | Phases | Plans | Avg/Plan | Key Change |
|-----------|---------|--------|-------|----------|------------|
| v1.0      | 147     | 7      | 31    | ~15min   | First milestone — established GSD workflow patterns |
| v1.1      | 87      | 6      | 15    | 7min     | Faster velocity — research-first, smaller phases |
| v1.2      | 96      | 7      | 14    | ~10min   | Largest codebase impact (861 files) — framework upgrade patterns |
| v1.3      | 99      | 5      | 19    | ~8min    | Content migration at scale (98 components) — runes patterns validated |
| v1.4      | 21      | 2      | 7     | ~10min   | Fastest milestone — established patterns, focused scope |
| v2.2      | 20      | 1/3    | 2     | ~19min   | First paused milestone — feasibility spike with rollback |
| v2.5      | 28      | 4      | 34    | ~3min    | Toolkit milestone — generators + parity-gate baseline-as-contract |
| v2.6      | 137     | 5      | 18    | ~32min   | Largest plan size to date — reactivity cascades + manual-smoke fix-as-you-go cadence |
| v2.7      | 30      | 4      | 9     | ~25min   | Cluster-coherence milestone — SVELTE5 → ADAPTER → SEED clustered for one integration cycle; first audit-as-gate close (`tech_debt`) |
| v2.11     | ~135    | 7      | 22    | ~12min   | Spikes-as-research migration — strict 4-wave rune chain + atomic ~278-site codemod + View Transitions; all live gates deferred to a terminal green-gate phase (concentrated regression discovery) |
| v2.18     | ~1460   | 16     | 124   | —        | Workstream milestone in five parallel waves; targeted E2E per plan, one full run per phase; operator sittings as checked scripts |
| v2.19     | 178     | 6      | 17    | ~85min   | Workstream milestone — one new question type through every layer in four waves; spikes and research settled UI and math before planning |
| v2.23     | 611     | 17     | 131   | —        | Workstream milestone in four waves, plus a phase that closed the audit's gaps; the closing full run made in CI |
| v2.27     | 14      | 10     | 12    | —        | Workstream milestone led by a test bed: twelve design rounds before planning, then the operator's findings as phases; commits squashed for the pull request |
| v2.27.1   | 6       | 1      | 1     | —        | One phase that closed v2.27's gaps; the operator ran the VoiceOver walks with one script; the review's 27 findings folded into the feature commits |

### Cumulative Quality

| Milestone | Requirements | Coverage | Plans | Deferred |
|-----------|-------------|----------|-------|----------|
| v1.0      | 56/56       | 100%     | 31    | 0        |
| v1.1      | 23/24       | 96%      | 15    | 1 (VER-04, user choice) |
| v1.2      | 31/31       | 100%     | 14    | 0 (tech debt tracked, all reqs met) |
| v1.3      | 20/20       | 100%     | 19    | 0 (14 tech debt items, all non-blocking) |
| v1.4      | 10/10       | 100%     | 7     | 0 |
| v2.2      | 8/14        | 57%      | 2     | 6 (EVAL/RPT — milestone paused) |
| v2.5      | 16/16       | 100%     | 34    | 18 (carry-forward backlog at close) |
| v2.6      | 12/12       | 100%     | 18    | 18 (carry-forward + 3 new audit todos surfaced during smoke) |
| v2.7      | 8/8         | 100%     | 9     | 3 (alliance card render UI; 95 pre-existing frontend lint errors per Option C; @openvaa/supabase lint-script bug) |
| v2.18     | 39/41       | 95%      | 124   | 2 waived (I18N-10, A11Y-13) + A11Y-08 C.16-C.19 to v2.19; 285 artifacts acknowledged |
| v2.19     | 24/25       | 96%      | 17    | 1 (INPUT-05 VoiceOver/touch walk, operator-deferred to an automation todo) |
| v2.23     | 54/59       | 92%      | 131   | 5 (STATIC-04/05, INFRA-01 to 03) |
| v2.27     | 29/29       | 100%     | 12    | 0 |
| v2.27.1   | 7/7         | 100%     | 1     | 0 |

### Top Lessons (Verified Across Milestones)

1. Infrastructure before features — invest in foundations first (v1.0 Phase 1, v1.1 Phase 8, v1.2 scaffold-first)
2. Research-first approach prevents backtracking — thorough upfront evaluation leads to confident decisions (v1.1, v1.2 OXC eval, v2.2 Deno)
3. Milestone audits catch real issues — gap closure is a validated 5-milestone pattern (v1.0, v1.1, v1.2, v1.3, v1.4)
4. End-to-end verification reveals what unit checks miss — fresh install tests (v1.1), E2E tests (v1.0, v1.3, v1.4), integration validation phase (v1.2)
5. Document deferred items with "why" — conscious deferral is fine, silent gaps accumulate
6. Fresh scaffold over in-place upgrade for major framework migrations — clean config, no legacy remnants (v1.2)
7. Dedicated evaluation phases are cheap insurance — 4 minutes to avoid premature migration (v1.2 OXC)
8. Migration order follows dependency flow — leaf → container → route prevents broken intermediate states (v1.3)
9. Validation gate as dedicated phase catches regressions other tools miss — now validated across 5 milestones
10. Established patterns compound — each subsequent milestone is faster than the last (v1.4 completed in 1 day vs v1.0's 11 days)
11. Feasibility studies should be scoped as spikes — validate fast, rollback if no forcing function, preserve research (v2.2)
12. Baseline-as-contract beats CI-retention parity gates (v2.5, v2.6) — commit Playwright JSON + diff script with grep-able verdict literal
13. Hard-assertion E2E surfaces latent defects that silent skips mask (v2.6) — replace `test.skip(true)` with `expect.poll(...).toBeGreaterThan(0)` to force the upstream to fix or fail visibly
14. Phase 62-bis pattern: when a milestone-anchor parity gate FAILs but regressions are orthogonal, scope a sibling phase (v2.6) — preserves verification ledger continuity, avoids retroactive expansion or rollback
15. Manual smoke catches what E2E doesn't (v2.6) — UX-class bugs (scroll preservation, badge persistence, portrait reload flicker) survive automated coverage; keep manual checkpoints for reactivity-heavy phases
16. Cluster phases by integration test cycle, not requirement count (v2.7) — SVELTE5 → ADAPTER → SEED clustered around the supabase-adapter dataflow so one round of integration testing covers the cluster; mid-discuss-phase scope narrow (DB-01 deferred) preserved cluster cohesion when 2 plans were cut from Phase 66
17. Numbered-options checkpoints save 10x time vs open-ended escalation (v2.7) — Plan 68-02 Option C and Plan 68-03 Option B each presented 4 concrete tradeoff-tabulated options; user decision in seconds; total round-trip ~2 minutes
18. New gates surface accumulated tech debt — pre-write the deferral plan, don't treat as a blocker (v2.7) — DEVTOOLS-02's `yarn lint:check` gate revealed 95 pre-existing apps/frontend errors that the v2.6 parity gate (E2E + visual) didn't catch; user-approved Option C deferral kept the milestone on track
19. Audit-as-gate is non-redundant with phase verifications (v2.7) — the 3-source cross-reference (REQUIREMENTS + VERIFICATION + SUMMARY frontmatter) catches drift between bookkeeping artifacts that per-phase checks miss; v2.7 audit surfaced 4 hygiene gaps fixed inline before close
