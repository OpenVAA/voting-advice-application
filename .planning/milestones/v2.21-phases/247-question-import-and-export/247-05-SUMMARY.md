---
phase: 247-question-import-and-export
plan: 05
subsystem: admin-questions-import
tags: [import, merge, diff, voter-safety, edit-distance, frontend]
requires:
  - phase: 247-04
    provides: "CategoryPatch, QuestionPatch, ImportSource.columns, PathValueSchema (dotted values), isClearToken, setPath, isSafePathKey, isEqualJson"
provides:
  - "questionSafety.ts: questionSafetyIssues, boundRule; types QuestionSafetyCode, QuestionSafetyIssue, QuestionSafetyInput, SettingRule, BoundRule"
  - "import/closestExternalId.ts: closestExternalId, MAX_SUGGESTION_DISTANCE"
  - "import/mergeItem.ts: mergeCategory, mergeQuestion; types MergeResult, MergedQuestion, MergeNoticeCandidate, MergeOptions"
  - "import/fieldChanges.ts: fieldChanges, isUnchanged; types FieldChange, FieldChangesOptions"
affects: [247-06, 247-08, 247-09, 247-11]
tech-stack:
  added: []
  patterns:
    - "One voter-safety rule called by the editor's choiceErrors/settingErrors and by the import planner; the editor maps codes onto its own fields"
    - "Dynamic keys written with Object.defineProperty (setOwn), so no key reaches a prototype"
    - "Canonical comparison: null, {} and empty translations are absent; [] is absent only as a whole item value (scope lists); isEqualJson ignores key order"
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/questionSafety.ts
    - apps/frontend/src/lib/admin/questions/questionSafety.test.ts
    - apps/frontend/src/lib/admin/questions/import/closestExternalId.ts
    - apps/frontend/src/lib/admin/questions/import/closestExternalId.test.ts
    - apps/frontend/src/lib/admin/questions/import/mergeItem.ts
    - apps/frontend/src/lib/admin/questions/import/mergeItem.test.ts
    - apps/frontend/src/lib/admin/questions/import/fieldChanges.ts
    - apps/frontend/src/lib/admin/questions/import/fieldChanges.test.ts
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-05-e2e.md
  modified:
    - apps/frontend/src/lib/admin/questions/questionForm.ts
    - .planning/workstreams/admin-content/phases/247-question-import-and-export/evidence/247-applied-versions.txt
key-decisions:
  - "questionSafetyIssues judges values only (a bound pair only when both are finite numbers); format checks (notNumber, wholeNumber, atLeast, atMost) and count/label rules stay in questionForm.ts"
  - "rankingIdsNotText carries params.positions as a number array; the editor joins it to its existing '1, 3' text"
  - "mergeQuestion returns MergedQuestion (type and category optional), since a create may lack them until the planner's schema run refuses it"
  - "Empty never changes: an empty text, empty list ([] for scope lists or choices) and empty object in a patch leave the stored value"
  - "A cell choice without normalizableValue keeps the stored value; a clear on an already empty value is a clearOnEmptyStored notice candidate, with its column from ImportSource.columns when known"
  - "fieldChanges never lists external_id; a removed choice shows only in the order entry; an added choice lists its labels and value"
requirements-completed: []
duration: 35min
completed: 2026-12-15
---

# Phase 247 Plan 05: Import merge, field changes, shared voter-safety rule and closest external id Summary

**The editor and the import now share one voter-safety rule, `questionSafetyIssues`. A pure merge applies a patch item to its stored item under IO-04's rules: per-locale fields, key-wise `custom_data` and `settings`, choices matched by JSON id, dotted paths and the clear token. A canonical change list then names only the paths that actually change. A bounded OSA-distance helper suggests the closest category external id.**

## Performance
- Started at about 15:45Z and finished at about 16:12Z, including the 8.9-minute targeted E2E run.
- 2 tasks and 3 commits (2 code, 1 evidence); 12 files created or modified.

## Task Commits
1. **Task 1: one voter-safety rule for the editor and the import, and the closest external id** `0e815ccb4`
2. **Task 2: the import merge and the field-level changes** `1de1d0312`
3. **Task 2 step 4: targeted E2E evidence** `9506aa2aa`

