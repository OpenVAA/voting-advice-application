---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 06
subsystem: frontend
tags: [svelte5, contestant, profile, component-extraction, refactor]
requires:
  - phase: 208.1
    provides: the profile page with the act-as name state
provides:
  - EntityProfileFields, EntityProfileFieldsProps, EntityProfileFieldValues from `#contestant/components/entityProfileFields/index.ts`
  - the profile page rendering its identity, image and colour fields through it with an unchanged DOM
affects: [209-10, 209-12, 209-16]
tech-stack:
  added: []
  patterns:
    - "frame snippets (`Snippet<[Snippet]>`): the caller renders its own sections around the component's parts, so one instance spans two page sections without changing the DOM"
    - "prop-driven contestant component: values in, one callback per edit out, `t` from `getAppContext()`, no `getContestantContext()`"
key-files:
  created:
    - apps/frontend/src/lib/contestant/components/entityProfileFields/EntityProfileFields.svelte
    - apps/frontend/src/lib/contestant/components/entityProfileFields/EntityProfileFields.type.ts
    - apps/frontend/src/lib/contestant/components/entityProfileFields/EntityProfileFields.svelte.test.ts
    - apps/frontend/src/lib/contestant/components/entityProfileFields/index.ts
    - apps/frontend/src/lib/contestant/components/entityProfileFields/__tests__/FramedFieldsHarness.svelte
  modified:
    - apps/frontend/src/lib/contestant/components/README.md
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte
key-decisions:
  - "The image is optional in EntityProfileFields, rendered when `image` is passed; the create-party dialog passes it (file held in the dialog, uploaded right after create), the name-request dialog leaves out colour and image"
  - "Colour is rendered only when `color` is passed and the type's descriptor offers it"
  - "The profile's two sections (identity; editable data) are the page's `identityFrame` / `editableFrame` snippets around the component's two parts; without frames the component renders its parts in its own `<div>` (rest props land there)"
  - "`EntityProfileFieldsProps` omits the `<div>`'s `color` attribute, which the `color` prop shadows"
  - "`testIdPrefix` is prepended to the descriptor test ids (`x-` gives `x-profile-name`); element ids come from `$props.id()`"
requirements-completed: []
duration: 52min
completed: 2026-12-04
---

# Phase 209 Plan 06: EntityProfileFields Summary

**The contestant profile's identity, image and colour fields are now one prop-driven component, `EntityProfileFields`, that reads no contestant context. The profile page renders through it with a byte-identical normalised DOM and every `profile-*` test id, its unit test unchanged, and its E2E closure (732 tests, 110 projects) green with delta 0.**

## Performance

- **Duration:** about 52 min (2026-12-04T20:11Z to 21:03Z, of which 40 min is the E2E run)
- **Tasks:** 2 of 2
- **Files:** 5 created, 2 modified

## Accomplishments

- `EntityProfileFields.svelte`: the multilingual name fields (`text-multilingual`, test id on the container), the single-line name fields in one `InputGroup` with the caller's `lockedRows` after them, the image (`Input type="image"`, the caller's `action` snippet as `imageAction`) and the colour (`Input type="color"`, hex field test id). Descriptor from `entityDescriptorOf(type)`. Required marking and `requiredLocale` only while `nameEditable` (default locale from `requiredNameLocale()`, overridable by the `requiredLocale` prop). `aria-describedby={nameNoteId}`. Element ids `{$props.id()}-{property}`, `-image`, `-color`.
- Frames: with `identityFrame` / `editableFrame` (each a `Snippet<[Snippet]>`), the two parts render inside the caller's elements. This is what keeps the profile's DOM unchanged: the identity section (with its `data-*` attributes, heading, name sentence and locked-info line) and the editable section (heading, the `bind:this` container and the editable info questions) stay in the page, and the component's fields render inside them. Without frames, the parts render inside one `<div>` of the component (rest props and class), the image and colour in a `gap-md mt-lg` column when either is passed.
- The profile page: `<EntityProfileFields type={textType} values={nameValues} {nameEditable} nameNoteId={nameSentence ? NAME_NOTE_ID : undefined} onNameChange={handleNameChange} color={…} image={…} lockedRows={lockedInfoQuestions.length ? lockedInfoRows : undefined} {identityFrame} {editableFrame} />`. `nameValues` is a `$derived` over the page's own `singleLineName` / `localizedName` (store values, the listed entity's while the store is empty). `handleNameChange`, `handleColorChange`, `handleImageInputChange`, the name state, `ContactSupport` and the Trash (`imageRemoveAction`) stay in the page. `colorField`, `localizedNameFields`, `singleLineNameFields` and `isRequired` moved out; `Input`, `InputGroup` and `requiredNameLocale` are no longer imported by the page.
- No contestant context is read by the component (`grep -c getContestantContext` = 0; the component test mocks `getContestantContext` to throw).

## Task Commits

