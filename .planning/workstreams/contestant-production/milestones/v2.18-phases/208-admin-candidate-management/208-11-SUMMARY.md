---
phase: 208-admin-candidate-management
plan: 11
subsystem: docs-and-phase-gate
tags: [docs, skills, e2e, phase-gate, contestant-context, fix-05]
requires:
  - 208-01..208-10 (everything the docs describe and the full run proves)
provides:
  - "Contestant App: `selectedEntity` takes the names of the entity-level read, so the home greeting and the menu heading follow an admin's rename on the next in-entity navigation (fix of the 208-10 deferred item)"
  - developer guide sections on the Admin App's contestant screens, the contestant-admin function and IDENTITY_MATCH_MASK, the address-change notice, and the hosted IDENTITY_MATCH_MASK secret
  - tests/README.md admin-contestants row and paragraph, version-guard spec, scan entries
  - database skill references for admin_audit_log, the admin RPCs, the new write signatures, OV007
  - evidence/208-11-full-run.md (PHASE_E2E=green, 911/911 reconciled)
affects: [208-VERIFICATION, 208.1, 209]
tech-stack:
  added: []
  patterns:
    - "A context accessor derived from a user-level load that does not rerun inside an entity overlays the entity-level read's fields, returning the listed entry unchanged when the read is of another entity or absent"
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/208-admin-candidate-management/evidence/208-11-full-run.md
  modified:
    - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.ts
    - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.test.ts
    - apps/frontend/src/lib/contexts/contestant/contestantContext.type.ts
    - tests/tests/specs/admin/admin-contestants.spec.ts
    - apps/docs/src/routes/(content)/developers-guide/admin-app/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/edge-functions/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/email/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md
    - tests/README.md
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
    - .claude/skills/database/rls-policy-map.md
    - .planning/todos/pending/2026-10-08-admin-ui-first-update-the-most-crucial-admin-features.md
    - .planning/workstreams/contestant-production/phases/208-admin-candidate-management/208-VALIDATION.md
    - .planning/workstreams/contestant-production/phases/208-admin-candidate-management/deferred-items.md
    - "8 files reformatted by prettier, whitespace only (two nomination-editor pages, 110/507 schema, pgTAP 64/65/66, assert-project-scoped-queries.mjs)"
decisions:
  - "The stale greeting/menu name is fixed in the contestant context, not by making the protected layout depend on CONTESTANT_ENTITY_DEPENDENCY: that load runs the gates, the grant read and the locale write, and is documented not to rerun between pages of one entity"
  - "selectedEntity overlays only the names (first/last name, name, short name) of page.data.contestantUserData.entity onto the listed entry, matched by type and id; a failed refresh or another entity's read falls back to the list"
metrics:
  duration: ~1h50m
  completed: 2026-12-03
  tasks: 2 (+ the required first step)
  files: 24
---

# Phase 208 Plan 11: Docs, the stale-name fix and the closing full run Summary

The Contestant App's home greeting and menu heading now follow an administrator's rename on the next in-entity navigation, proved red then green in the browser. The developer docs, `tests/README.md` and the database skill describe what Phase 208 delivered, and the phase's closing full run is green and reconciled: 911/911 against `merge-kit3-full` plus the summed deltas.

## The required first step: the stale-name defect (208-10 deferred item)

