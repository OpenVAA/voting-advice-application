# Spike Manifest

## Ideas

### svelte5-runes-migration

Convert OpenVAA's legacy `svelte/store` bridges in `apps/frontend/src/lib/contexts/` (currently hybrid: `$state` internally, wrapped in `toStore()` / `writable()` for `$store.X` template auto-subscribe and `get(store)` imperative reads) into **fully idiomatic Svelte 5** — pure runes (`$state`, `$derived`, `$effect`), getter-based context exposure, no `svelte/store` import. Build a temporary `/runes-test` route that exercises both contexts end-to-end against the real Supabase backend without touching production code paths.

#### Requirements

Established constraints from the user. Non-negotiable for the real migration.

- **No `svelte/store` imports in migrated contexts** — no `writable`, `readable`, `derived`, `toStore`, `fromStore`, `get`.
- **No `$store.X` template auto-subscribe** in consumers — template reads via `ctx.current.X` or local `$derived` alias.
- **No `get(store)` imperative reads** in producers — write-side mutation idiom must avoid both the bridge AND the infinite-loop trap that currently requires `get()`.
- **Spike is non-invasive** — parallel rune contexts shadowing the real ones; no production-code mutation. Temp `/runes-test` route only.
- **appSettings merge semantics preserved** — effective settings = merge(staticSettings, dynamicSettings, page.data.appSettingsData), reactive on the third input.
- **dataRoot sequential-population semantics preserved** — `provideElectionData → provideConstituencyData → provideQuestionData → provideEntityData → provideNominationData` each triggers downstream `$derived` re-evaluation despite stable DataRoot object identity.
- **Persistence helper centralized** — both voter and candidate answer stores route through a single `runeLocalStorage` helper that mirrors `localStorageWritable`'s versioned-payload format, allowing direct retirement of the legacy helper once both callsites migrate.

##### From Spike 013-016 (nav/transitions):

- **SvelteKit `+page.svelte` already reuses across param-only URL changes** — established by Spike 013 + 014a. The user-perceived "redraw" on Q→Q is NOT a mount-cycle problem; it is a reactive-render-cycle problem affecting ~64% of visible DOM content nodes inside the persistent component shell.
- **Structural layout promotion is a code-clarity move, not a perf fix** — Spike 014a established that the mount stability the user wanted already exists. Hoisting chrome into `questions/+layout.svelte` is still worthwhile for code readability, but does NOT change Q→Q visual behavior.
- **The transitions layer (Spike 015) is the load-bearing fix for the perceived redraw** — confirmed by 014a's findings.

#### Findings Summary (post-Spike 005)

The OpenVAA frontend's reactive layer is **already ~80% idiomatic Svelte 5**.
The remaining ~20% is concentrated in three surfaces, all addressed by these spikes:

| Production file | Legacy surface | Spike | Migration shape |
|-----------------|----------------|-------|-----------------|
| `appContext.svelte.ts` | `toStore()` bridge for `$appSettings.X` auto-subscribe (17+ template sites) | 001 | Replace with `appSettings.current.X` reads everywhere |
| `dataContext.svelte.ts` + `routes/+layout.svelte` | `writable(dataRoot)` bridge + `get(dataRootStore)` workaround for infinite-loop trap | 002 | Replace dual export with `{ current, instance }` split; eliminate `get()` |
| `answerStore.svelte.ts` (voter) | `localStorageWritable` + `fromStore` three-layer bridge | 003 | Single `runeLocalStorage<Answers>(key, default)` |
| `matchStore.svelte.ts` (voter) | (none — already rune-native) | 004 | ZERO migration work |
| `candidateUserDataStore.svelte.ts` | 7-line legacy surface for edited-answer persistence | 005 | Single `runeLocalStorage` swap |
| `persistedState.svelte.ts` (utility) | `Writable<T>` + `toStore()` + `subscribe`-based persistence | 003+005 | Replaced by `runePersistedState.svelte.ts`; old file becomes deletable |

**Net effect of full migration:** every `import {*} from 'svelte/store'` site in
`apps/frontend/src/lib/contexts/**` and `apps/frontend/src/routes/**` can be deleted.
Template `$store.X` auto-subscribe sites become mechanical search-and-replace
(every one is enumerable via grep). No paradigm alteration required — Svelte 5
runes are a strict superset of what these stores were doing.

