# Phase 206: findings of the sitting

## Recording

| Field | Value |
|---|---|
| Date | 2026-12-08 (results reported by the operator) |
| Readers, browsers, OS, versions | not recorded (D-76 asks for them; the operator reported outcomes only) |
| Native review | no text changes returned (OD-206-10-2). Scope: the export at `18be0dbeb`, fi and sv sheets as in `206-review/README.md`. Reviewers' roles: not recorded. No names. |
| Password part | skipped (OD-206-10-1) |

## Operator decisions

### OD-206-10-1: the browser-suggested password part is skipped
- **Decision:** the shape recording (Chrome, Firefox, Safari, a password manager; set-password and reset) and carried rows C.7–C.9 (178 UAT 1) are not done. `SITTING` stays `null` and `RECORDED_SHAPES` stays empty; the harness guard is green in that state.
- **Consequence:** A11Y-13 is not shown by a recorded shape. The unit tests of the rule list against the publicly described shapes (`PUBLIC_DESCRIBED_SHAPES`, plan 07) remain the only evidence. Not a gap-round finding, at the operator's decision.
- **Reverse:** hold the password part of `206-WALK.md` and fill `SITTING` as plan 10 Task 3 (b) says.

### OD-206-10-2: the native review returned no text changes
- **Decision:** nothing is applied. Plan 11 records "no corrections: no run".

### Ruling 1: `role="status"` on the constituency step's "no election here" sentence (201 row 8)
- **Answer:** keep both as they are (the recommendation). No finding.

### Ruling 2: a `Button` with an `href` (201 row 10, 178 UAT 8)
- **Answer:** not announced as a button (the recommendation). The change is F-01.

## Findings

### F-01: a navigating `Button` with an `href` is announced as a button
- **Source:** Ruling 2; C.11 (178 UAT 8); 201 row 10. Locale: all. Pass: SR.
- **Observed:** `Button.svelte` sets `role="button"` on the `<a>` branch, so the forgot-password link and every other navigating `href` Button is announced as a button.
- **Expected:** a navigating `<a href>` is a link (WCAG 4.1.2).
- **Pin:** a unit test of `Button.svelte`'s role per branch (`<button>` → button, `<a href>` → link), seen red first; E2E locators that find such a Button by `getByRole('button')` move to `getByRole('link')`, covered by targeted runs of their projects.

### F-02: the staging rows were not walked (C.16–C.19)
- **Source:** C.16, C.17, C.18 (178 UAT 8, 179 UAT 1, 179 UAT 2), C.19 (179 UAT 4). Locale: fi, en. Pass: kb, SR.
- **Observed:** not walked: environment (the identity provider's test environment on staging).
- **Expected:** the identity-provider panel, CI1 and CI2 laid out without overflow, readable, with one anchor per surface in both themes, at phone and desktop width.
- **Pin:** the gap round either pins what the browser can show in `contestant-identity-provider` (CI1/CI2 at 320 px and desktop, light and dark, axe-scanned; 206-04 already covers CI1 at 320 px in fi and sv), or carries the rows by name to the Phase 207 staging session.

### F-03: the served `default_locale` column walk was not made (C.20)
- **Source:** C.20 (202-05, optional). Pass: en kb.
- **Observed:** not walked: environment (the sitting did not serve the `fi` build).
- **Pin:** the RPC half and the follow unit test are already green. The gap round carries the walk to the Phase 207 staging session or records it as an accepted limit.

## Carried rows

| Row | Source | Outcome |
|---|---|---|
| C.1 | P200-a | pass |
| C.2 | P200-b | pass |
| C.3 | 201 row 11 | pass |
| C.4 | 201 limit-7 | accepted limit |
| C.5 | 201 limit-rebuild | accepted limit |
| C.6 | 201 changed-wording | pass |
| C.7–C.9 | 178 UAT 1 | skipped, OD-206-10-1 |
| C.10 | 178 UAT 8 | pass |
| C.11 | 178 UAT 8 | F-01 |
| C.12–C.15 | 178 UAT 8 | pass |
| C.16–C.19 | 178 UAT 8, 179 UAT 1, 2, 4 | F-02 |
| C.20 | 202-05 | F-03 |
| Ruling 1 | 201 row 8 | keep as is |
| PreventNavigation `window.confirm` | P200 | pass in the flow walk; accepted as a stated limit of the axe scan |
| Flow rows 1.1–11.x (49) | 178 UAT 3 and the flow | pass in all four columns |

## Gap round

Phase 206 closed 2026-12-08: gap round 206-12, 206-13; full run `tests/e2e-runs/206-full` (1018/1018, `evidence/206-13-full-run.md`).

Todos: the keyboard and screen-reader todo is resolved (moved to `completed/`); the fi/sv parts of the 2026-10-05 native-names todo, the sv part of the 179.1 todo and the fi/sv/en parts of the 320 px todo are resolved, their da/et/fr/lb (179.1: da) parts stay open in `pending/`; the browser-suggested passwords todo stays pending (OD-206-10-1); the dialog delayed-autofocus item is filed as a pending todo.

Plan it with `/gsd-plan-phase 206 --gaps`. The gap round always has at least one plan, even with zero findings, because it makes the phase's one full-suite run. That run is judged against `209-full-2` (973) plus the summed deltas: +39 `contestant-entry-phone`, +4 `contestant-identity-provider`, plus the gap round's own. Every finding (F-01 to F-03) is pinned by a test or a scan seen red first, or for F-02/F-03 carried by name to the Phase 207 staging session. Its last plan closes the todos of CONTEXT § Todos: only the 179.1 sv part and the 2026-10-05 fi/sv parts (D-71), whose da/et/fr/lb parts stay open. It also records the PreventNavigation confirm and the 201 stated limits as accepted (C.4, C.5).

## Gap round decisions

- **F-01 → fixed by 206-12.** `Button.svelte`'s `<a href>` branch is a link; pinned by a unit test seen red first and the moved locators' targeted runs. Evidence: `evidence/206-12-runs.md`.
- **F-02 → carried to 207-09.** C.16–C.19 are carried by name to Phase 207's operator staging session; what the browser already pins for each row is mapped by test title in `evidence/206-13-carry.md`. A non-pass outcome there becomes a pending todo naming A11Y-08 and does not reopen phase 206.
- **F-03 → carried, not new.** C.20 is the same served column walk Phase 207 already carries from Phase 202 (207-09, `207-session-1-guide.md` step 10).
- **PreventNavigation `window.confirm`:** accepted as a stated limit of the axe scan (passed in the flow walk).
- **C.4 and C.5:** accepted as stated limits (201 limit-7, limit-rebuild).
