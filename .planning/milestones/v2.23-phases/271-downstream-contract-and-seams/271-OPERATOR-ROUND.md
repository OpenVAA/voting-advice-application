# Phase 271: operator round

**Phase:** 271 Downstream Contract and Seams (workstream `multi-tenant`, v2.22)
**Written:** 2026-12-18, with the plans, by a planning subagent of the main session (no discuss-phase; `271-CONTEXT.md` is in assumptions style).
**How to answer:** tick one box per item. The ★ box is the recommendation, and **every plan is written at the ★**. Leave an item as it is to accept the ★. Each item names the plan and task that change if another box is ticked, so a different answer is a located edit, not a re-plan, unless it says **stop**.

Plan 271-01's first task reads this file (Q1–Q19). It stops and hands back only when a non-★ box marked **stop** is ticked. For every other non-★ box, the executor of the named task applies the named change and records it in its SUMMARY.

**Hard to reverse, and therefore stop items wherever they appear:** a downstream file location outside `instance/` (Q1), a merged route directory (Q2), a projectless chooser route or any default selection UI upstream (Q6), a database table for downstream settings (Q9), an open import surface (Q11), the fixture overlay in the default suite (Q14), downstream pages in the Voter or Contestant App (Q18), a monolithic-page-only layout (Q19). The ★ answers themselves are reversible: the phase adds one route, one Vite plugin, two aliases, one optional settings member, one guard and a test fixture, and changes no stored row, no migration, no Edge Function and no deployment variable a deployment must set.

References: `271-RESEARCH.md` (F1–F12, A1–A6, P1–P13), `271-CONTEXT.md` (D-01–D-19). Plans (renumbered by Revision 1, after the independent check split the old 271-01 in three): 01 the overlay directory and the Turborepo inputs; 02 the reserved names, the public import modules and the scanner; 03 the admin-extension Vite plugin; 04 the dispatcher route, navigation and project selection; 05 `ext.` message namespaces; 06 the `ext` settings member and the static prefix; 07 central-host landing clean-ups; 08 the contract document and its guard; 09 the fixture; 10 the fixture's E2E project; 11 docs and skills; 12 orchestrator close.

---

## Open questions

### Q1. Where a downstream's files live (SEAM-01, SEAM-02)

The one real downstream may add files only under `instance/**` and a few named paths (`deploy-nuortenvaalikone` `.claude/rules/nuorten-2027.md`).

- [ ] ★ **Under the overlay directory only** (`instance/admin/**`, `instance/messages/`, `instance/static/ext/**`), served by one upstream dispatcher route and a build-time registry (D-01, D-03–D-05). Works for that downstream's allowlist and for `vaa-saas` alike; extends the overlay the README already promises ("adding files here only").
- [ ] **A reserved directory inside upstream's route tree** (`apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/ext/**`, native SvelteKit routes).
  - Change: **stop**. A downstream would add files inside upstream directories, which `deploy-nuortenvaalikone`'s guard refuses; plans 01–04, 08, 09 rewritten.
- [ ] **A separate npm package the frontend mounts by configuration.**
  - Change: **stop**. A package, a configuration entry the downstream must edit, a different contract; every plan changes.

### Q2. How a downstream page is served (SEAM-02)

- [ ] ★ **One dispatcher route** `/admin/[[project]]/(protected)/ext/[extPage]/[...extRest]` over two virtual modules generated at configuration load, every page component imported eagerly so server rendering shows it (D-04, D-05). Plans 271-02, 03, 04.
- [ ] **Lazy client imports** of the page components.
  - Change: plan 271-04 Task 1 imports with `{#await}`; the server-rendered page shows only a loading state and the E2E waits for hydration. Not stop.
- [ ] **A merged copy of the route tree** (the `instance/static` technique applied to `src/routes`).
  - Change: **stop**. Breaks relative imports, generated `$types` and dev HMR of upstream routes; replaces plans 01–04.

### Q3. The reserved URL prefix (SEAM-01)

- [ ] ★ **`ext`** (`/admin/ext/<page>`, `/admin/<project>/ext/<page>`), defined once in `apps/frontend/extensionContract.js` (D-06, D-17).
- [ ] **`x`** or **`plugins`**.
  - Change: the constant in 271-02 Task 1, the route directory in 271-04 Task 1, the docs block in 271-08, the fixture's links in 271-09/10. Not stop.

### Q4. A page's server half (SEAM-02)

