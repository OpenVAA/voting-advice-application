# Phase 269: operator round

**Phase:** 269 StaticSettings Pruned (workstream `multi-tenant`, v2.22)
**Written:** 2026-12-17, with the plans, while the operator was away (no discuss-phase; `269-CONTEXT.md` is in assumptions style)
**How to answer:** tick one box per item. The ★ box is the recommendation, and **every plan is written at the ★**. Leave an item as it is to accept the ★. Each item names the plan and task that change if another box is ticked, so a different answer is a located edit, not a re-plan, unless it says **stop**. Every ★ is reversible: none adds a migration, and each removal can be undone by restoring the key.

Plan 269-01's first task reads this file. It stops and hands back only when a non-★ box marked **stop** is ticked. For every other non-★ box, the executor of the named task applies the named change and records it in its SUMMARY.

References: `269-RESEARCH.md` (findings F1–F7, pitfalls P1–P4), `269-CONTEXT.md` (decisions D-01–D-12). Plans: 01 page-size constant, parity test and guard repoint, `dataAdapter` removed; 02 `publisherLogo` removed, five-key and `appVersion` pins; 03 `createProject` pool check; 04 docs; 05 orchestrator full run.

---

## Open questions

### Q1. Where a locale outside the pool is refused (STATIC-06)

The database checks only the shape of a stored code; the pool (`supportedLocales`) is compiled into the frontend from `staticSettings.ts` and the instance overlay.

- [x] ★ **The application tier, no migration.** Every application writer refuses a pool-external subset or default before the request: `setProjectLocales` already does (268-10); `createProject` gains the same check through the same helper (plan 269-03). The read tier keeps dropping a stored entry outside the pool (`effectiveProjectLocales`, 268-01). A direct RPC call that bypasses the adapter can store such an entry, but it is never served. Single source of truth: the compiled pool.
- [ ] **A database-side pool.** `private.deployment_settings.supported_locales text[]` (NULL = unconstrained, so a deployment that sets nothing is unchanged), written by `seed.sql` and `infra/scripts/bootstrap-deployment.sql`; `set_project_locales` and `private.project_create` raise `22023` for an entry or default outside it; a guard holds `seed.sql`'s value equal to `staticSettings.supportedLocales`.
  - Change: **stop**. Adds one migration (the phase's one), pgTAP cases, `yarn db:types`, the bootstrap variable and its docs, and a parity guard: a new plan between 269-03 and 269-04. Migration numbers must be re-checked against v2.21's pending `00038`/`00039` first.

**Answer (operator, 2026-12-17):** the ★, "in the app only": the pool is enforced at the application tier, with no database-side pool check.

### Q2. The static logo (`publisherLogo`)

- [ ] ★ **Remove it now.** `AppLogo` shows the project's app-customization `publisherLogo`, else the bundled OpenVAA logo; criterion 1's five keys hold at this round's close. The per-project logo already exists on this branch; v2.20's schema has no static logo either. `deploy-nuortenvaalikone` does not set it (plan 269-02).
- [ ] **Hold it with STATIC-04/05** until v2.20 BRAND-03 lands on this base.
  - Change: plan 269-02 Task 2 is not executed (its SUMMARY says why); Task 1's five-key pin becomes a six-key pin naming `publisherLogo` as held; plan 269-04 keeps the logo rows of the docs; criterion 1 stays open with STATIC-04/05.
- [ ] **Accept and ignore it** in an overlay, with a build warning.
  - Change: plan 269-02 Task 2, the resolver strips `publisherLogo` with `console.warn` instead of throwing; one resolver case flips from "throws" to "warns and drops".

### Q3. An overlay that still sets a removed key

- [ ] ★ **A named build error** for `dataAdapter` and `publisherLogo`, one sentence naming the replacement (`SUPABASE_PAGE_SIZE` in the frontend, held equal to `max_rows`; the project's app-customization logo), checked before the merge (plans 269-01 Task 2, 269-02 Task 2).
- [ ] **The strict schema's generic unknown-key error** only.
  - Change: plans 269-01 Task 2 and 269-02 Task 2 delete the named check; the resolver cases assert the generic message naming the key.

### Q4. The page-size constant's name and home (STATIC-03)

- [ ] ★ `SUPABASE_PAGE_SIZE` in `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts`, beside its only readers (the Supabase data provider and admin writer) (plan 269-01).
- [ ] A member of `apps/frontend/src/lib/utils/constants.ts`.
  - Change: plan 269-01 Tasks 1–2, the path in the guard, probe and test; the line reader reads a member line `SUPABASE_PAGE_SIZE: <digits>,` instead.

### Q5. Which test holds the page size equal to `max_rows`

- [ ] ★ **Both:** a new frontend unit test that imports the constant and reads both `max_rows` values, and the existing three-way parity guard and hosted probe repointed to the new file. Each seen failing on a planted mismatch (plan 269-01).
- [ ] **The repointed guard and probe only** (they already compare three ways, by a text line read).
  - Change: plan 269-01 Task 1 drops `pageSize.parity.test.ts`; its negative control is made on the guard's gate test instead.

### Q6. STATIC-04 and STATIC-05 while v2.20 BRAND-01/02 are not on this base

- [ ] ★ **Hold.** No implementation this round; REQUIREMENTS keeps them Pending; the phase stays open; plans 269-06 onward are written after a rebase brings BRAND-01/02 (checked 2026-12-17: complete on `origin/feat/voter-production-readiness` `532b5f947`, not ancestors of `HEAD`).
- [ ] **Port BRAND-01/02 here.**
  - Change: **stop**. v2.20 owns branding (ROADMAP § Contact with other milestones); a port is a re-plan and a cross-milestone decision.

### Q7. When this round's full E2E run happens

- [ ] ★ **Now**, in plan 269-05 after 269-04 (`269-full`, then `269-full-consent-free`), judged against `268-full` (1127) with delta 0, because this round changes product code. The held plans make their own full run later.
- [ ] **Once, when the whole phase closes** (after STATIC-04/05).
  - Change: plan 269-05 Task 2 is deferred; its SUMMARY records the targeted runs only, and STATE says the round is not E2E-closed.

---

## Decisions recorded without a question

- No new user-facing string (the static logo tier's `alt` fallback goes with the tier; no message key is added or removed), so no locale catalogue changes.
- No migration; `assert:migrations-frozen` unaffected.
- `.planning/research/multi-tenant/config-audit-check.mjs` and `CONFIG-AUDIT.md` are left as the Phase 260 snapshot.
