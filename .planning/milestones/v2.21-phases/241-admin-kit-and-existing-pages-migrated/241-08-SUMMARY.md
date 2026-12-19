---
phase: 241-admin-kit-and-existing-pages-migrated
plan: 08
subsystem: frontend/admin-kit
tags: [admin, kit, contestants, dialog, i18n, a11y, svelte5]
requires:
  - FormField (241-01), LocalizedField (241-01)
  - StatusBanner, EmptyState (241-02)
  - AdminDialog, ConfirmDialog (241-03)
  - e2e-hold.sh, project-pins.mjs, testid-diff.sh (241-01)
provides:
  - P3 AccountSummary, P4 InvitationList, P5 EntityFieldsForm, P6 NominationsPanel, P7 CopyLinkDialog, P8 contestant page on the kit (KIT-03)
  - U-17 retext ("Save names" / "Save names again", 7 locales); adminApp.contestants.fields.localized retired (U-07)
  - The admin-kit markup guard reports 0 findings on the whole Admin App (KIT-04's colour rule included)
affects: [241-09, 241-10, 245]
tech-stack:
  added: []
  patterns: [trigger Button + ConfirmDialog submitting a kept hidden form, always-mounted live StatusBanner for a page outcome line with tone from the outcome]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-08-e2e.md
  modified:
    - apps/frontend/src/lib/admin/contestants/components/AccountSummary.svelte
    - apps/frontend/src/lib/admin/contestants/components/InvitationList.svelte
    - apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte
    - apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte.test.ts
    - apps/frontend/src/lib/admin/contestants/components/NominationsPanel.svelte
    - apps/frontend/src/lib/admin/contestants/components/CopyLinkDialog.svelte
    - apps/frontend/src/lib/admin/contestants/components/CopyLinkDialog.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.contestants.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.svelte.test.ts
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-applied-versions.txt
decisions:
  - "The copy-link dialog's refusal is its own alert StatusBanner (`<testId>-error`, the part the component doc already named); `-status` is now the success-only live banner. AdminDialog's `error` banner was not used because it carries no test id"
  - "The page's outcome line maps `status.error` to tone `error` and anything else to `success`; with no status the banner is mounted and empty"
  - "Inline-row submits (reveal, change address, send link, invitation submits, symbol save, portrait upload, Confirm all and the detach/confirm triggers) carry `class=\"w-auto\"`, so the default variant's `w-full` does not break their flex-wrap rows"
  - "The replace-invitation body is the email field's hint; for a code invitation, which has no field, it stays a `small-info` line below the form"
  - "Confirm/unconfirm and the dialogs keep their page-owned confirm labels (U-18 not applied); ConfirmDialog's Cancel is the kit's `common.cancel`"
metrics:
  duration: ~75 min (of which ~45 min E2E, mostly lock wait)
  completed: 2026-12-13
  tasks: 3
  files: 21
---

# Phase 241 Plan 08: Contestant page on the admin kit Summary

The contestant page and its five components use only kit and shared controls: FormFields for every field, LocalizedField for the per-locale names, shared Buttons with one `main` action ("Save names"), ConfirmDialogs for detach (danger), confirm/unconfirm and Confirm all (default), an AdminDialog for copy-link, StatusBanners for outcomes, refusals and load failures, and EmptyState for no nominations. The per-row nomination confirm stays an inline `ButtonWithConfirmation`. The markup guard now reports no finding anywhere in the Admin App. `admin-contestants` and `admin-nomination-review` each pass 47/47, delta 0.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | P3 AccountSummary, P4 InvitationList, P5 EntityFieldsForm; U-17 retext; `fields.localized` retired | f79525f68 |
| — | Unit-suite fix: 30 s timeout for the 1001-member ResolveRequestDialog case (see deviations) | 74cc2d412 |
| 2 | P6 NominationsPanel, P7 CopyLinkDialog, P8 contestant page | 8c8f95429 |
| 3 | Targeted E2E runs of admin-contestants and admin-nomination-review | ee18905ab |

## What changed

- **P3 AccountSummary**: the address is `FormField kind="email"` with its hint (`dialogs.changeAddress.body`). Reveal, change address and send link are `Button type="submit"`, default variant, with no `btn-sm`. Detach is a `color="warning"` trigger (`admin-contestant-detach`) that opens a `ConfirmDialog tone="danger"`. The dialog uses the existing title and confirm label, has the body `<p data-testid="admin-contestant-detach-body">`, and its `onConfirm` submits the kept hidden form.
- **P4 InvitationList**: the replacement and new-invitation addresses are `FormField kind="email"` with hints. The three submits are `Button type="submit"`.
- **P5 EntityFieldsForm**: first and last name are `FormField kind="text" required maxlength={200}`. `name` and `short_name` are `LocalizedField` with `testIdPrefix="admin-contestant-field-{column}"`, `maxlength={200}` and no `required`, as before. The `localizedInputs` snippet is gone. "Changed" is `StatusBanner mode="alert" tone="warning"` (`admin-contestant-fields-changed`). Save is `Button type="submit" variant="main" class="w-auto self-start"` with `actions.save` / `actions.saveAgain` as before.
- **U-17 / U-07**: all seven `adminApp.contestants.json` files carry the U-17 values exactly as listed. `fields.localized` is deleted, `translationKey.ts` is regenerated and paraglide is recompiled. `grep -rn adminApp.contestants.fields.localized apps/frontend/src tests/tests` finds nothing.
- **P6 NominationsPanel**:
  - Symbol: `FormField kind="text"` (its label is tied by `for`/`id`) plus a submit `Button`.
  - Changed / load failed: `StatusBanner mode="alert"`, warning and error.
  - No nominations: `EmptyState` (`admin-contestant-nominations-empty`).
  - Confirm all: a trigger `Button` plus `ConfirmDialog tone="default"` with the body id inside it.
  - Exactly one `confirmationType="inline"` remains.
- **P7 CopyLinkDialog**:
  - The dialog is an `AdminDialog` whose own `actions` snippet holds the four existing Buttons and their `part(...)` ids.
  - The link is `FormField kind="text" readonly selectOnFocus`, with no `font-mono`.
  - The copy outcome is `StatusBanner mode="live" tone="success"` (`-status`), and a refusal is `StatusBanner mode="alert" tone="error"` (`-error`).
- **P8 page**:
  - Edit nominations and Open in Contestant App are `Button href`, default variant, `w-auto`.
  - The portrait is `FormField kind="file"` (visually hidden label, `name="image"`, `required`, `accept`) plus an upload `Button`.
  - The outcome line is a live `StatusBanner`; the table of tones is in the evidence.
  - Load failure is an alert `StatusBanner`.
  - Confirm/unconfirm is a trigger `Button` plus `ConfirmDialog tone="default"` with the existing labels and `admin-contestant-confirm-body`.
  - The page has no `main` button of its own.

## Checks

- **Markup guard (gate mode) on the whole tree:** exit 0, with 0 findings across 80 files, and the self-test passed. `git diff --name-only 62da2a64a -- apps/frontend/src/routes/admin/login` prints nothing.
- **Test-id diff (`testid-diff.sh 62da2a64a`, all six files):**
  - One REMOVED line, `admin-contestant-field-{column}-{locale.code}`. It is explained: the ids now come from `LocalizedField testIdPrefix`. A new unit case asserts `admin-contestant-field-{name,short_name}-<code>` on every locale input, and the spec's `fieldInputTestId` resolved in the green run.
  - The ADDED lines are the two prefixes and the copy-link `-error` part.
  - Body ids stay inside their `<dialog>`s, and triggers keep their ids.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn lint:check`: exit 0; the only warnings are the existing ones in dev-seed and `IdentityProviderGate.svelte.test.ts`.
- `test:unit src/lib/admin src/routes/admin`: 40 files, 488 tests, all passing. `src/lib/admin/contestants src/lib/i18n`: 19 files, 3251 tests, all passing (`translations.test.ts` included).
- **Whole frontend unit suite** (at `ee18905ab`, after `yarn build`): `Test Files 440 passed | 1 skipped (441)`, `Tests 12349 passed | 33 skipped (12382)`. It is fully green.
  - The change from 241-07's 12350 passed is −2 + 1:
    - −2: retiring `fields.localized` removes two key-driven i18n cases. The i18n suite has 3136 cases with BASE's message files and 3134 now; this was measured by restoring the BASE message files temporarily.
    - +1: the new EntityFieldsForm test-id case.

## E2E (targeted, after the last code commit 8c8f95429; baseline `243-full`)

| Project | Run directory | Wrapper exit | Project tests | Baseline | Delta | Title pins |
|---|---|---|---|---|---|---|
| admin-contestants | `tests/e2e-runs/241-08-admin-contestants` | 0 | 47 passed (49 with setup/teardown) | 47 | +0 | no ADDED, no REMOVED |
| admin-nomination-review | `tests/e2e-runs/241-08-admin-nomination-review` | 0 | 47 passed (49 with setup/teardown) | 47 | +0 | no ADDED, no REMOVED |

- Neither run had a failed, flaky or did-not-run test.
- `e2e-spec-verdict.mjs` gave `VERDICT OK` for both runs.
- Both applied-versions lines (00001–00029) are `verdict=OK`.
- There was no void run.
- Both runs include the existing axe scans, in light and dark: contestant page, confirm, copy-link and detach dialogs, nominations panel and nomination confirm prompt.
- The summed project delta of this plan is 0.

Details are in `evidence/241-08-e2e.md`.

## Deviations from Plan

1. **[Rule 3 - Blocking] Unit timeout on the 1001-member ResolveRequestDialog case** (commit 74cc2d412, a file outside the plan's list).
   - The case renders 1001 checkbox rows. It takes about 2.8 s alone, so it passed the default 5 s ceiling only on an idle host.
   - With Phase 244's E2E in flight (load 16 on 4 CPUs) it timed out in two consecutive batch runs.
   - It now has an explicit 30 s timeout with a comment. The assertions are unchanged.
2. **Unit test selector change (CopyLinkDialog.svelte.test.ts):** the 401/403 case now reads the refusal from `<testId>-error` instead of `-status`, because the refusal moved into its own alert banner as the plan's P7 asks. The assertion (contains `refusals.forbidden`) is unchanged.
3. **Added unit case** in `EntityFieldsForm.svelte.test.ts` for the LocalizedField test ids (acceptance criterion: "a unit assertion (existing or added)").
4. **`w-auto` on inline-row buttons** and the replace-invitation hint placement (see decisions): these are layout choices the plan left open.

## Threat model

- T-241-23: detach is a `danger` ConfirmDialog with initial focus on Cancel. The hidden form and the server action are unchanged.
- T-241-24: the copy-link warning-first flow and the `show` step are kept with unchanged part ids, the link field is `readonly`, and `admin-contestants`' copy-link tests passed.
- T-241-25: names, banners and the link use attribute and text interpolation only. There is no `{@html}`.
- T-241-26: accepted. The version guard and "Save names again" are unchanged and covered by the green `admin-contestants` run.

## Known Stubs

None.

## Self-Check: PASSED

- Files: the six migrated components/page, the two changed unit tests, the seven message files, `translationKey.ts` and `evidence/241-08-e2e.md` exist.
- Commits: f79525f68, 74cc2d412, 8c8f95429 and ee18905ab are in `git log` and on `origin/feat/admin-content-editing`.