## Exports
- **`questionSafety.ts`:**
  - `questionSafetyIssues({ type, choices?, settings })` returns `Array<{ code, key?, params? }>`.
  - Codes: `choiceValueMissing` (`position`), `scaleFlat`, `rankingIdsNotText` (`positions: number[]`), and `minAboveMax` and `rangeEmpty` (on `key`, the lower bound).
  - `boundRule`, `SettingRule` and `BoundRule` moved here from `questionForm.ts`.
- **`import/closestExternalId.ts`:**
  - `closestExternalId(target, candidates)` measures case-insensitive optimal string alignment distance.
  - A suggestion must be within `max(MAX_SUGGESTION_DISTANCE = 2, ⌊len/4⌋)`. A tie goes to the first candidate.
  - An exact, case-sensitive match is never suggested.
- **`import/mergeItem.ts`:** `mergeCategory` and `mergeQuestion`, each called as `(stored | undefined, patch, paths, sourceColumns, { defaultLocale })`. Both return `MergeResult<T> = { merged, cleared, issues, noticeCandidates }`.
- **`import/fieldChanges.ts`:**
  - `fieldChanges(stored | undefined, merged, { locales, defaultLocale })` returns `FieldChange[]`.
  - `isUnchanged(...)` is the same call with `length === 0`.

## Merge table as implemented
| Key | Patch value | Merged |
|-----|-------------|--------|
| any key | absent, `''`, `[]`, `{}` | stored value |
| `name`, `short_name`, `info` | `{loc: text}` | stored ∪ given per locale. `{loc: '#CLEAR'}` deletes the locale; a value left with no locale is removed |
| `short_name`, `info` | `'#CLEAR'` | key removed |
| `custom_data`, `settings` | object | `{...stored, ...given}` |
| `choices` cell | array | Ids, order and `normalizableValue` come from the cell, falling back to the stored value. The label is the stored label (matched by `typeof` and `Object.is` id) with the cell's label merged per locale. A new choice with no label gets `{}` |
| `choices.<id>.label.<loc>` / `.normalizableValue` | dotted | Applied to the effective choice whose `String(id)` matches. With no such choice: `unknown_choice_id` (`params.id`, `column`, path `['choices', ...path]`) |
| `custom_data.*`, `settings.*`, `color.*` | dotted | `setPath` onto the merged object |
| dotted path with `__proto__`, `constructor` or `prototype` | — | `invalid_value` with `column`; nothing is written |
| `choices.*` or `settings.*` on a category | dotted | `cell_not_allowed_for_kind` (`kind: 'category'`) |
| other keys (`color`, `subtype`, scope lists, `allow_open`, `required`, `type`, `category`, `category_type`) | value or `'#CLEAR'` | Replaced; the token removes the key |
| `external_id`, `draft`, `sort_order` | any | Left as stored (the planner owns them) |

- **`cleared`:** lists the removed values as `info`, `info.sv` or `choices.1.label.en`.
- **Clear on a value that is already empty:** this is a `clearOnEmptyStored` notice candidate, not a clear.
- **Plain-text label:** a plain-text stored label is kept as it is when the merge says the same text in the default locale.

## Canonical rules (fieldChanges)
- **What counts as absent:**
  - `null` and an empty object.
  - An empty translation, in localized fields and choice labels.
  - `[]`, but only as a whole item value such as a scope list. Inside `custom_data`, an empty list is a real value.
- **Comparison:**
  - Objects are compared with `isEqualJson`, so key order does not matter.
  - Arrays are compared in order.
  - A plain-text label is read as `{ [defaultLocale]: text }`.
- **What is listed:**
  - Localized fields and labels: one entry per locale, in the project's locale order.
  - `color`, `custom_data` and `settings`: one entry per leaf key path.
  - Choices: one `order` entry whenever the JSON id list changes (shown as `String` ids), then label locales and values per merged choice.
  - Every other key: listed whole.
- **`cleared: true`:** set when `after` is undefined and `before` is not.

