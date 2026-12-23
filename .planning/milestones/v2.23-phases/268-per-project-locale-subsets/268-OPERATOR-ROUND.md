# Phase 268: operator round

**Phase:** 268 Per-Project Locale Subsets (workstream `multi-tenant`, v2.22)
**Written:** 2026-12-15, with the plans
**How to answer:** tick one box per item. The ★ box is the research's recommendation, and **every plan is written at the ★**. Leave an item as it is to accept the ★. Each item names the plan and task that change if another box is ticked, so a different answer is a located edit, not a re-plan, unless the item says otherwise.

Plan 268-01's first task reads this file. It stops and hands back only when a non-★ box is ticked whose change is marked **stop** below (a change the plans do not already cover). For every other non-★ box, the executor of the named task applies the named change and records it in its SUMMARY.

Research references are to `268-RESEARCH.md` (Open Questions 1–8, Assumptions A1–A7, the spike E1–E7). Plans: 01 the pure i18n core (routing functions, effective subset, scope accessors); 02 SQL (reader, writer, audit, the two mail readers); 03 the server memo and handle of `{defaultLocale, locales}`, the root data; 04 the routing switch (`custom-project` strategy on both sides, the generalised prefix redirect, the HTML root); 05 app-owned href building, the switcher and the i18n context; 06 the admin question and category surfaces and readiness; 07 the admin entity form, the identity-provider refusal and the OIDC flow locale; 08 hidden translations filtered from the fallback; 09 the Edge Functions' mail locale; 10 the admin-writer method and the memo refresh; 11 the `perm-locale-subset` E2E spec; 12 docs, skills and `CLAUDE.md`; 13 the orchestrator's full run.

**Phase 265 first.** Phase 265 is executed before any 268 plan. Every 268 plan is written against the tree 265's plans leave: `locals.projectId` from the resolution handle, `renderHtmlRoot` in `hooks.server.ts` (265-04), `projectId` in the root data with its projectless branch (265-05), `createReader(event)` on the default-locale handle (265-06), the Admin App under `routes/admin/[[project=uuid]]/(protected)/` (265-09) and `namedProjectHandle` before the default-locale handle (265-10). Each plan's first task re-reads its files and records any path that differs from the plan.

---

## Open questions

### Q1. The routing mechanism (research Open Question 1, the spike)

- [x] ★ **C:** Paraglide compiled with `strategy: ['custom-project', 'baseLocale']`; one server and one client `custom-project` strategy over one pure `localeOfPath`; an app-owned `localizeHref`; one 307 redirect for the default's own prefix and for a prefix outside the subset; the project's default served at `/` (plans 268-01, 268-04, 268-05).
- [ ] **B:** always-prefixed URLs, `/` → 307 `/<project default>/`.
  - Change: criterion 1's wording narrowed by the operator; every unprefixed URL in specs and mails changes; `urlpattern-polyfill` enters the client bundle. **stop** (re-plan of 04, 05 and 11).

### Q2. Who may change a project's subset (research Open Question 2)

- [x] ★ `set_project_locales(project, locales, default)` gated on `project.edit_project_settings` (the project's admins, its account's admins, a global admin: the holders of `default_locale` today), one `project.locales` audit row per change, adapter method `setProjectLocales` refusing entries outside the pool; no Admin App page (plans 268-02 Task 1, 268-10 Task 1).
- [ ] **`account.manage_projects`** (account and global admins only, like `features`).
  - Change: plan 268-02 Task 1, the permission literal in `set_project_locales` and the identities of its authority rows in `95-project-locales.test.sql` (a project admin moves from "lives" to `42501`); plan 268-10 Task 1, the method's TSDoc.

### Q3. Does "hides" filter the last fallback tier? (research Open Question 3)

- [x] ★ **Yes.** `pickLocalized` and `getLocalized` take the offered locales; `translateObject` and the data adapters consider only the project's locales, so a field written only in a removed locale renders empty and returns when the locale is added back. SQL `get_localized` (admin sort keys, mail variables) is left as it is (plan 268-08; asserted in plan 268-11 Task 2).
- [ ] **No:** hide only from the switcher, the inputs and readiness.
  - Change: plan 268-08 is not executed (its SUMMARY records why); plan 268-11 Task 2 replaces the voter-side "text only in the removed locale disappears" assertion with the admin form's sv input disappearing and returning.

### Q4. Keep the `cookie` strategy? (research Open Question 4)

- [x] ★ **Drop it:** `['custom-project', 'baseLocale']`. Nothing in the tree reads `PARAGLIDE_LOCALE`; with the custom strategy the cookie could only answer while routing is unknown, i.e. wrongly (spike E7). `CLAUDE.md`'s routing sentence is rewritten (plans 268-04 Task 1, 268-12 Task 2).
- [ ] **Keep it:** `['custom-project', 'cookie', 'baseLocale']`.
  - Change: plan 268-04 Task 1, one array entry and a unit case pinning that the custom strategy answers before the cookie; plan 268-12 Task 2, the sentence names the cookie.

