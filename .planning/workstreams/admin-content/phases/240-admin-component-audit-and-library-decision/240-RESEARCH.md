# Phase 240: Admin Component Audit and Library Decision - Research

**Researched:** 2026-12-12
**Domain:** Admin App UI inventory, headless-library decision, AdminNav i18n fixes
**Confidence:** HIGH (everything below is read from the tree at `c097cbbad`)

## Summary

The phase is documentation plus four small code edits. The audit scope is 34 `.svelte` files
(19 under `lib/admin/**`, 15 under `routes/admin/**`, 5,198 lines) plus the shared components
they import. A first-pass count of the control patterns in that scope:

| Pattern (grep) | Hits | Pattern (grep) | Hits |
|---|---|---|---|
| `class="… btn …"` raw button styling | 18 | `<Modal` (shared native-`<dialog>` modal) | 10 |
| `<button` | 12 | `<table` (inside `AdminTable` only) | 1 |
| `<input` | 48 | `tabs` | 11 |
| `<select` | 10 | `alert` | 17 |
| `<textarea` | 4 | `aria-live` | 7 |
| `checkbox` | 20 | `radio` | 19 |
| `join` | 5 | `badge` | 6 |
| `dropdown` / `popover` / `<details` / `role="menu"` / `combobox` / `<dialog` | **0** | | |

**There is no ad-hoc popover, menu or combobox anywhere in the Admin App today**, and no
hand-written `<dialog>`: every admin dialog goes through the shared `Modal`
(`#lib/components/modal`) or `ButtonWithConfirmation`. The shared `Select`
(`#lib/components/select/Select.svelte`) already implements the WAI-ARIA *combobox with
list autocomplete* pattern (arrow keys, Enter, Esc, `aria-activedescendant`, `aria-selected`)
with a component test, so the clearest "known need" of Phases 245–247 (a searchable
category/election picker) already has an accessible in-repo form. A row-actions menu (the other
known need) has native forms: a row of buttons (what `RowActions.svelte` does today), or a
DaisyUI `dropdown` over `<details>`/the HTML `popover` attribute.

**Primary recommendation:** under D-04's rule (adopt a `bits-ui` primitive only for a control with
no accessible native/DaisyUI form), the evidence points to **"none"**. STACK.md's own threshold
("three or more ad-hoc popover, menu or combobox implementations") is met by zero. The plan must
still record the evidence and the measured baselines (D-05) so Phase 241/248 can compare.

## User Constraints (from CONTEXT.md)

### Locked Decisions
- D-01 `240-AUDIT.md` in the phase dir; lasting conclusions condensed into the `components` skill
  (SKILL.md or a reference file it links).
- D-02 one section per pattern, every occurrence as `file:line`, the replacing kit component named;
  reconcilable with Phase 241's "no raw `btn`/`input`/`select` outside the kit" check.
- D-03 shared `lib/components/**` / `lib/dynamic-components/**` components used by Admin pages are
  recorded as reuse candidates the kit composes, not replaced.
- D-04 today's code + known need; `bits-ui` only for controls with no accessible native/DaisyUI form;
  Dialog/AlertDialog always excluded.
- D-05 measure only: voter-chunk sizes from the `vite build` manifest, `app.css` raw + gzip.
- D-06 ESLint boundary designed only if adopted.
- D-07 factor-analysis link removed from AdminNav **and** the Admin front page.
- D-08 keep `AdminAppFactorAnalysis`, `adminApp.factorAnalysis.json` ×7, `ADMIN_FEATURE.FactorAnalysis`;
  adjust tests, not the constant.
- D-09 `adminApp.jobs.title` becomes "Jobs Monitoring" in 7 locales; AdminNav uses it; TODO removed;
  `adminApp.common.json` untouched.
- D-10 file → owner → what the other workstream may do table in STATE.md.
- D-11 v2.20 pointer text as a coordination item in STATE.md; no other branch edited.