- **Root cause.** `ContestantContextProvider.#selectedEntity` was found in `page.data.entities`, the user-level list from `contestant/(protected)/+layout.server.ts`. That load reruns only when the selected entity changes, and the FIX-05 refresh (`invalidate(CONTESTANT_ENTITY_DEPENDENCY)` in the entity layout's `afterNavigate`) reruns only the entity-level load, so `page.data.contestantUserData.entity` was fresh and the list was not. The greeting (`+page.svelte` → `descriptor.greetingName(selectedEntity)`) and the menu heading (`ContestantNav` → `userEntityDisplayName(selectedEntity, …)`) both read `selectedEntity`. It was not a destructure or `dataRoot` alias trap: both read `contestantCtx.selectedEntity` reactively, from a source the refresh never updated.
- **Fix** (`0c714557d`). `#selectedEntity` passes the listed entry through `withReadNames(listed, page.data.contestantUserData?.entity)`. When the read is the same entity (type and id), the entry takes its first/last name, or its name, plus its short name, and keeps every other member. Otherwise, or when nothing differs, the listed entry comes back unchanged. The type doc of `selectedEntity` says so. Two unit tests: the names follow the entity-level read through a rerun, and an organisation read under the same id, or a failed read, leaves the list's names. Without the fix, the first test is red.
- **E2E** (`43c23d4cd`). 208-10's rename test, rewritten in place (+0 tests). After the admin's save and the navigation to the profile, it opens the menu and asserts the entity heading names "Renamed". It then goes home through the menu and asserts the greeting `h1` is "Renamed" and does not contain "Fixable". The no-reload mark is checked last. New title: `fields: an admin renames the contestant, and the contestant sees it in the profile, the menu heading and the home greeting without a reload`.
  - Red: `tests/e2e-runs/208-11-rename-red`, at `e8ab73a1e` plus the rewritten spec. 1 failed, 36 passed. The heading read `candidate: Fixable Contestant Delta` while the profile already showed the new first name. The greeting comes after it in the test; 208-10's `208-10-trial-1` had measured it stale ("Hello, Fixable!").
  - Green: `tests/e2e-runs/208-11-rename-green` at `0c714557d`, 37/37, exit 0, no void marker.
  - Other projects whose tests drive `selectedEntity` (every Contestant App project, e.g. `contestant-entity-selection`, which asserts the menu heading, and the `perm-*` contestant projects): covered by the full run below, not by separate targeted runs.
- The item is removed from `deferred-items.md`.

## Task 1: docs, skill references, todo (`970198bec`, `e048af022`)

- Admin App guide: a "Contestants" section covering the list, the account fixes, the entity fields, the version guard, the history, and who may use them (`project.edit_entities` holders).
- Edge Functions guide: now four functions, with a `contestant-admin` table row and section (gate order, the six operations, what it logs and never logs, `IDENTITY_MATCH_MASK` with its default and the Terraform attribute, deployed with the others, JWT verified by the gateway). The `_shared/` list and the environment table are updated.
- Email guide: "The address-change notice" (both addresses, no link, the account's locale, a failed notice keeps the change).
- `tests/README.md`: the `admin-contestants` row and paragraph (reserved rows, personas, no teardown, why it is in `PERM_CHAIN_ANCHOR`, the rename test). Also `perm-candidate-editing`'s `version-guard.spec.ts` and `bumpEntityVersion`, the 14 admin scan entries and the fixture entry.
- Database skill: `SKILL.md` now says "The seven refusals", with `OV007` (the functions that raise it, when, `REFUSAL_CODES.entityChanged`). `OV002`'s list gains `update_entity_properties`, and a sentence maps `OV007` → `changed` for the writers. `schema-reference.md` gets `admin_audit_log`, the `upsert_answers` / `update_entity_properties` rows and an "Admin contestant functions" table. `rls-policy-map.md` gets the audit policy, policy counts 94/109 (measured) and an authority section.
- Source todo: a dated progress note (delivered: ADMIN-04; owed: act-as in 208.1 / ADMIN-07, nominations and party confirmation in 209). It stays pending, and the TOU-F01 todo is unchanged.

## Task 2: the closing full run (`e9a25b640`)

- `flock … 'openvaa-stack-up && yarn db:reset && openvaa-stack-up'`; migrations 00001..00015 applied before and after. pgTAP: 76 files, 3382 tests, green.
- `tests/e2e-runs/208-full` at `e048af022`: **911 passed**, 0 failed, 0 did not run, 0 flaky, 0 skipped; wrapper exit 0; no void marker; restore ok.
- Reconciliation against `merge-kit3-full` (872): `admin-contestants` 0 → 35 (02 +2, 09 +12, 10 +21), `perm-candidate-editing` 28 → 32 (07 +4), the other 134 projects unchanged. No phase merged since the baseline.
- `yarn test:unit`: green on `ebb438a14` (see deviation 3).
- `208-VALIDATION.md` signed off: `status: complete`, `wave_0_complete: true`, every task ✅.

## Deviations from Plan

1. **[Required first step, Rule 1 - Bug] The renamed contestant's greeting and menu heading stayed stale.** Fixed in `contestantContext.svelte.ts` as described above (`43c23d4cd` test, `0c714557d` fix). No test added: the rename test was rewritten in place.
2. **[Rule 3 - Blocking] `yarn format:check` flagged 8 files committed before this plan** (208-01's schema 110/507 and pgTAP 64/65/66, 208-08's scoped-queries entry, two nomination-editor pages from the SvelteKit 3 baseline). Prettier changed whitespace only: the removed and added text hash the same with whitespace stripped. No gate compares schema text with the migrations, and pgTAP is green after it. Commit `f1a8fa32f`. The docs workspace's own prettier config also re-wrapped the Edge Functions page (`e048af022`).
3. **[Rule 3 - Blocking] `yarn test:unit` was red on `infra/scripts/hosted-settings-reference.test.ts`.** 208-03 sends `IDENTITY_MATCH_MASK` from `function-secrets.tf`, but the hosted-settings docs page did not list it. One row was added (`ebb438a14`, docs only, after the full run's HEAD; no E2E project serves `apps/docs`). The suite is now green.

## For the operator

- **D-15 flag (from 208-05):** the row-version guard refuses a contestant's save after any admin write to the row, including writes to disjoint fields (for example, an admin confirming the entity refuses the contestant's next autosave once). The UX keeps the draft, says "changed elsewhere", reloads the entity, and one action re-saves.
- **TOU-F01 stays open** (orchestrator resolution 5): Phase 208's confirmation does not ask whether the editors accepted the terms of use. `2026-10-06-172-admin-confirm-requires-editor-acceptance.md` is untouched.
- **Native review:** the fi/sv wording of the address-change notice and of "changed elsewhere" goes to Phase 206's native-review pass.
- **Downstream hand-off:** `infra/envs/nuorten-2027` may add `identity_match_mask` to its `identity_provider` object; unset means the default mask `{keepStart: 7, keepEnd: 1, mask: "***"}`.
- **No hosted schema push in this phase:** Phase 210, or the operator, applies migrations 00013, 00014 and 00015 to the hosted project.

## Deferred Issues

None. `deferred-items.md` keeps only 208-05's item, which 208-06 already resolved.

## Known Stubs

None.

## Threat Flags

None. The fix reads page data the entity-level load already returns to the same user; the docs use the synthetic `010190-***X` example only.

## Self-Check: PASSED

- Files: `evidence/208-11-full-run.md`, `208-11-SUMMARY.md`, the four docs pages, `tests/README.md`, the three skill files: present.
- Commits: `43c23d4cd`, `0c714557d`, `970198bec`, `f1a8fa32f`, `e048af022`, `ebb438a14`, `e9a25b640`: present in `git log`.