1. **Task 1 RED:** `fc1f2364b` `test(209-06): add failing tests for the EntityProfileFields component`. Run with the component file moved aside: Test Files 1 failed (import of the missing `.svelte`), no tests.
2. **Task 1 GREEN:** `0a56e9bcb` `feat(209-06): EntityProfileFields, the profile's identity, image and colour fields as one component`. 14/14.
3. **Task 2:** `9e2a783df` `refactor(209-06): the profile renders its fields through EntityProfileFields` (also the `Omit<…, 'color'>` type fix, see deviations).

## Contestant-dir check

`git log --oneline a4569c417..HEAD -- apps/frontend/src/routes/contestant/ apps/frontend/src/lib/contexts/contestant/ apps/frontend/src/lib/contestant/` before Task 2's first edit printed only this plan's two commits (`0a56e9bcb`, `fc1f2364b`): no other phase touched these directories.

## Checks

- `yarn vitest run src/lib/contestant/components/entityProfileFields`: **14/14** (candidate and organization fields with values; locked fields disabled with `aria-describedby` and no `aria-required`; editable fields required; `onNameChange(property, value)`; no colour or image without the props; colour for an organization only, with its callback; image with the caller's action; locked rows after the last name in the same fieldset, and for an organization alone; frames hold the two parts and replace the component's `<div>`; `testIdPrefix` prefixes all five test ids and leaves no unprefixed `profile-*`; two instances have no duplicate element id).
- `(nominated)/profile/page.svelte.test.ts` unchanged and green: `git diff a4569c417 -- '**/profile/page.svelte.test.ts' tests/ | wc -l` = **0**; 69/69 with the component's 14 (83 together).
- **DOM identity (extra check):** a temporary test (deleted before the commit) mounted the HEAD `+page.svelte` (copied as a sibling) and the new one under the page test's own mocks, in ten states: empty store; candidate editable; candidate confirmed before the store is filled; candidate with answers locked and a locked question; candidate with locked, short-text and long-text questions in two categories; party editable with colour and short name; party confirmed with a locked question; party in act-as; party with an image; party with an image and answers locked. With comments, inter-tag whitespace and leading whitespace removed and generated ids (UUIDs, `$props.id()` prefixes) replaced by one token, `innerHTML` was **equal in all ten**.
- Whole frontend unit suite: **388 files passed, 1 skipped; 10831 tests passed, 33 skipped.**
- `yarn workspace @openvaa/frontend check`: 2583 files, **0 errors, 0 warnings** (after the deviation-1 fix).
- `TURBO_ENV_MODE=loose yarn lint:check`: 25/25 tasks successful (the dev-seed `ctx` warnings are pre-existing). `eslint` on the plan's files: clean.
- `yarn assert:comment-hygiene`: 0 violations. `prettier --check` on the plan's files: clean.
- Acceptance greps: `getContestantContext` 0 and `testIdPrefix` 4 in `EntityProfileFields.svelte`; `entityProfileFields` 1 in the README; `<EntityProfileFields` 1 and `type="text-multilingual"` 0 in the profile `+page.svelte`.

## Targeted E2E

Command (clean `apps packages tests` tree, HEAD `9e2a783df`):
`flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up >/dev/null 2>&1; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-06-perm-candidate-editing --no-db-reset --no-watch --project perm-candidate-editing'`

Result: **wrapper exit 0, non-void (no `VOID-host-suspend.txt`), 732 passed in 40.0 min.** 0 failed, 0 flaky, 0 skipped, 0 did not run (every test `expected`/`passed`). Preflight 1 success, 0 failures. Restore ok.

Closure: 110 projects, every count equal to `208.1-full` (**delta 0 for all 110**). The ones that drive the profile or this plan names:

| Project | 208.1-full | 209-06-perm-candidate-editing | Delta |
|---|---|---|---|
| perm-candidate-editing | 36 | 36 | 0 |
| perm-organization-editing | 47 | 47 | 0 |
| perm-contestant-nominations | 164 | 164 | 0 |
| perm-unnominated-entities | 76 | 76 | 0 |
| perm-answers-locked | 6 | 6 | 0 |
| admin-contestants | 46 | 46 | 0 |
| admin-account-flows | 25 | 25 | 0 |
| contestant-a11y-scan | 41 | 41 | 0 |
| contestant-journey | 3 | 3 | 0 |
| data-setup-base / data-teardown-base | 1 / 1 | 1 / 1 | 0 / 0 |
| all other 99 closure projects | 286 | 286 | 0 |
| **Total** | **732** | **732** | **0** |

The sorted `project | file | title` lists of the 110 projects are identical to `208.1-full`'s (symmetric difference empty), so no title changed. `admin-account-flows` ran in this closure (25/25); the deferred `admin-account-flows.spec.ts:161` item did not recur.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The `color` prop collided with the `<div>`'s `color` attribute**
- **Found during:** Task 2 (`check`)
- **Issue:** `EntityProfileFieldsProps = SvelteHTMLElements['div'] & { color?: {…} }` intersects the prop with the HTML attribute `color?: string`, so `color` became `string & {…}` and every caller (the page, the tests) failed to type-check (7 errors).
- **Fix:** `Omit<SvelteHTMLElements['div'], 'color'> & {…}`, with a TSDoc note. Plans 10 and 12 use the prop as the plan defines it.
- **Commit:** `9e2a783df`