- [ ] ★ **`page.server.ts` exports `load` and named `actions`; the dispatcher runs a `load` only after the protected layout admits the caller, and every action only after the admin gate; a `default` action is refused at build** (D-05; P1, P2, P12).
- [ ] **Loads only, no actions.**
  - Change: 271-04 Task 1 drops `actions`; 271-09's fixture action and 271-10's action test go. Not stop.

### Q5. Navigation entries (SEAM-02)

- [ ] ★ **`instance/admin/nav.json`**: `{ page, label, icon }` entries (≤ 12), validated at build, after upstream's entries, signed-in only (D-07).
- [ ] **A TypeScript module** (entries computed at run time).
  - Change: 271-02 Task 2 scans `nav.ts` and 271-03 serves it; validation at run time; 271-08's surface lines change. Not stop.
- [ ] **A `requires` permission field** per entry.
  - Change: 271-02 validates it against the permission enum; 271-04 hides an entry the caller's grants on the project lack. Not stop.

### Q6. The Admin App's project selection (SEAM-02)

- [ ] ★ **An optional `instance/admin/ProjectSelection.svelte`** rendered at the top of the Admin navigation with `{ projects, currentProjectId, hrefFor }`; the projects are the caller's admin projects this deployment serves (single: the pinned one; host: every one, archived ones marked), read by the protected layout only when a component is registered; every link reloads the document; the default landing stays the first project (now live first, sub-path kept, Q15) (D-08). No selection UI ships upstream.
- [ ] **Also a landing hook** (a downstream page for a projectless `/admin`).
  - Change: 271-02 accepts `landing` in `nav.json`; 271-07 redirects to it. Not stop.
- [ ] **A projectless chooser route on the central host, or a default switcher upstream.**
  - Change: **stop**. Upstream multi-project UI, against the boundary ruling.

### Q7. Message namespaces (SEAM-01)

- [ ] ★ **Top-level keys beginning `ext.` in the existing `instance/messages/<locale>.json` are new namespaces**: present in the static default locale, the same keys and placeholders wherever else present, filled from the default locale for a compiled locale that lacks them; upstream never uses `ext.` (D-10).
- [ ] **Separate files** `instance/messages/<locale>/ext.<name>.json`.
  - Change: 271-05 Task 1 scans the directory form; README and contract text in 271-08/11. Not stop.
- [ ] **Every compiled locale required** (no filling).
  - Change: 271-05 refuses a missing locale; the fixture already ships seven. Not stop. A downstream offering three languages would have to write seven.

### Q8. Typing a downstream key

- [ ] ★ **`$extension`'s `t` accepts `\`ext.${string}\`` beside `TranslationKey`**; nav labels checked at build; a missing key renders as the key (D-11).
- [ ] **A generated key union for the overlay** (written into `apps/frontend/.instance/`).
  - Change: 271-05 Task 2 generates the union; the fixture's tsconfig includes it. Not stop.

### Q9. Downstream settings (SEAM-01)

- [ ] ★ **One optional member `ext` of the stored settings** (any JSON object, passed through, never read by upstream, as public as the rest of the row; no database change) (D-12). Checked against v2.20 and v2.21's schemas: neither has or plans `ext`.
- [ ] **No settings seam**: the contract says a downstream keeps its settings in its own tables.
  - Change: 271-06 Task 1 is dropped; the contract line changes. Not stop.
- [ ] **A per-project `extension_settings` table with RLS.**
  - Change: **stop**. A migration, RLS and pgTAP (`00048`, `99a-`), beyond the phase.

### Q10. Static assets

- [ ] ★ **New assets under `instance/static/ext/**`**, served at `/ext/…`; upstream ships no `static/ext/` (D-13).
- [ ] **Any new path** (no prefix).
  - Change: 271-06 Task 2 and the guard's reservation drop; a future upstream asset may then collide. Not stop.

### Q11. The import surface

- [ ] ★ **Two re-export modules behind two kit aliases, `$extension` and `$extension-server`, are the only upstream code a downstream imports** (D-14). The names avoid a prefix relation so neither alias shadows the other.
- [ ] **Other alias names** (for example `$openvaa/admin`, `$openvaa/admin-server`).
  - Change: `kit.config.js` and `vitest.config.ts` in 271-02 Task 1, the docs block, the fixture's imports. Not stop.
- [ ] **No surface: a downstream imports whatever it needs by path.**
  - Change: **stop**. Nothing could be held stable or guarded; SEAM-01's guard would watch nothing.