### Claude's Discretion
Pattern taxonomy, size-measurement method (written down, repeatable), the E2E proof of the
AdminNav fixes, non-English translations of "Jobs Monitoring".

### Deferred Ideas (OUT OF SCOPE)
A hard CSS/voter-chunk budget gate; the factor-analysis page itself.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| KIT-01 | Audit of every admin component/control with its kit replacement + `bits-ui` decision with a CSS and voter-bundle budget | Scope and counts above; measurement method below; decision rule D-04 |
| KIT-05 | "Jobs Monitoring" localised; factor-analysis link removed | Exact edit sites and test fallout below |

## KIT-05: edit sites and fallout

| Site | Today | Change |
|---|---|---|
| `apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte:43` | `<!-- TODO: i18n the Jobs Monitoring text -->` | delete |
| same file `:47` | `text="Jobs Monitoring"` | `text={t('adminApp.jobs.title')}` |
| same file `:48-51` | `NavItem` to `AdminAppFactorAnalysis` | delete |
| `apps/frontend/src/routes/admin/(protected)/+page.svelte:39-44` | disabled `Button` to `AdminAppFactorAnalysis` | delete (D-07 exception to v2.20 ownership) |
| `apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.jobs.json` `title` | "Admin Control Panel" etc. | the localised "Jobs Monitoring" |
| `apps/frontend/src/lib/routes/routeConsistency.test.ts:89-90` | `KNOWN_UNBUILT_PROTECTED_ROUTES.AdminAppFactorAnalysis` reason says both links resolve to a missing page | reword: no link is built from the key; it is kept for the planned page (D-08). The entry itself stays (the constant stays). |

Notes:
- `translationKey.ts` (tracked, generated) lists keys only; a value change does not alter it. Paraglide
  output under `src/lib/paraglide/` is **not tracked** (git ls-files shows none) — nothing to commit.
- The **front page also hard-codes "Jobs Monitoring"** (`+page.svelte:32`). D-07 grants an exception only
  for the factor-analysis link and v2.20 owns that file; the hard-coded label there is recorded in the
  audit as a finding for the front page's owner (v2.20 FRONT-04, or Phase 245 when it adds its card),
  not changed here. Flag it in the phase report.
- E2E fixtures and specs locate the post-login admin home by `getByRole('link', { name: 'Jobs Monitoring' })`
  (`tests/tests/specs/admin/admin-access.spec.ts:94`, `tests/tests/specs/perm/perm-closed-project.spec.ts:155`,
  `tests/tests/fixtures/admin/adminLoginPage.fixture.ts:166,268`). With en `title` = "Jobs Monitoring" and the
  front-page literal unchanged, these keep matching (the closed drawer's nav link is hidden, so the visible
  match is the front-page button). No change needed; the executor confirms it in the targeted runs.
- `apps/frontend/scripts/translation-review/keyUsage.test.ts:80,89` uses `adminApp.jobs.title` as a key
  fixture only; unaffected.
- `apps/docs/.../frontend/routing/+page.md:34` says the two keys have no page and are listed in
  `KNOWN_UNBUILT_PROTECTED_ROUTES` — still true after the change.