### Q5. Memo window for the subset and the default (research Open Question 5)

- [x] ★ **10 s** window (stale-while-revalidate), the same 2 s bound on a project's first read, the last good value kept on a failed refresh; `forget(projectId)` drops a project's entry, and the server helper `setProjectLocalesAndRefresh` calls it after a successful `setProjectLocales` (plans 268-03 Task 1, 268-10 Task 2). The E2E spec polls up to 30 s after each change (268-11).
- [ ] **60 s** (as the default-locale memo has today).
  - Change: plan 268-03 Task 1's default `maxAgeMs`; plan 268-11 Task 2, the polls grow to 75 s each and the spec sets `test.setTimeout(240_000)`.

### Q6. What counts as "a value in an unknown locale is refused" (research Open Question 6)

- [x] ★ A locale outside the **project's subset** in a server-validated JSON input is refused (the identity-provider registration body: 400, nothing written); form posts read only the subset's fields (others ignored, as every unknown field is); stored hidden keys are kept by merge; no database refusal (plan 268-07 Task 2).
- [ ] **Outside the pool only** (a pool locale outside the subset is accepted and stored hidden).
  - Change: plan 268-07 Task 2 keeps the pool in the identity-provider endpoint; its unit case "a name in `sv` with `sv` outside the subset is refused" becomes "accepted".

### Q7. Order of the offered locales (research Open Question 7)

- [x] ★ Pool order (`supportedLocales` order) for the switcher and the inputs; the project's default first in the admin question and category forms and readiness reasons (plans 268-01 Task 2, 268-06 Task 1).
- [ ] **The stored order** of `projects.locales`.
  - Change: plan 268-01 Task 2, `effectiveProjectLocales` keeps the stored order (one unit case flips).

### Q8. E2E placement of the subset spec (research Open Question 8, Pitfall 6)

- [x] ★ A new Playwright project `perm-locale-subset` that depends on `perm-closed-project`, so it runs after every other spec of the suite. The spec seeds its own data in `beforeAll` and restores `locales = NULL, default_locale = 'en'` in `afterAll`; the next run's global setup restores the same (two layers). Red-first and iteration runs use a new wrapper flag `--no-deps`; the plan's green proof is a targeted `--project perm-locale-subset` run, which is the whole suite plus the spec (plan 268-11).
- [ ] **A second seeded project and a second dev server** for the spec.
  - Change: harness work that belongs to Phase 273's `host` mode. **stop**.

---

## Choices the plans make that the research left to the planner

### P1. The plan split

- [x] ★ The research's seven plans become twelve executor plans and the orchestrator's thirteenth: its plan 03 (server and browser routing) is split into 03 (memo, handle, root data), 04 (the strategy switch and the redirect) and 05 (href building, the switcher, the context); its plan 04 (surfaces) into 06 (admin questions and readiness), 07 (entity form, identity provider, OIDC) and 08 (the hidden-translation filter); its plan 07 into 11 (E2E), 12 (docs) and 13 (full run). No plan carries more than three tasks or about fifteen files. Plans run one at a time in plan order on the main checkout.
- [ ] Fewer, larger plans.
  - Change: re-plan. **stop**.

### P2. Targeted E2E for the plans that change every request, and the named projects of the others

- [x] ★ Plans 268-03 (the locale handle serves every request), 268-04 (the strategy, the redirect and the HTML root serve every page), 268-05 (`buildRoute`, the i18n context and the switcher in every navigation serve every route) and 268-08 (every adapter localization pick serves every page that shows data) each make their targeted run as `--project perm-closed-project`, whose setup depends on every leaf, so the run is the whole suite (about 1125 tests, about 60 minutes here), as Phase 265's operator round Q8 decided for its hooks plans. Every other plan runs the named projects in its `<verification>`, which include every project whose tests drive a route or helper the plan changes: 268-02 adds `perm-localisation-positive` (account-access mail in a candidate's locale); 268-07 adds `admin-a11y-scan` and `admin-nomination-review` (the admin entity page); 268-09 adds `perm-localisation-positive`, `admin-nomination-review`, `admin-contestants` and `contestant-journey` (contestant-admin and account-access mail).
- [ ] **Named projects only** for 268-03, 268-04, 268-05 and 268-08 (for 03/04: `voter-locale-prefix`, `voter-journey`, `contestant-email-registration`, `contestant-password-recovery`, `admin-account-flows`, `auth-service-contract`; for 05 and 08: the six projects already listed in their `<verification>` plus `perm-localisation-positive`).
  - Change: the `<verification>` and the last task of plans 268-03, 268-04, 268-05 and 268-08 list those runs instead; a red outside them surfaces only at plan 268-13. The added named projects of 02, 07 and 09 stay in either case.

### P3. How the spec of plan 268-11 is seen red first