**2. [Rule 3 - Blocking] Frame snippets to keep the profile's DOM**
- **Found during:** Task 1
- **Issue:** the plan's interface had no way for one instance to place the name fields in the identity section and the image and colour in the editable section, which are separated by page-owned markup (section boundary, heading, the `bind:this` container) and followed by the editable info questions. A wrapper `<div>` or moving the fields would change the DOM the plan forbids changing.
- **Fix:** two optional props, `identityFrame` and `editableFrame` (`Snippet<[Snippet]>`), each rendering the component's part where the caller puts it. Without them the component renders its own `<div>`. Proven by the DOM identity check and a frames test through a test-only harness (`__tests__/FramedFieldsHarness.svelte`, a file not in `files_modified`).
- **Commit:** `0a56e9bcb`, used in `9e2a783df`

**3. [Additive] Narrower value types and a named values type**
- `color.value` is `string | null | undefined` and `image.value` is `Image | null | undefined` (the plan had `unknown`), so the values type-check against `Input`'s kinds. `EntityProfileFieldValues` is exported as a named type (assignable to `NameFieldValues`, so a dialog can call `isRequiredNameMissing` on its own state). `requiredLocale` defaults to `requiredNameLocale()`.

**4. `lockedRows` is passed by the page only when there are locked info questions.** The component renders the `InputGroup` when the type has single-line fields or `lockedRows` is given, so an organization with no locked question still renders no empty group (the old condition was `singleLineNameFields.length || lockedInfoQuestions.length`).

## Issues Encountered

None beyond the deviations. RED failed as expected, GREEN passed, and the targeted run was green on its first attempt.

## Known Stubs

None.

## Threat Flags

None. T-209-27: the page still computes `nameEditable` with `isNameEditable`, and the database's `enforce_entity_immutability` is unchanged. T-209-28: the component reads no contestant context (its test makes `getContestantContext` throw) and renders only the values it is given.

## TDD Gate Compliance

RED `fc1f2364b` (`test(209-06)`) precedes GREEN `0a56e9bcb` (`feat(209-06)`). Task 2 is a `refactor` commit, proven by the unchanged profile unit test, the DOM identity check and the 0-delta E2E run.

## Notes for Later Plans

- **Import:** `import { EntityProfileFields, type EntityProfileFieldValues } from '#contestant/components/entityProfileFields/index.ts'`.
- **Plan 10 (CreatePartyDialog):** `<EntityProfileFields type="organization" values={…} nameEditable onNameChange={…} color={{ value, onChange }} image={{ value, onChange }} testIdPrefix="admin-create-party-" />`. Test ids become `admin-create-party-profile-name`, `admin-create-party-profile-short-name`, `admin-create-party-profile-color`, `admin-create-party-profile-color-hex`, `admin-create-party-profile-image-upload` (the prefix is prepended to the descriptor ids, not substituted). Omit `image` for an organization's request (an alliance is created). Values are plain: `{ text: {}, byLocale: { name: { [defaultLocale]: requestedName } } }`. A multilingual field's `onNameChange` value is the object the `Input` edits in place, so take `$state.snapshot(value)` as the profile's `handleNameChange` does. `image.onChange` receives an `ImageWithFile` (with `.file`) or a falsy value on clearing. Pass `class`/attributes to style the wrapper `<div>`; do not pass frames.
- **Plan 12 (name-request dialog):** `<EntityProfileFields type={…} values={…} nameEditable onNameChange={…} testIdPrefix="name-request-" />`, no `color`, no `image`, no `lockedRows`. Ids `name-request-profile-first-name` etc. `nameNoteId` can point at the dialog's own sentence. On the profile page itself, `EntityProfileFields` is already rendered once with frames; the dialog instance gets distinct element ids from `$props.id()` and distinct test ids from the prefix.
- **Requiredness:** the component marks fields required only while `nameEditable`; deciding whether a dialog's submit is allowed is the caller's (`isRequiredNameMissing(field, values)` from `nameRule.ts` takes `EntityProfileFieldValues`).
- **Plan 16 (components skill):** list `EntityProfileFields` (prop-driven, no contestant context, optional image and colour, `testIdPrefix`, frames for page layouts).
- **Plan 12 / 15 red scripts:** this plan's extraction stays applied in their red windows (as plan 15 already says); reversing only plan 12's commits to the profile `+page.svelte` leaves the `<EntityProfileFields … {identityFrame} {editableFrame}>` render in place.

## Self-Check: PASSED

- Created files exist: `EntityProfileFields.svelte`, `EntityProfileFields.type.ts`, `EntityProfileFields.svelte.test.ts`, `index.ts`, `__tests__/FramedFieldsHarness.svelte` under `apps/frontend/src/lib/contestant/components/entityProfileFields/`; `tests/e2e-runs/209-06-perm-candidate-editing/results.json` exists.
- Commits `fc1f2364b`, `0a56e9bcb` and `9e2a783df` are in `git log`.
- No tracked file was deleted between `fc1f2364b~1` and `9e2a783df` (`git diff --diff-filter=D` empty).