## Red and green unit runs
| Step | Command | Red | Green |
|------|---------|-----|-------|
| Task 1 | `vitest run questionSafety.test.ts import/closestExternalId.test.ts` | `Test Files 2 failed (2)  Tests no tests` (modules missing) | with `questionForm.test.ts`: `Tests 76 passed (76)` |
| Task 2 | `vitest run src/lib/admin/questions/import` | `Failed to resolve import "./fieldChanges"` / `"./mergeItem"`, `Test Files 2 failed / 1 passed` | `Tests 52 passed (52)`; `src/lib/admin/questions` `401 passed` (27 files) |

`questionForm.test.ts` is byte-unchanged and still green.

## Gates (exit codes)
| Gate | Exit |
|------|------|
| frontend full `vitest run` (501 files, 13955 tests) | 0 |
| `yarn workspace @openvaa/frontend check` (4514 files, 0 errors, 0 warnings) | 0 |
| eslint and prettier on the touched files | 0 |
| `yarn assert:comment-hygiene` | 0 |
| `yarn assert:unit-coverage` | 0 |
| `command grep -rn "\$app/\|#lib/server/\|@supabase" import/*.ts questionSafety.ts` | prints nothing |
| `command grep -c "FORM_ENTITY_TYPES\|nameMissing" questionSafety.ts` | prints 0 |
| staged-path guard on each commit | prints nothing |

## E2E evidence
- **Run:** `tests/e2e-runs/247-05-admin-questions`, at HEAD `1de1d0312`, through `e2e-hold.sh`. The applied gate was OK.
- **Result:** wrapper exit 0 and not void. `admin-questions` passed 66 of 66 against a `246-full` baseline of 66, so the delta is 0. `project-pins.mjs` exited 0.
- **Record:** `evidence/247-05-e2e.md`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Type honesty] `mergeQuestion` returns `MergeResult<MergedQuestion>`, not `MergeResult<InterchangeQuestion>`**
- A create may lack `type` or `category` until the planner's schema run refuses it. `MergedQuestion` makes those two keys optional instead of casting an incomplete item to `InterchangeQuestion`.

**2. [Rule 2 - Correctness] Extra merge issues and notice fields**
- A category's `choices.*` and `settings.*` dotted values answer `cell_not_allowed_for_kind`. This is a second guard behind `QuestionImportPatchSchema`.
- A notice candidate carries an optional `column`, taken from `sourceColumns` or from the dotted value's column.
- A whole-value clear over an absent stored value is also a `clearOnEmptyStored` candidate.

**3. [Rule 2 - Security] Dynamic keys are written with `Object.defineProperty`**
- Locale and item keys are written as own data properties, so even a `__proto__` key that slipped past the schema cannot reach a prototype (T-247-18).

**4. [Plan text] `[]` is absent only for whole item values**
- RESEARCH Pattern 3 treats `[]` as `null` for scope lists. Inside `custom_data` an empty list is kept as a real value, so a key-wise set to `[]` is not hidden from the change list.

**5. [Orchestrator] STATE.md and ROADMAP.md**
- The plan's rules say not to edit them. The orchestrator's success criteria ask for them to be updated through `gsd-sdk query ... --ws admin-content`, so the executor did that. REQUIREMENTS.md is untouched: IO-04 and IO-05 span the phase.

## Known Stubs

None. The modules are not yet imported by a route; 247-06's planner wires them in.

## Threat Flags

None beyond the plan's register.
- **T-247-17:** mitigated by the key-wise merge, tested with `infoSections` and `job` kept.
- **T-247-18:** mitigated because `__proto__`, `constructor` and `prototype` segments are refused with `invalid_value`, and the tests check that `Object.prototype` is untouched.
- **T-247-19:** the rule exists and is shared; 247-06 runs it.
- **T-247-20:** mitigated because `questionForm.test.ts` is unchanged and green, and `admin-questions` passed 66/66.

## Self-Check: PASSED

- All four modules, their tests and `247-05-e2e.md` exist.
- Commits `0e815ccb4`, `1de1d0312` and `9506aa2aa` are in `git log` and on `origin/feat/admin-content-editing`.