### Q12. The guard (SEAM-01)

- [ ] ★ **`yarn assert:downstream-contract` in `lint:check`**: regenerated surface lines compared with the docs page's marked block, plus the reservations; negative controls in `scripts/tests/extensionContractGate.test.ts` (D-16).
- [ ] **A frontend unit test only.**
  - Change: 271-08 Task 1 moves the check into `apps/frontend/src/lib/extension/contract.test.ts`; not wired into `lint:check`. Not stop.

### Q13. How the fixture is switched on

- [ ] ★ **`OPENVAA_INSTANCE_DIR`**, read by the frontend's overlay readers (messages, static, admin); a non-default directory holding `staticSettings.json` is refused (D-01).
- [ ] **The wrapper copies the fixture into `instance/` for the run and removes it after.**
  - Change: 271-01 drops the variable; 271-10 Task 1 copies and traps. Not stop; a crashed run leaves files that break the upstream suites.
- [ ] **The `@openvaa/app-shared` build honours the variable too** (staticSettings from the named directory).
  - Change: 271-01 Task 2 adds it to `packages/app-shared/tsup.config.ts` and the root Turborepo `env`. Not stop.

### Q14. The fixture's place in the suite (SEAM-03)

- [ ] ★ **An opt-in project, `downstream-fixture`, with its own close run `271-full-downstream`**; the default suite unchanged (delta 0) (D-19).
- [ ] **The fixture overlay on in every E2E run.**
  - Change: **stop**. Every admin spec would run against a navigation and catalogue upstream does not ship; the full-run baseline and many title pins change.

### Q15. 265's deferred review items (WR-03, WR-08, IN-02..IN-05)

- [ ] ★ **Fixed here** (D-09 in 271-04, D-18 in 271-07), as `265-REVIEW-FIX.md` assigned them.
- [ ] **Deferred to Phase 273.**
  - Change: 271-07 is dropped and 271-04 Task 2 keeps the load as it is; the hand-over names them. Not stop. WR-08 then makes `/admin/ext/<page>` without a project land on the project home in host mode.

### Q16. A CI job for the fixture

- [ ] ★ **None.** The guard runs in `lint:check` (CI); the fixture's build and E2E are gates of 271-10. A new upstream workflow would arrive enabled at the downstream and need its operator's attention.
- [ ] **A job building the fixture.**
  - Change: a workflow edit in 271-09 (an existing workflow, not a new file). Not stop.

### Q17. The central-host recovery gap (Phase 270 Q8; informational)

- [ ] ★ **Out of this phase.** An Admin App recovery asked from the central host itself names no project and stays refused; Phase 272 or downstream.
- [ ] **Here.**
  - Change: a new plan touching `account-access`; Edge Functions change, so `271-full-edge-host` joins the close. Not stop, but a different phase's work.

### Q18. Downstream pages outside the Admin App

- [ ] ★ **Not in this contract version.** The contract reserves nothing in the Voter or Contestant App.
- [ ] **Reserve `/ext/` in the Voter App too.**
  - Change: **stop**. Routing, locale and gate rules of a public app; a new phase.

### Q19. How a downstream page is composed (SEAM-02; added by Revision 1, finding B-02)

The first plan set allowed only `nav.json`, `ProjectSelection.svelte` and `pages/` in `admin/`, and only `Page.svelte` and `page.server.ts` in a page directory: no shared component, sub-component or server helper. A real multi-project Admin UI needs them, and a file placed elsewhere under `instance/` would be outside the Tailwind source and the server-only protection.

- [x] ★ **Pages may compose shared modules under `instance/admin/lib/**` and their own directory** (any depth, `.svelte`/`.ts`/`.json`, symbolic links refused; only `Page.svelte` and `page.server.ts` are reserved names in a page directory). The Tailwind `@source` names the whole `admin/` tree; every `*.server.*` file and anything under a `server/` directory is refused in the client build by the plugin; the fixture has one shared component and one server helper. Answered at ★ by the orchestrator on 2026-12-18 (reversible). Plans 271-02 Task 2, 271-03, 271-08, 271-09.
- [ ] **Monolithic `Page.svelte` only** (one file per page, plus `page.server.ts`).
  - Change: **stop**. A scope reduction of SEAM-02; 271-02's scanner rules, 271-03's source line and refusal, the contract and the fixture rewritten, and the limitation recorded in the contract.

---

## Answers applied

(Filled by 271-01 Task 1 and each named executor.)
