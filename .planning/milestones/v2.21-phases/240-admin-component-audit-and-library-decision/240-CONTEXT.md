# Phase 240: Admin Component Audit and Library Decision - Context

**Gathered:** 2026-12-12
**Status:** Ready for planning

<domain>
## Phase Boundary

The phase delivers:

- An audit of every component and hand-written control on the Admin App's pages (`apps/frontend/src/routes/admin/**`, `apps/frontend/src/lib/admin/**`), with the kit component that replaces each pattern.
- The `bits-ui` decision, with its evidence and measured CSS and voter-bundle numbers.
- The two AdminNav fixes (KIT-05): the localised Jobs label, and the dead factor-analysis link removed.
- The v2.20 single-owner boundary recorded in STATE.md.

It builds no kit component: that is Phase 241. It closes on a green full E2E run (KIT-01, KIT-05).

</domain>

<decisions>
## Implementation Decisions

### Audit record
- **D-01:** The full inventory is `240-AUDIT.md` in this phase directory. Phase 241's planner reads it. The lasting conclusions (kit component list, the `bits-ui` verdict and the reasons for it, the v2.20 boundary) are also condensed into `.claude/skills/components/SKILL.md`, or a reference file it links, so later admin work finds them.
- **D-02:** Granularity is one section per pattern, listing every occurrence. Patterns are grouped (button, input, select, textarea, checkbox/radio, dialog, table, toast/status message, tabs, menu/popover/dropdown, empty state, pagination, form-error display, multilingual input, …). Each pattern lists every occurrence as `file:line` and names the kit component that replaces it. The list should be complete enough that Phase 241's "no raw `btn`/`input`/`select` outside the kit" check can be reconciled against it.
- **D-03:** The audit also covers the shared `lib/components/**` and `lib/dynamic-components/**` components the Admin pages use (e.g. `Modal`, `ConfirmationModal`, `Button`, `Input`). They are recorded as **reuse candidates the kit composes**, not as things to replace. They stay unchanged because the voter app uses them.

### bits-ui decision
- **D-04:** The rule is **today's code plus known need**. Count today's ad-hoc popover/menu/combobox (and similar) implementations, and add the controls Phases 245–247 clearly need (e.g. a searchable category/election picker, a row-actions menu). A `bits-ui` primitive is adopted only for a control that has **no accessible native-HTML/DaisyUI form** (`<select>`, `<details>`, DaisyUI dropdown, …). The verdict names each primitive adopted, or "none". Dialog/AlertDialog stay excluded in every case (roadmap D4).
- **D-05:** Budget is **measure only**. Record the baseline voter-chunk sizes (from the `vite build` manifest) and the `app.css` size (raw and gzip). If adopting, also record the projected or measured delta. No hard limit is set in this phase.
- **D-06:** The ESLint `no-restricted-imports` boundary (`bits-ui` only from `lib/admin/components/**`, Dialog/AlertDialog banned) is designed **only if `bits-ui` is adopted**. Phase 241 then implements it with a negative control. If it is not adopted, nothing is added.

### Factor-analysis link
- **D-07:** Remove the dead factor-analysis link **from both AdminNav and the Admin front page** (`apps/frontend/src/routes/admin/(protected)/+page.svelte:~41`) in this phase. The front-page removal is an agreed exception to v2.20's ownership of that file (see D-10).
- **D-08:** **Keep** the `AdminAppFactorAnalysis` route constant (`lib/routes/route.ts`), `adminApp.factorAnalysis.json` in all 7 locales and `ADMIN_FEATURE.FactorAnalysis` (used by `FeatureJobs`). Only the links go. If `routeConsistency.test.ts` or a translation-key check needs a route with no link, adjust that test, not the constant.

### Jobs label
- **D-09:** The hard-coded "Jobs Monitoring" is replaced by **renaming the jobs page heading**. `adminApp.jobs.title` becomes the "Jobs Monitoring" text in all seven locales (`da, en, et, fi, fr, lb, sv`); it is currently "Admin Control Panel" / "Kontrollipaneeli". AdminNav then uses `t('adminApp.jobs.title')`. The nav and the page heading (`routes/admin/(protected)/jobs/+page.svelte:40`) show the same label. The `TODO: i18n` comment goes away. `adminApp.common.json` is not touched.

### v2.20 boundary
- **D-10:** Add a **file → owner → what the other workstream may do** table to `.planning/workstreams/admin-content/STATE.md`, covering:
  - the front page, with an exception row: "240 removed the factor-analysis link (≈2 lines)". It gives the known resolution if that conflicts at rebase.
  - `Header.svelte`
  - `Layout.svelte`
  - `AdminNav.svelte`
  - `adminApp.common.json`
  - migration numbers after `00026`
  - `app_settings` keys