#### Outcome — context-as-class decision LOCKED (2026-06-12)

Spikes 020-023 + the audit (`CONTEXT-MEMBER-AUDIT.md`) answered "turn each context into
a class?" → **yes**. Proven on three real production contexts (`CONTEXT-CLASS-PROOF.md`):
`dataContext` + `filterContext` (Group C version-bridge) and `darkMode` (Group B
primitive) — all green on svelte-check (151/0, zero new), unit (85/85), and SSR build,
with zero consumer churn. **DataRoot/Filters stay classes, not svelte/store** (stores
considered and rejected — see the proof doc's "Decision — LOCKED": `.svelte.ts` consumers
would need a `fromStore` re-bridge + a redundant second observable, and `set(sameRef)`
reinvites the Phase-64 `safe_not_equal` over-fire footgun). Disciplines codified in
CONVENTIONS §17-22. The full tier-by-tier migration is a future phase, not yet planned.

### grant-model-read-cost

Phase 162 left two measured read-cost residuals of the grant model open: the authenticated entity-read at
4.47x (the three `user_can` SECURITY DEFINER disjuncts, plus window 267's nomination reach) and the anon
`public-assets` storage-bucket read at 6.4x (`storage_path_is_public`, three non-inlinable calls per row).
Neither has been shown to matter or not to matter at real election scale. These spikes measure who pays
each cost, at what scale, on which request path, and produce a fix / accept / accept-with-monitor verdict
per residual (ROADMAP § Phase 162.1, Item 1).

**Requirements:**

- Every timing carries its row count and the md5 fingerprint of the quals/function bodies, taken inside the timing transaction (D-36 § 9).
- Any proposed fix carries a correctness column: row-identity `EXCEPT ALL` both directions + truth-probe grid, 4 entity types x 2 readers. The fastest variant Phase 162 measured was the incorrect one.
- Do not re-walk the ROADMAP's recorded dead ends (SECURITY DEFINER inlining, INVOKER-core wrapper, policy-inlined logic).
- Scale is taken from real Finnish elections, not synthetic round numbers: municipal 2025 = 29,950 candidates (2021 = 35,627), parliamentary 2023 = 2,424.
- Operator requirement: every spike ends with a plain-language results report (what, how, numbers, verdict). Consolidated answer: `GRANT-MODEL-READ-COST-REPORT.md`.
- Measurements use PostgREST's own `json_agg` query shape and are cross-checked over real HTTP; a bare `count(*)` wrapper is an invalid instrument (spike 026).
- **Residual (a) fix = variant B** (project-authority `user_can` first, then the public disjunct, then the entity disjuncts). Operator decision 2026-09-18: "the all nominations route is not important and even less so for logged in candidates. Admins may however more often need that data." Variant A is recorded, proved, and not chosen.
- Operator decisions 2026-09-18 on the findings: F1 -> raise `max_rows` to 50000 in config.toml + deployment-doc todo, and investigate adapter auto-pagination (spike 030); F2 -> anon `statement_timeout` 8s via `schema/001-role-settings.sql` + the same todo; F3 -> spike solutions with random UUID file names as a candidate (spike 029).
- A fix is accepted only with row identity proved on a negative-case grid AND the pgTAP estate green AND 162-17's guard perturbations still red (spike 028).

### results-redraw

The voter results navigation flickers: the intro fades on entity-tab switches, opening an entity scrolls to the top and flashes the header above the overlay, closing flickers the list, and switching tabs inside the entity drawer briefly brings the results page to the front. Proposed remedy: restructure the results routes to follow the layout ([electionId] → [etPlural] → nomination page) and hoist the drawer(s) to a root-level host fed by a payload.

**Requirements:**

- Must be live-testable: every candidate fix sits behind a runtime toggle (redraw-lab panel), on its own branch/worktree, never on the branch another session is debugging.
- Navigating within results must not remount the results subtree nor reset scroll (entity open/close keep the list position).
- The entity overlay must cover the whole viewport (header included) from its first frame, and the results page must never paint above an open drawer.
- A document View Transition must never run with `view-transition-name`s while a modal dialog is open, and overlay open/close navigations get no document VT (032).
- The `(located)` load must not track any URL property; guarded by a unit test (032).
- Anything rendered by a hoisted/global host must carry the opener's contexts and must not read opener state after the opener unmounts (034).

### drawer-context-scoping
Question the app-wide `DrawerHost` + `ContextBridge` (034 → Phase 165.1): can the opener provide only the named contexts its drawer content needs, or can the bridge be designed away? And, more broadly, what does the frontend actually gain from its 10 separate Svelte contexts versus fewer or one?

**Requirements:**
- Autonomous session (owner away): decisions picked by recommendation and recorded in each README, not asked.
- Any variant must keep the Phase 165.1 invariants and pass the full E2E suite (CLAUDE.md E2E Hard Rule).

### preference-order

A preference-order (ranked) question type (GitHub issue #98): the answer is `Array<Id>`. The input starts with an empty ranking above and every item in a pool below; clicking or dragging an item appends it to the ranking, where it can be reordered by drag and by keyboard; items never return to the pool, which hides once empty. The selection/ordering logic is one reusable rune behaviour that also rebuilds the multi-item `Input` kinds. Work lives on `feat/preference-order-question`, feeding a separate `preference-order` workstream.

#### Requirements

- Idiomatic Svelte 5 runes (SvelteKit 3): `.svelte.ts` classes and `{@attach}`, no `svelte/store`.
- WCAG 2.1 AA: every reorder possible without a pointer and without arrow keys (touch screen readers); every action announced.
- Ranked items cannot be returned to the pool; the pool hides when empty.
- Rendered by position, so a move never relocates the focused control (Spike 041).

### voter-compare

Answering, editing answers and comparing candidates in the Voter App (workstream `voter-compare`, v2.27), and what the operator found when trying it (phase 338).

**Requirements:**

- An icon stands before a button's text, or after it when it is an arrow pointing forward; `iconPos` takes `start` or `end` to change that (operator, 2026-12-30).
- A button without a background is not full width, with an icon or without (operator, 2026-12-30).
- When an edited answer changes the results, the cards slide as in the quick results (R18), as spike 054 has it: 450 ms, and cards that enter or leave those shown slide over the bottom of the screen (operator, 2026-12-30).

## Spikes

| # | Idea | Name | Type | Validates | Verdict | Tags |
|---|------|------|------|-----------|---------|------|
| 001 | svelte5-runes-migration | appsettings-native-rune | standard | Rune-only `appSettings` context with reactive merge; template + `.ts` consumers without `$store` | VALIDATED | svelte5, runes, context, settings |
| 002 | svelte5-runes-migration | dataroot-native-rune | standard | Rune-only `dataRoot` context with version-counter reactivity for stable-identity mutation; reactive consumers + non-reactive producer without `get()` | VALIDATED | svelte5, runes, context, dataroot, untrack |
| 003 | svelte5-runes-migration | voter-answer-store-rune | standard | Rune-native voter answer store via shared `runeLocalStorage` helper — eliminates `$state→toStore→fromStore` three-layer bridge | VALIDATED | svelte5, runes, store, localStorage, voter, answers |
| 004 | svelte5-runes-migration | matchstore-integration | standard | Production `matchStore` (already rune-native) works zero-diff with rune-native `voterAnswerRuneStore` — full reactive re-ranking on answer change | VALIDATED | svelte5, runes, matching, voter, integration |
| 005 | svelte5-runes-migration | candidate-answer-store-rune | standard | Scoped rune rewrite of candidateUserDataStore edited-answer layer — drops `fromStore`/`localStorageWritable`, composite `$derived.by` merge preserved | VALIDATED | svelte5, runes, store, candidate, answers |
| 006 | svelte5-runes-migration | layout-overlay-rune | standard | Token-keyed overlay registry + `$effect`-scoped auto-cleanup replaces `StackedState` + `getLayoutContext(onDestroy)` index plumbing. Robust against out-of-order mount/unmount | VALIDATED | svelte5, runes, layout, stackedstate, untrack |
| 007 | svelte5-runes-migration | context-orchestration-end-to-end | standard | Rune-native voterContext (and/or candidateContext) factory exposing `selectedElections`/`opinionQuestions`/`matches`/`profileComplete` as getters; verifies the destructure trap is observable + the cascade `appContext.userData → dataContext.init → voterContext` propagates correctly | VALIDATED | svelte5, runes, context, voter, candidate, orchestration, destructure-trap |
| 008 | svelte5-runes-migration | ssr-hydration-runes | standard | appSettings + dataRoot rune contexts under SSR; verifies whether server-rendered HTML reflects DB-override merge (`$effect`-driven merge does NOT run during SSR — potential real-bug discovery) and whether hydration is clean | VALIDATED | svelte5, runes, ssr, hydration, appsettings |
| 009 | svelte5-runes-migration | store-codemod-feasibility | standard | ts-morph (or jscodeshift) codemod for mechanical `$appSettings.X` / `$dataRoot.X` / `$darkMode` template rewrites; verifies the consumer migration is 1-day mechanical vs 1-week manual | VALIDATED | svelte5, codemod, ts-morph, migration |
| 010 | svelte5-runes-migration | adjacent-store-bridges | standard | Inventory of remaining `svelte/store` imports across `lib/contexts/**`; spike one representative bridge (popupStore) to confirm Spike 001's value-replace pattern generalizes; produce 4-wave migration order | VALIDATED | svelte5, runes, popup, inventory, migration-order |
| 011 | svelte5-runes-migration | hmr-rune-contexts | standard | Vite HMR behavior on rune context edits + consumer edits; verifies $effects don't leak, state is cleanly preserved-or-reset, DX is non-degraded | VALIDATED | svelte5, runes, hmr, vite, dx |
| 012 | svelte5-runes-migration | getroute-rune | standard | Rune-native `getRoute` producer: `$derived.by` over per-field `$app/state.page` reads bypasses the documented `toStore` short-circuit trap on the page-proxy object reference; `afterNavigate` defensive layer proven redundant | VALIDATED | svelte5, runes, route, sveltekit, page-state, after-navigate |
| 013 | svelte5-runes-migration | nav-mount-forensics | standard | Given the production voter route tree, when navigating Q→Q / Q→Results / electionTab→electionTab / entityTab→entityTab, then a mount/destroy ledger proves which components re-instantiate vs persist — foundation for restructure decisions | VALIDATED | sveltekit, navigation, mount-forensics, layouts, observability |
| 014a | svelte5-runes-migration | nested-layout-promotion | comparison | Hoisting `MainContent` + hero + heading scaffold into `+layout.svelte` keeps shared chrome mounted across Q→Q; child `+page.svelte` renders only the question body. **Reframe:** SvelteKit already reuses `+page.svelte` across param changes; the user-perceived "redraw" is from reactive DOM regeneration of ~64% of content nodes (proven via production-page DOM tagging), not from component remount | VALIDATED | sveltekit, layouts, restructure, comparison |
| 014b | svelte5-runes-migration | single-page-url-keyed | comparison | Layout owns ALL rendering (mirrors production results pattern); `+page.svelte` is empty stub; `{#key questionId}` is runtime opt-in. **Head-to-head with 014a:** both achieve mount stability identically — choice is organizational. Recommendation: 014b shape + `{#key question.type}` for mixed variants | VALIDATED | sveltekit, url-as-state, key-block, comparison |
| 015 | svelte5-runes-migration | view-transitions-api | standard | `onNavigate(document.startViewTransition)` integration delivers cross-fade/slide transitions WITHOUT structural change. **3 navigations → 3 transitions, ~310ms each.** Honors `prefers-reduced-motion` and a destination-URL opt-out flag. Production-ready; ~1 day to wire. | VALIDATED | sveltekit, view-transitions, transitions, onnavigate |
| 016 | svelte5-runes-migration | focus-and-a11y-during-transitions | standard | Winner of 014b + 015 stack preserves keyboard focus, screen-reader title announcements, `aria-live` regions, `prefers-reduced-motion` honoring — WCAG 2.1 AA gate. **23ms click→focus latency; focus lands DURING animation (not after) for smooth perception.** Production wiring ~2 days, ship-able in two 1-day waves. | VALIDATED | a11y, transitions, focus-management, reduced-motion, wcag, aria-live |
| 017 | svelte5-runes-migration | readwrite-split-dataroot | standard | GIVEN a dataRoot context exposing bare `get dataRoot()` (reactive) + `setDataRoot(updater)` (mutation via internal `untrack`), WHEN a producer effect runs `provide*` through the setter, THEN the `{ current, instance }` split (E3) collapses to a read/write split — `.instance` is **eliminable, not renamed**, the producer's hand-written `untrack` disappears, and reactivity is preserved. Relates to Phase 103. | VALIDATED | svelte5, runes, context, dataroot, untrack, readwrite-split |
| 018 | svelte5-runes-migration | readwrite-split-producer-inputs | standard | GIVEN survey/trackingService producers receiving inputs as bare getters instead of `ReactiveHandle<T>.current`, WHEN settings change, THEN producer `$derived` recomputes. **PARTIAL:** the producer inputs are reassigned bindings / derived primitives, so they need a DEFERRED read (companion 018b proves reactivity = re-executing a read in a tracking scope; only mutate-in-place proxies survive bare) — the read can't be removed. But `() => T` is reactively identical to `.current` and carries no `.current` token, dissolving Phase-103 finding #2 by spelling, not removal. Finding #2 doesn't need the full redesign — a read-pass exclude (option-1 fix) is smaller and lands now. | PARTIAL | svelte5, runes, producer, survey, tracking, codemod, phase-103 |
| 019 | svelte5-runes-migration | readwrite-split-destructure-trap | standard | GIVEN the bare-getter read/write-split shape, WHEN a consumer writes `const { foo } = ctx`, THEN the destructure trap STILL fires. **INVALIDATED** (for the trap claim): the trap is orthogonal to the write concern, and the bare `get foo()` read side is the trap-PRONE shape — `{ current }` was incidentally a firewall (destructuring the stable handle keeps `foo.current` reactive). Confirms Phase-103 MUST keep PASS 3 (destructure→$derived rewrite) + PASS 4 (audit); the split can't shortcut them. | INVALIDATED | svelte5, runes, destructure-trap, context, phase-103 |
| 020 | svelte5-runes-migration | class-context-core | standard | GIVEN a context re-expressed as a Svelte 5 class with `$state`/`$derived` fields, THEN audit Groups A (wholesale-reassigned objects), B (primitives), D ($derived), G (delegation) collapse to plain fields/getters with **NO `{ current }` handle** (a reassigned FIELD stays reactive via `instance.x`, unlike a reassigned `let`). Methods (E) require **arrow-function fields** to survive detach (`const { m } = ctx`), and the destructure trap (019) survives unchanged. **VALIDATED** — classes simplify A/B/D/E/G; add one new discipline (arrow methods), keep one (no destructuring). | VALIDATED | svelte5, runes, class, context, destructure-trap, this-binding, class-conversion |
| 021 | svelte5-runes-migration | class-localstorage | standard | GIVEN `localStorageState` rebuilt as a class with a `$state` field + imperative (non-`$effect`) persistence, THEN `current` is reactive, storage round-trips, the class constructs OUTSIDE any effect context (factory/SSR-safe), and arrow `set`/`update` survive detach. **VALIDATED** — Group C's localStorage sub-pattern is a drop-in class conversion; keep persistence imperative, never `$effect`. | VALIDATED | svelte5, runes, class, localstorage, persistence, ssr, class-conversion |
| 022 | svelte5-runes-migration | class-version-bridge | standard | GIVEN the dataRoot/FilterGroup version-bridge re-expressed as a class (private `#version` `$state`, bare `get dataRoot()`, arrow `setDataRoot`), THEN Spike 017's read/write split holds in the class shape and this group does NOT simplify away (bridge intrinsic to wrapping a non-rune object). **NEW HAZARD:** the class private-`#version` loop self-perpetuates WITHOUT tripping Svelte's synchronous `effect_update_depth_exceeded` guard (017 threw; the class silently spins) — making the `setDataRoot`/`untrack` encapsulation MORE load-bearing (silent failure, not loud). **VALIDATED.** | VALIDATED | svelte5, runes, class, dataroot, filtergroup, untrack, version-bridge, class-conversion |
| 023 | svelte5-runes-migration | class-ssr-effect | standard | GIVEN a context-as-class whose merged/derived initial value is sourced from `$effect` vs a synchronous field initializer vs a `$derived` field, THEN only the latter two are SSR-correct (`$effect` never runs server-side — CONVENTIONS §7). **SHARPER FINDING:** a class calling `$effect` in its constructor throws `effect_orphan` when constructed outside an effect context (module/factory scope) — making merge-in-`$effect` not just wrong but sometimes impossible to construct. **VALIDATED** — the synchronous-init rule relocates into field initializers / `$derived` fields, enforced by the `effect_orphan` throw. | VALIDATED | svelte5, runes, class, ssr, effect, hydration, class-conversion |
| 024 | svelte5-runes-migration | derived-alias-stable-ref-skip | standard | GIVEN the four reactive-accessor shapes of the voter/candidate context, WHEN data is provided AFTER mount (cold direct-URL entry), THEN ONLY the `const X = $derived(ctx.X)` intermediate-alias consumer over the identity-stable `#version`-backed `dataRoot` goes STALE (alias yields the same object ref → Svelte's referential-equality DOWNSTREAM-SKIP); the direct-read consumer of `dataRoot` and ALL of appSettings (ref-replaced) / locale (scalar) / selectedElections (array-replaced) update normally. **VALIDATED** (4/4 deterministic vitest tests) — confirms debug `dataroot-stale-direct-nav` root cause + scope map: defect is general-but-bounded to identity-stable mutated-in-place accessors; distinct from the Spike-019 destructure trap; codemod targets ONLY `$derived(ctx.dataRoot)`-shape sites, not all `$derived(ctx.X)`. | VALIDATED | svelte5, runes, derived, referential-equality, dataroot, version-bridge, scope-classification, phase-113 |
| 025 | grant-model-read-cost | who-reads-as-authenticated | standard | Signed-in users (candidates, admins) opening the voter app read entities via the `authenticated` policies | VALIDATED | rls, grant-model, supabase-ssr |
| 027 | grant-model-read-cost | storage-public-endpoint-bypass | standard | The 6.4x anon storage policy is never evaluated on image downloads (public bucket bypasses RLS); only anon `list`, which nothing calls | VALIDATED | storage, rls, security |
| 026 | grant-model-read-cost | election-scale-entity-read | standard | At municipal scale the authenticated cost matters only on whole-project reads (candidate 6.96 s vs 8 s timeout); also found a silent 1,000-row truncation and an anon read at its 3 s timeout | VALIDATED | rls, performance, postgrest, scale |
| 028 | grant-model-read-cost | disjunct-order-fix | comparison | Public disjunct first: candidate whole-project 7.15→3.32 s, 0 row differences over 2,120 probes, estate + 162-17 guard intact; variant B keeps admins unchanged | VALIDATED | rls, performance, correctness |
| 029 | grant-model-read-cost | public-assets-leak-surface | comparison | Random UUID names (status quo) protect never-public files; storage cleanup has never worked (POST to a DELETE-only route), so replaced/deleted photos stay public; private bucket + signing costs +736 ms/page | VALIDATED | storage, security, pg_net |
| 030 | grant-model-read-cost | adapter-autopagination | standard | limit/offset auto-paging returns every row exactly once IF sorted on a unique key (sort_order alone: 768 dupes/768 missing) and pages are large (1000-row pages: 115 s whole-municipal) | VALIDATED | postgrest, pagination, adapter |
| 031 | results-redraw | results-nav-flicker-forensics | standard | All 4 symptoms attributed: (1)(2a)(3) are a full `(located)` subtree REMOUNT on every results navigation — `(located)/+layout.ts` untracks `parseParams` but reads `url.pathname` tracked, so the load reruns → `ready=false` → `<Loading/>` → remount + scroll clamp to 0; (2b)(4) are document View Transitions painting named groups (`persistent-header`, `main-content`) ABOVE the top-layer dialog. Fixes: untrack path (0 remounts, scroll kept), `vt: scoped`, strip names while a modal is open. Route restructure NOT required | VALIDATED | sveltekit, navigation, view-transitions, load-invalidation, drawer, scroll, forensics |
| 032 | results-redraw | results-redraw-hardened-fixes | standard | 031 fixes in final form: load reads path untracked (+ Proxy-url unit guard with a control case), no document VT for overlay (entity+id) navigations, names stripped for any VT while a modal is open, `noScroll` on tab switches. legacy→hardened: 4→0 remounts, scroll 700→0 vs 700→700, drawer never under the page. ~30 lines, no restructure | VALIDATED | sveltekit, load-invalidation, view-transitions, dialog, top-layer, scroll, regression-test |
| 033 | results-redraw | layout-shaped-results-routes | standard | Parallel `/results-layered` tree ([electionTab] tabs → [entityTab] list → [entity]/[id] nomination page opens overlay). With the pre-032 loader it remounts exactly like `/results` (bug is above the routes); with 032 fixes L1/L2 persist, P4 mounts/unmounts alone. Equivalent behaviour, organisational win (4 small files, required params, no fallthrough guards); one extra L3 remount on implied → explicit tab | VALIDATED | sveltekit, routing, layouts, restructure, mount-forensics |
| 034 | results-redraw | global-drawer-host | standard | Root `DrawerHost` + payload `{ snippet, getAllContexts() }` works: A → B swap without reopen, animated close, header covered from frame 1. Needs a ContextBridge (EntityDetails reads voter context) and teardown-safe payloads (reading the opener's prop after unmount crashed the flush and hung the dialog). Not required for the 4 symptoms; question-info path unexercised locally | PARTIAL | svelte5, dialog, top-layer, context, snippets, drawer, overlay |
| 035 | drawer-context-scoping | drawer-context-scoping | comparison | Hosted `EntityDetails` needs only voter+filter beyond root; `QuestionExtendedInfo` needs none. Built 3 variants, each full E2E 171/171: **b** host in `(voters)/+layout` (no bridge, −54 lines) ★, **c** named `carry*Context()` carriers (+17), **d** portal opener-rendered DOM into root shell (−26, most invasive). Close-animation frames identical to baseline. bits-ui `Portal` uses the same `getAllContexts()` bridge | VALIDATED (winner 035b) | svelte5, context, drawer, portal, getAllContexts, createContext |
| 036 | drawer-context-scoping | context-topology-audit | standard | Split pays for lifecycle scoping, 8+1 name collisions, SSR isolation, narrow base-component surface — NOT bundle splitting (Banner imports voter+candidate). Real cost is `AppContext &` inheritance (81 redeclarations, spread test). Live trap: `Image.svelte` destructures `darkMode`. Keep A; optional flatten-don't-merge (~51 files) | VALIDATED | svelte5, context, architecture, audit, ssr |
| 041 | preference-order | ranking-keyboard-aria | comparison | Keyboard-only ranking of 5 items: both variants 0 focus losses, every action announced, axe clean. **a** per-row Move up/down buttons (8 tab stops) ★ — the only one usable by touch screen readers; **b** dnd-kit-style grab mode (1 tab stop) — keyed rows blur the focused node on 2/6 moves. APG has no sortable pattern; `aria-grabbed` deprecated | VALIDATED (winner 041a) | svelte5, a11y, aria, keyboard, live-region, sortable |
| 042 | preference-order | ranking-pointer-drag | comparison | Mouse: both drop into the gap with a cue and keep click-to-add. Touch (CDP): **a** native DnD dead; **b** pointer-events `{@attach}` ★ works. `touch-none` on pool items blocked page scroll (0 vs 202 px control) → on touch only the row handle drags, pool is tap-to-add. Libraries rejected: keyed/FLIP lists move the focused node (041) | VALIDATED (winner 042b) | svelte5, attachments, pointer-events, drag, touch |
| 043 | preference-order | ordered-selection-behaviour | standard | One controlled `OrderedSelection` class (getters in, `$derived` `selected`/`pool`, `add(id, index?)`/`move`/`moveBy`/`remove`) backs 041/042 and rebuilds `Input` select-multiple (−40/+20, the effect-copy trap gone): 363/363 input+questions tests, svelte-check 0 errors. Found: unordered must follow the options' order, not `value`'s | VALIDATED | svelte5, runes, behaviour, refactor, select-multiple |
| 044 | preference-order | preference-order-demo | standard | 041a + 042b on `OrderedSelection`, ranked by tap + Enter on desktop and iPhone 13: pool hides, value `Array<Id>`; `RankingDisplay` covers InfoAnswer and voter-vs-entity ("You: #3"). axe clean but for the demo log. `btn-outline` invisible (theme `--border: 0px`). Open: partial rankings, opinion vs info, start-over | VALIDATED | svelte5, preference-order, info-answer, display, mobile |
| 045 | answer-saving | answer-saving-choice | comparison | F-024: ask before the questions (**a**) or in a non-modal popup that points at the menu (**b**), over one storage state that moves answers between `localStorage` and `sessionStorage`, with expiry. Both pass the browser walk and axe. A restored tab brings `sessionStorage` back | VALIDATED (a is the default, b an option) | svelte5, storage, privacy, settings |
| 046 | voter-compare | quick-edit-live-results | standard | Non-modal answer panel beside the results: list reorders with FLIP, keeps scroll, focus, search and shown count. Slowed 4x: choice painted in 72 to 80 ms, list in 368 ms (80 candidates) and 514 ms (640) after animating only cards in view, `content-visibility` per card and setting the answer after a frame. Panel must live outside the `content-visibility` container | VALIDATED | svelte5, flip, results, performance |
| 047 | voter-compare | comparing-saved | comparison | 2 to 4 saved entities: **a** pictures on the answer scale ★ fits 320 px and edits in place; **b** table is denser but scrolls sideways on a phone. axe clean both. Default order: where they differ most, pinned first. Parties with derived scores have no answers to compare | VALIDATED | svelte5, comparison, a11y |
| 048 | voter-compare | answer-table-test-bed | comparison | One page of the app's own components with an option for every open choice: many questions under one sticky row of choice names, editing with the normal inputs in an entity's opinions, comparison by portrait or coloured initials. The unmodified `QuestionChoices` serves the table | VALIDATED: its defaults are the design (operator, 2026-12-29) | svelte5, results, comparison, test-bed |
| 052 | voter-compare | two-column-test-bed | comparison | One drawer host is a modal drawer without room and a column of the page from 900 px, for every opener. Two hosts, one per side, for the Tab order; the page is measured before its layout changes, and the pressed card keeps its height | VALIDATED: built in Phase 336 with its defaults (operator, 2026-12-29: open choices left for later) | svelte5, layout, drawer, results |
| 053 | voter-compare | button-icon-placement | comparison | 21 places of the three apps with today's `Button` beside one that puts the icon first, last for a forward arrow, and is not full width without a background. About 40 uses change side, 49 `iconPos` settings can go, about a dozen places must centre their button; `top` has to stay | VALIDATED (operator, 2026-12-30) | svelte5, button, design, test-bed |
| 054 | voter-compare | moving-results-list | standard | The results list has `animate:flip` but never moves: `pages`, written by an effect, sends the keyed list through two passes, and the second measures the moved cards. Derived, 29 of 50 cards slide in the real app. No virtualising: slowed 4x with 640 candidates the move stays near 60 frames a second in the bed | VALIDATED | svelte5, flip, results, performance |
| 055 | voter-compare | rotating-match-scores | comparison | The digits of a changed match score turn as on a wheel in the list, the quick results and an entity's page, while the cards slide. A layer over the unchanged text, so the text is the true score at every frame; no state is written, so the list still moves | VALIDATED: on a wheel, straight to the new digit, 450 ms with the cards, in all places (operator, 2026-12-30) | svelte5, results, motion, test-bed |
| 056 | voter-compare | bookmarks-and-comparison | comparison | Bookmarks and comparison as one page with the results' tabs and two elections: one button turns the list into the comparison and back, one entity can be compared with the voter, info is set as the opinions, and every order but "By category" goes over the categories with a tag on each question | VALIDATED: accepted 2026-12-30 with a tinted intro, vertical cards and a menu of the app | svelte5, comparison, bookmarks, test-bed |
| 058 | admin-components | admin-uat-round-two | comparison | The operator's findings on the v2.28 Admin App as one working page: central warning about unsaved changes, save panel that closes, sticky section tabs, choices as tinted grid rows, filters that only narrow the category's, waiting sign with a grace period, sticky pagination, home columns, step cards. Checks and axe pass at 1440 and 360 px | PENDING (operator's word) | svelte5, admin, forms, tables |