### E2E proof (discretion)
No spec asserts the admin menu today. `tests/tests/fixtures/shared/navMenu.fixture.ts` (`createNavMenu`)
already offers `openMobileNav()`, `expectItemLeadsTo(name, path)` and `expectNoItemLeadsTo(path)`, and
`tests/tests/utils/messages.ts` offers `messageOf(file, key, locale)`. Recommended: one new `menu:` test in
`admin-contestants.spec.ts` (project `admin-contestants`, which depends only on `data-setup-base`, while
`admin-access` sits behind the perm chain; the file's `list:` test already opens the admin menu) that opens the menu on the admin
home in `en` and in `fi`, asserts the item named `messageOf('adminApp.jobs', 'title', <locale>)` leads to
`ROUTE.AdminAppJobs`, and asserts no item leads to `ROUTE.AdminAppFactorAnalysis`. It is red before the
fix (en label is the literal while the message is "Admin Control Panel"; the factor-analysis item exists)
and green after. Project count delta: `admin-contestants` +1.

## KIT-01: audit method

Scope: `find apps/frontend/src/routes/admin apps/frontend/src/lib/admin -name '*.svelte'` (34 files), plus
`AdminNav.svelte` and the shared components those files import:

| Shared import | Uses |
|---|---|
| `#lib/components/button` | 13 |
| `#lib/components/modal` | 5 |
| `#lib/components/buttonWithConfirmation` | 6 |
| `#lib/components/errorMessage` | 4 |
| `#lib/components/loading` | 3 |
| `#lib/dynamic-components/accountScreens` | 3 |
| `#lib/dynamic-components/gates` | 2 |
| `#lib/components/{tabs,select,input,headingGroup,controller,alert}` | 1 each |
| `#lib/dynamic-components/{footer,navigation/admin}` | 1 each |

Taxonomy (D-02's list, Claude's discretion on borderline cases): button (raw `btn` vs `Button`), text input,
select, textarea, checkbox/radio, dialog (`Modal`, `ButtonWithConfirmation`), table, status/toast/alert
(`aria-live`, `alert`, `ErrorMessage`, `role="status"`), tabs, menu/popover/dropdown, empty state, pagination,
form-error display, multilingual input (per-locale fields, `LanguageSelector`), loading, badge, layout/page
shell. Each occurrence is a `file:line` from a grep the audit records, so Phase 241 can re-run the same grep
and reconcile.

The kit component names come from KIT-02: `FormField` (label/hint/error), `LocalizedField`, `ErrorSummary`,
`AdminDialog` (native `<dialog>`, composing `Modal`), `ConfirmDialog` (type-to-confirm, composing
`Modal`/`ButtonWithConfirmation`), `StatusBanner` (persistent `aria-live`), `EmptyState`, `AdminTable`
pagination + sorting. Names are the audit's proposal; Phase 241 may rename.

## bits-ui decision: evidence and measurement

Decision rule (D-04): for each needed control, is there an accessible native/DaisyUI or in-repo form?

| Control | Today | Known need (245–247) | Accessible form available | bits-ui? |
|---|---|---|---|---|
| Combobox / searchable picker | none ad-hoc; shared `Select` autocomplete mode | category / election picker | `Select` (WAI combobox, tested) | no |
| Row-actions menu | `RowActions.svelte`: row of buttons + `Modal` | question row actions | buttons; DaisyUI `dropdown` + `<details>` or `popover` | no (unless the audit finds the menu must be a true `role=menu` with roving focus; then DropdownMenu is the one candidate) |
| Popover | none | help/hint popovers | native `popover` attribute, `Expander` | no |
| Dialog / AlertDialog | `Modal` (native `<dialog>`) | editor/confirm dialogs | `Modal` | excluded in every case (roadmap D4) |
| Tabs | shared `Tabs` | locale tabs in editor | shared `Tabs` / DaisyUI `tabs` | no |
| Reorder | none in admin | drag + keyboard reorder | repo's `sortable.svelte.ts` + move buttons | no |

Measurement (D-05), repeatable:
1. `yarn build --filter=@openvaa/frontend` (or `yarn workspace @openvaa/frontend build` after `yarn build`
   of the packages). Output: `apps/frontend/.svelte-kit/output/client/` with `.vite/manifest.json`.
2. `app.css`: the client CSS asset(s) the root layout imports (`.svelte-kit/output/client/_app/immutable/assets/*.css`
   referenced from the manifest entry for `src/app.css` / the root layout); record bytes raw and `gzip -9 -c | wc -c`.
3. Voter chunks: from the manifest, the transitive JS import closure of the voter entry nodes (root layout +
   `routes/(voters)/**` nodes); record the total raw and gzip bytes and the largest chunks, and grep the closure
   for `bits-ui` (must be 0 today and stay 0).
4. Write the exact commands / the small node script inline in `240-AUDIT.md` so Phase 241/248 re-run them.

Building runs `svelte-kit sync` and writes `.svelte-kit/`, which a concurrently running E2E dev server also
uses; in this shared tree run the build under the stack lock so it never overlaps an E2E run.

## v2.20 boundary (D-10, D-11)

Ownership table rows: Admin front page (`routes/admin/(protected)/+page.svelte`, owner v2.20 FRONT-04;
exception row: Phase 240 removed the factor-analysis `Button`, ≈6 lines; resolution at rebase: keep v2.20's
version and drop any `AdminAppFactorAnalysis` link it still has; Phase 245 adds one card late),
`Header.svelte` and `Layout.svelte` (v2.20 BAR-01; admin-content touches neither), `AdminNav.svelte`
(admin-content owns its items: 240 fixes, 245 Questions entry; v2.20 may restyle via the shared header only),
`adminApp.common.json` (v2.20; admin-content adds keys only in its own namespaced files),
migration numbers after `00026` (taken at merge, re-checked per phase and at CLOSE-04), `app_settings` keys
(v2.20 owns branding keys; admin-content adds none without coordination). The pointer line for v2.20 is text
in STATE.md for the operator to carry to `feat/voter-production-readiness`.

## Validation Architecture

| Property | Value |
|---|---|
| Unit framework | vitest (`yarn workspace @openvaa/frontend test:unit`) |
| Typecheck | `yarn workspace @openvaa/frontend check` (svelte-check, `--fail-on-warnings`) |
| E2E | Playwright via `tests/scripts/e2e-run.sh --run-dir … --no-db-reset --no-watch [--project p]` under `flock /tmp/claude-0/openvaa-stack.lock` |
| Quick run | `yarn workspace @openvaa/frontend vitest run src/lib/routes/routeConsistency.test.ts` |

| Req | Behaviour | Test type | Command |
|---|---|---|---|
| KIT-05 | nav item named by `adminApp.jobs.title` in en and fi, leads to jobs | E2E (new, red first) | `e2e-run.sh … --project admin-contestants` |
| KIT-05 | no nav item leads to factor-analysis | E2E (same test) | same |
| KIT-05 | factor-analysis key kept, documented as unbuilt with no link | unit | `vitest run src/lib/routes/routeConsistency.test.ts` |
| KIT-05 | 7 locale files carry the new title | source assertion | `grep -c '"title"' messages/*/adminApp.jobs.json` + values |
| KIT-01 | audit lists every raw-control occurrence | doc reconciliation | the audit's recorded grep re-run gives the same counts |
| KIT-01 | measured sizes recorded; no `bits-ui` in voter chunks | doc + script | the recorded manifest script |
| all | no regression | E2E full suite | `e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch` |

Wave 0 gaps: none (no new test infrastructure; the E2E fixture and message helper exist).

## Pitfalls
- Destructuring: AdminNav keeps `t`, `getRoute` destructured (stable) and `isAuthenticated` via `ctx`; do not
  touch that shape.
- Comment hygiene: the reworded `KNOWN_UNBUILT_PROTECTED_ROUTES` reason must describe the code as it is, no
  "was removed" narrative.
- Concurrency: Phase 242 edits STATE.md and ROADMAP.md concurrently; re-read before each edit; stage explicit
  paths only.
- The admin-access storageState and the admin projects run late in the suite (after the perm chain); a targeted
  `--project admin-access` run pulls its dependency chain, so expect it to take a while.

## Sources
Tree reads: the files cited above; `.planning/workstreams/admin-content/research/{STACK,PITFALLS,SUMMARY,FEATURES}.md`;
`.claude/skills/components/SKILL.md`; `tests/tests/fixtures/shared/navMenu.fixture.ts`; `tests/tests/utils/messages.ts`.