- **D-11:** v2.20 also gets a short pointer line naming the table. v2.20's workstream directory (`voter-production`) does not exist on this branch, and this session pushes no other branch. The plan writes the pointer text into STATE.md as a coordination item for the operator to carry to `feat/voter-production-readiness`. It does not edit that branch.

### Claude's Discretion
- The pattern taxonomy, and how a borderline control is classified.
- How the chunk and CSS sizes are measured (manifest script vs. a build-output listing), as long as the method is written down and repeatable for Phase 241/248.
- The E2E proof of the AdminNav fixes: which existing project covers the Admin nav, or whether a small assertion is added there (red first), within the cardinal E2E rule.
- The translations of "Jobs Monitoring" in the non-English locales.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Milestone scope and rulings
- `.planning/workstreams/admin-content/ROADMAP.md`: Phase 240 success criteria, operator rulings D1–D7, standing rules, v2.20 contact rules.
- `.planning/workstreams/admin-content/REQUIREMENTS.md`: KIT-01, KIT-05 (and KIT-02..06, which the audit's kit list must serve).
- `.planning/workstreams/admin-content/STATE.md`: where the D-10 ownership table goes.

### Research
- `.planning/workstreams/admin-content/research/STACK.md`: `bits-ui` 2.24.x facts (the required `@internationalized/date` peer, its Dialog breaking the `dialog[open]` invariant), libraries rejected, the 7-day age gate.
- `.planning/workstreams/admin-content/research/PITFALLS.md` § library adoption / bundle and CSS bleed (Tailwind `@source` growing the global `app.css`) and § v2.20 collisions.
- `.planning/workstreams/admin-content/research/SUMMARY.md` § D4, Phase 240 sketch.
- `.planning/workstreams/admin-content/research/FEATURES.md`: the editor/import features whose control needs feed D-04's "known need".

### Project rules
- `CLAUDE.md`: E2E cardinal rule (targeted runs + one full run at the phase's end), Context Destructuring Rule, comment hygiene, Results Navigation Invariants (why no non-native dialog).
- `.agents/code-review-checklist.md`
- `.claude/skills/components/SKILL.md` and `context-reactivity.md`: component conventions; the target for D-01's lasting summary.
- `apps/frontend/src/lib/utils/viewTransition.ts`, `apps/frontend/src/lib/utils/openDialogs.ts` (or wherever `openDialogs` lives): the native-`<dialog>` dependencies.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `lib/admin/components/table/AdminTable.svelte`: the existing admin table (Phase 241 adds sort and pagination).
- `lib/admin/components/jobs/*` (`FeatureJobs`, `JobDetails`, `WithPolling`), `lib/admin/components/languageFeatures/LanguageSelector.svelte`
- `lib/admin/pendingTasks/components/*` (`BulkActionBar`, `CreatePartyDialog`, `ResolveRequestDialog`, `RowActions`, `ActionResultReport`): likely sources of ad-hoc dialogs and menus.
- `lib/admin/contestants/components/*` (`ContestantTable`, `EntityFieldsForm`, `NominationsPanel`, `InvitationList`, `CopyLinkDialog`, …): forms and dialogs.
- Shared `lib/components` `Modal` / `ConfirmationModal`, native `<dialog>`: reuse candidates.

### Established Patterns
- 16 Admin route `.svelte` files under `routes/admin/**`; protected pages under `routes/admin/(protected)/` (contestants, pending-tasks, jobs, question-info, argument-condensation, front page).
- `AdminNav.svelte` (`lib/dynamic-components/navigation/admin/`) reads `isAuthenticated` via `$derived(ctx.isAuthenticated)`, keeping `t` and `getRoute` as stable refs. Keep that shape.
- Messages: `apps/frontend/messages/<locale>/adminApp.<ns>.json`, 7 locales; generated `translationKey.ts` and paraglide output.

### Integration Points
- `AdminNav.svelte` lines with "Jobs Monitoring" and `AdminAppFactorAnalysis`; the front page's `+page.svelte` ~line 41; `routes/admin/(protected)/jobs/+page.svelte:40`.
- `lib/routes/route.ts:190` and `routeConsistency.test.ts` (the constant stays).

</code_context>

<specifics>
## Specific Ideas

- The nav label and the jobs page heading should say the same thing ("Jobs Monitoring" in the admin's locale).
- The audit should be usable as Phase 241's migration checklist, not only as a summary.

</specifics>

<deferred>
## Deferred Ideas

- A hard CSS/voter-chunk budget gate: measuring only in this phase (D-05). Phase 241/248 may add a check (KIT-04 already requires no `bits-ui` in voter chunks if adopted).
- Building the factor-analysis page itself: not in this milestone; the constant and messages are kept for it.

</deferred>

---

*Phase: 240-admin-component-audit-and-library-decision*
*Context gathered: 2026-12-12*