- [x] ★ The spec is written after the code it tests, so "red first" is a planted control: with `createProjectLocalesReader` temporarily answering `null` (the static fallback), every test of the spec fails in one `--no-deps` run; the control is reverted and the same `--no-deps` run is green; then the targeted whole-suite run. The wrapper gains `--no-deps` (passed to Playwright, recorded in `env-posture.txt`), so these iterations cost minutes, not an hour (plan 268-11 Tasks 2 and 3).
- [ ] **No new wrapper flag:** the red control and the green proof are each a whole-suite `--project perm-locale-subset` run.
  - Change: plan 268-11 drops `tests/scripts/e2e-run.sh` and `tests/README.md` from its files; Task 3 makes two whole-suite runs (about two hours).

### P4. The context's `locales` is fixed at context init (accepted residue)

- [x] ★ `initI18nContext()` takes `getProjectLocales()` once, as a plain array, because five components destructure `locales` from the context (the Context Destructuring Rule forbids a reactive member there). On the central host (Phase 265), a client-side navigation from one named project's Admin App page to another's keeps the first project's offered list until the next full page load; the language switcher always reloads. Phase 271's project switcher should reload the document. Recorded in the docs (plan 268-12 Task 1).
- [ ] **Make `locales` reactive.**
  - Change: every destructure of `locales` from the i18n or app context is rewritten to `ctx.locales`, and the context type changes. **stop** (new plan).

### P5. A prefix the project does not serve

- [x] ★ A GET or HEAD whose first path segment is the project's default locale, or a compiled locale outside the project's subset, answers 307 to the same path without the prefix, query kept, leading slashes collapsed (`//evil.example` can never be a target). Any other method is served where it was sent, in the project's default locale. 307 rather than 308, because the subset changes at run time (plan 268-04 Task 2).
- [ ] **404 for a prefix outside the subset.**
  - Change: plan 268-04 Task 2, the redirect target function answers `'not-found'` for an outside prefix and the handle answers a 404; two unit cases flip; plan 268-11 Task 2's `/sv/…` assertion expects 404.

### P6. The memo's reader

- [x] ★ One anon-readable definer function `project_locale_settings(uuid)` answering `{defaultLocale, locales}`; the frontend reader method `SupabaseDataProvider.getProjectLocaleSettings()` replaces `getProjectDefaultLocale()` (whose only caller was the memo). SQL `project_default_locale(uuid)` stays: `508` and `509` call it (plans 268-02 Task 1, 268-03 Task 1).
- [ ] **Two readers** (keep `project_default_locale` for the default, add one for the list).
  - Change: plan 268-03 Task 1 reads both per refresh (two RPCs per window per project).

---

## Informational (no choice)

- **One migration, one pgTAP file.** `00042_per_project_locales.sql` (the next free number on this tree; Phase 265 adds none; plan 268-13 re-checks it at merge) and `95-project-locales.test.sql`.
- **Expected E2E delta:** `+N` in the new `perm-locale-subset` project only (N recorded by plan 268-11); every other project 0. Plan 268-13 judges `268-full` against the last full run on record (`265-full` once Phase 265 has made it, else `restack-mt-full`, 1125/1125) plus the summed deltas.
- **The question interchange has no caller in the application.** `parseQuestionInterchange` is called only by dev-seed's CLI, which seeds a project it is told about and reads no project's subset. Its existing `options.locales` stays the hook for a downstream import page; no 268 plan changes it.
- **Revision 1 (checker round, 2026-12-15).** P2 ★ widened to plans 268-05 and 268-08 and to the named projects of 268-02, 268-07 and 268-09; the hide-not-delete half of criterion 4 is seen red on planted controls (a key-stripping `set_project_locales` in 268-02, a key-dropping `mergeLocalizedField` in 268-06 and 268-07); plan 268-08 has three tasks; plan 268-12 depends on 268-06, 268-07 and 268-11 (waves: 01, 02 | 03, 09 | 04 | 05, 06, 07, 08, 10 | 11 | 12 | 13); the wrapper refuses `--no-deps` without `--project`, and plan 268-13 rejects any `no_deps=1` run as a plan's targeted evidence.
- **Not in this phase:** an Admin App page to edit a project's subset (downstream, SEAM-01); refusing a pool-external entry in SQL (Phase 269, STATIC-06; 268 refuses it in the adapter and ignores it at read time); mail origin, sender display name and reply-to (Phase 270); hreflang and sitemaps (none in the tree). `src/error.html` keeps `lang="en"`: it is served only when the root layout itself fails.
- **Phase 270 meets this phase in `_shared/mailTemplates.ts`:** 268-09 adds the `locales` member to `MailSettings` and `parseMailSettings`; 270 adds `senderName` and `adminContact` to the same function. Whichever lands second merges both members.
- **Phase 269 hand-over:** `effectiveProjectLocales` already treats `supportedLocales` as the pool and drops a stored entry outside it (logged once per project); 269's STATIC-06 adds the SQL refusal and the overlay documentation.
- **Phase 273 hand-over:** the locale memo is keyed by `locals.projectId` and built through `createReader(event)`, so host mode needs no locale change; a two-host E2E can assert two projects' defaults at `/`.
