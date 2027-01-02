---
name: data
description: 'Domain expert for the @openvaa/data package -- the universal data model for Voting Advice Applications. Understands the DataRoot/DataObject hierarchy, entity variants (Candidate, Organization, Alliance, Faction), question types and their matching interfaces, nomination system, smart defaults, and MISSING_VALUE conventions. Activate when working in packages/data/, extending data models, adding entity or question types, reviewing data package changes, or understanding how VAA data objects connect to matching and filters.'
targets:
  - packages/data/src/
---

# @openvaa/data Package Expert

## Package Purpose

Universal data model for Voting Advice Applications. Provides a single source of truth: all objects
are accessed by reference from `DataRoot`, never copied.

The hierarchy follows `DataRoot` > `Election`/`Constituency`/`QuestionCategory` >
`Entity`/`Question`/`Nomination` with 22 concrete object types. Questions implement
`MatchableQuestion` and entities implement `HasAnswers` from `@openvaa/core`, enabling seamless
use with `@openvaa/matching` and `@openvaa/filters`.

See `packages/data/README.md` for class diagrams and detailed documentation.

## Conventions

1. **internal.ts barrel**: ALL intra-package imports use `../internal` (or deeper relative paths
   to `internal`). NEVER import from `index.ts` or directly between source files. Add new exports
   to `packages/data/src/internal.ts` following the ordering:
   - core -> root -> utils
   - questions base -> questions category -> questions variants
   - elections -> constituencies
   - entities base -> entities variants
   - nominations base -> nominations variants
   - Base types MUST appear before dependent types.

2. **objectType discriminator**: Every concrete class declares
   `readonly objectType = OBJECT_TYPE.ClassName`. When adding a new class:
   - Add its entry to `OBJECT_TYPE` in `core/objectTypes.ts`
   - Add the mapping to `ObjectTypeMap` in the same file
   - Update `utils/typeGuards.ts` with the new type

3. **Type guards over instanceof**: NEVER use `instanceof` for `DataObject` type checking. Use
   `isEntity()`, `isQuestion()`, `isChoiceQuestion()`, `isNomination()`, `isObjectType(obj, type)`
   from `packages/data/src/utils/typeGuards.ts`. Historical `instanceof` bugs (commit 87efe19a)
   caused cross-module-boundary failures. The root guard `isDataObject()` checks for the
   `objectType` property against `OBJECT_TYPE` values.

4. **Smart default values**: Property getters return empty defaults for missing data. Follow the
   pattern `get prop() { return this.data.prop ?? defaultValue; }`. Default values by type:
   - `''` for strings (`name`, `info`, `subtype`)
   - `null` for optional objects (`color`, `image`)
   - `{}` for records (`customData`)
   - `Infinity` for ordering (`order`)
   - `false` for boolean flags (`isGenerated`)
   - NEVER use `MISSING_VALUE` in data object getters.

5. **MISSING_VALUE is for matching only**: `MISSING_VALUE` from `@openvaa/core` is a
   matching-context sentinel. Data objects use `undefined` or empty literals for absent values.
   Question `normalizeValue()` returns `MISSING_VALUE` for values that should be imputed by the
   matching algorithm. Check with `isMissingValue()`.

6. **DataRoot provision methods**: NEVER create objects directly with `new`. Always use DataRoot
   provision methods: `provideElectionData()`, `provideConstituencyData()`,
   `provideQuestionData()`, `provideEntityData()`, `provideNominationData()`. Provision order
   matters:
   - Elections first
   - Then constituencies
   - Then entities+nominations and question categories+questions
   - Use `provideFullData()` to provide everything at once.

7. **Updatable transaction system**: Wrap changes in `update(transaction)`. Nesting is tracked
   and `onUpdate()` fires only at the outermost boundary. Failed transactions do NOT trigger
   updates. Listen for changes with `subscribe(handler)`. Both `DataRoot` and all `DataObject`
   subclasses extend `Updatable`.

8. **Formatter system**: Use `DataRoot.setFormatter()` to customize string output for answers and
   entity names. Frontend overrides formatters in `dataContext.ts` for locale-aware formatting.
   Never hardcode name formatting -- use `root.formatCandidateName()`,
   `root.formatAllianceName()`, etc. The `DataRoot.locale` property affects date and text
   formatting.

9. **Co-located tests**: Every source file `foo.ts` has a co-located `foo.test.ts` in the same
   directory. Tests import from `../internal` (same as source files) plus `../../testUtils`. Test
   data comes from `getTestData()` and `getTestDataRoot()` in `packages/data/src/testUtils/`.

10. **No localization in the model**: the data objects hold single-locale strings. The package
    has no localized-string type or `translate`; a locale map (`LocalizedString` of
    `@openvaa/app-shared`) is resolved before the data reaches the model: the Supabase adapter's
    `localizeRow` does it with app-shared's `getLocalized`.

11. **Never fall back to the ambient machine locale**: `packages/data/src/utils/formatAnswer.ts`
    exports `DEFAULT_LOCALE = 'en-US'`, and every `Intl`-backed formatter (`formatDateAnswer`,
    `formatNumberAnswer`) resolves `locale ?? DEFAULT_LOCALE` -- never `locale ?? undefined`.
    `Intl` reads an `undefined` locale as "use the runtime default", which makes rendered output a
    function of the host: the same `Date` renders `10/5/2023` on an `en-US` machine and `5.10.2023`
    on a `fi` one. Under SSR that means a user's dates depend on the server's environment rather
    than on their locale -- a latent defect, not merely a test hazard. Callers that care about the
    rendered locale pass one explicitly; `DataRoot` threads its own `locale` through to every
    formatter.

12. **`MultipleChoiceCategoricalQuestion` has no 2-choice shortcut**: each choice is an independent
    binary subdimension (selected -> `COORDINATE.Max`, unselected -> `COORDINATE.Min`, in `choices`
    order), so `normalizedDimensions === choices.length` even at two choices -- unlike
    `SingleChoiceCategoricalQuestion`, which collapses two choices to one dimension. A multi-select
    question can have several choices selected at once, so the collapse would be wrong. A missing
    value **or an empty selection** (zero selections = unanswered) normalizes to an all-
    `MISSING_VALUE` subdimension array, contributing no distance.

13. **The model never sees a draft**: there is no `draft` property on `Question` or
    `QuestionCategory` and no draft filter in the frontend. A draft question, a question in a draft
    category and a draft category never reach `provideQuestionData()`, because the data provider
    reads questions through `get_questions`, which excludes them for every caller, the Admin App's
    question-info and argument-condensation subtrees included, and the read policies hide them from
    anon and from candidates (the database skill). Only the Admin App's question management reads
    drafts, through its own loads and writer, never into a `DataRoot`.

## Reviewing Data Package Changes

Use this checklist when reviewing or making changes to `packages/data/`:

1. No `instanceof` checks -- use type guards from `utils/typeGuards.ts` or the `objectType`
   property
2. All imports within the package use `../internal` -- never `./index`, never direct
   file-to-file imports
3. New exports added to `internal.ts` in the correct position (base types before dependent
   types)
4. New concrete classes registered in `OBJECT_TYPE`, `ObjectTypeMap`, and `typeGuards.ts`
5. Smart defaults used for property getters -- no bare `undefined` returns for optional string,
   record, or array properties
6. `MISSING_VALUE` not stored in data objects -- only used in matching/normalization context
   (`normalizeValue()`)
7. Tests co-located as `*.test.ts` next to source files, importing from `../internal` and
   `testUtils`
8. Data provision order respected -- elections -> constituencies -> entities+nominations /
   categories+questions

## Key Source Locations

- Entry point: `packages/data/src/index.ts`
- Central barrel: `packages/data/src/internal.ts`
- DataRoot: `packages/data/src/root/dataRoot.ts` (~897 lines)
- Abstract base: `packages/data/src/core/dataObject.ts`
- Object types: `packages/data/src/core/objectTypes.ts`
- Type guards: `packages/data/src/utils/typeGuards.ts`
- Entity variants: `packages/data/src/objects/entities/variants/`
- Question variants: `packages/data/src/objects/questions/variants/`
- Nomination variants: `packages/data/src/objects/nominations/variants/`
- The nomination-shape matrix: `packages/data/src/objects/election/nominationShape.ts` (`NOMINATION_SHAPE`, `isNominableInShape`, `allowedParentTypes`), read from an election as `Election.nominationShape`; see object-model.md § _The nomination shape of an election_
- The rule that one constituency group implies another: `isGroupImpliedBy` in `packages/data/src/objects/constituency/constituencyGroup.ts`, from ids alone. `ConstituencyGroup.impliedBy` asks it strictly; the Admin App's constituency list, which reads stored rows and no `DataRoot`, asks it with `allowEmpty`, so a larger constituency with no smaller one yet still nests
- Question factory: `packages/data/src/objects/questions/variants/variants.ts`
- Answer formatters + `DEFAULT_LOCALE`: `packages/data/src/utils/formatAnswer.ts`
- Test utilities: `packages/data/src/testUtils/`

## Cross-Package Interfaces

Questions implement `MatchableQuestion` from `@openvaa/core` (provides `id`,
`normalizedDimensions`, `normalizeValue`, `isMatchable`). Entities implement `HasAnswers` from `@openvaa/core`
(provides answers record, `getAnswer` method).

The matching skill documents how these interfaces are consumed by algorithms. `MISSING_VALUE`,
`COORDINATE`, `normalizeCoordinate`, and `isMissingValue` are re-exported from `@openvaa/core`
via `internal.ts` for use within the data package.

The nomination-shape matrix is stated twice: here, for the application, and in the database's
`public.nomination_shape_rule`, which refuses a write that breaks it (the database skill). The table
that compares every nomination rule of the two sides, with the test that holds each, is in
`packages/data/README.md` § _Nomination rules: the data model and the database_. A change to either
matrix is a change to both, and to the grid each side asserts.

## Reference Files

- For complete object hierarchy and DataRoot collection types, read [object-model.md](object-model.md)
- For step-by-step guides to adding new entity and question types, read [extension-patterns.md](extension-patterns.md)

## Freshness Record

**Reviewed 2026-08-29** (Phase 153, plan 153-08) at HEAD `7d6aaac47`, branch
`integration/ship-12-squash`. Previous baseline -- the last commit touching `.claude/skills/data/` --
was `14afb2d80` (2026-08-17). `.claude/scripts/audit-skill-drift.sh` reported
`DRIFT 5 commits, 13 files` under this skill's single target, `packages/data/src/`.

### What changed, and what it did to this skill

| Commit | What it did | Effect here |
|---|---|---|
| `34d6535ce` | wired `test:unit` across workspaces; rewrote a nomination-tree test to assert output (one item per tree leaf, each carrying its own election and constituency id) rather than wiring | none -- test assertions only |
| `a81378639` | renamed the test-local `quatenaryChoices` to `quaternaryChoices` | none -- a `const` inside two `*.test.ts` files, not exported API |
| `269e44462` | corrected the `dimesions` typo left in an assertion message | none -- a string literal in a test description |
| `87e02f40b` | comment sweep across core, data, matching, filters | none -- comments only |
| `dce80642f` | unwrapped 3,796 forced line breaks across `packages/` | none -- presentation only |

**Measured, not assumed.** `git diff -w 14afb2d80..HEAD -- packages/data/src/`, with comment and
blank lines filtered out, yields **28** changed lines, and **every one of them is inside a
`*.test.ts` file**. No production source line under `packages/data/src/` changed semantically since
this skill was last reviewed, so the object hierarchy, the entity and question variants, the
nomination model, the smart-default and `MISSING_VALUE` conventions, and the
`MatchableQuestion` / `HasAnswers` cross-package interfaces described above are all unaffected.

**Checked for citation staleness:** `grep -rnE 'quatenary|dimesion' .claude/skills/` returns nothing,
so no skill text quoted either misspelling and nothing needed rewriting on that account.

**No content correction was required by this review** -- recorded as a reviewed no-change rather
than resolved with a content-free touch, because the audit exists to make a human look and this is
what the look found.

**Updated 2026-10-11** (Phase 177, plan 177-21): the nomination shape. `Election` gained the getter
`nominationShape`, and the module `packages/data/src/objects/election/nominationShape.ts` states which entity types an
election admits as nominees and which parent each may name. Key Source Locations and Cross-Package
Interfaces name the module and where its comparison with the database lives; `object-model.md` gains
§ _The nomination shape of an election_. Checked against the source on this date: the four members of
`NOMINATION_SHAPE`, the default, and both functions' answers for each entity type.

**Updated 2026-11-21** (PR 898 review fixes): the drift audit reported `DRIFT 1 commits, 2 files` under
`packages/data/src/` since `0d9c1535`. `1d02d3f0` gave `Election` two never-throwing methods,
`isHeldIn(constituencies)` and `getImpliedConstituency(constituency)`, with tests in
`election.test.ts`; the app now asks `isHeldIn()` where it asked `getApplicableConstituencies()` whether
an election applies, and `ConstituencySelector` asks the election rather than its first constituency
group for the implied constituency. `object-model.md`'s constituency-resolution list grows from three
methods to five and names those callers. Nothing else in the package changed.

**Updated 2026-12-10** (Phase 211, plan 211-02): the ranking question. `PreferenceOrderQuestion`
(`QUESTION_TYPE.PreferenceOrder` = `'preferenceOrder'`, `OBJECT_TYPE.PreferenceOrderQuestion`) is a
matchable `MultipleChoiceQuestion` whose answer is an `Array<Id>` in rank order, best first, encoded
for matching by `normalizePreferenceOrder` from `@openvaa/core` (one dimension per choice pair, one for
two choices). Its `_ensureValue` drops stale ids, makes a duplicate or malformed item missing, and
treats an empty result as missing; the optional count bounds `minSelections`/`maxSelections`, which
it shares with every `MultipleChoiceQuestion`, reach only `isAnswered`; its constructor rejects invalid
bounds, a bound above the choice count included.
Its `ordered` is always `true` and `allowDuplicates` always `false`, and its data type has neither field.
`isChoiceQuestion()` includes it and the new `isPreferenceOrderQuestion()` matches it, while
`isMultipleChoiceCategoricalQuestion()` still matches only the categorical multiple-choice question.
`DataRoot.formatAnswer` gains a ranking branch that formats the labels in rank order through the
`multipleTextAnswer` formatter. Listings changed: `object-model.md` (22 concrete types, the tree, the
matchable list), `extension-patterns.md` step 5 (the guard rule) and `packages/data/README.md` (the
question class diagram, and the removed "not fully implemented" item).

**Updated 2026-12-11** (Phase 216, docs): what a consumer of `PreferenceOrderQuestion` relies on, checked
against `preferenceOrderQuestion.ts` and `multipleChoiceQuestion.ts`. Bounds: the count bounds live on
`MultipleChoiceQuestion` as `minSelections`/`maxSelections` (as set in the data) and
`effectiveMinSelections`/`effectiveMaxSelections`, both halves of the exported
`getEffectiveSelectionBounds(n, minSelections, maxSelections, defaults)`: `defaults` when neither bound
is set, otherwise `{ minSelections ?? 1, maxSelections ?? n }` clamped to `n`. Each subclass supplies
`defaults` through the protected `defaultSelectionBounds` hook: `{ n, n }` for a ranking (every choice
ranked), `{ 1, n }` for `MultipleChoiceCategoricalQuestion`, whose `minSelections` getter also floors a
set 0 to 1. The constructor asserts the set bounds through the protected `selectionBoundsRules` hook and
throws a `DataProvisionError` for a bound that is not a whole number, a minSelections below the rule's
lowest (1 for a ranking, 0 for a categorical question), a maxSelections below 1, or minSelections above
maxSelections; a ranking bound above `n` also throws, a categorical one is clamped to `n`. The input gives its rows a Remove
button unless `effectiveMinSelections === n`, in which case they can only be moved and an optional info question has a Delete answer button. Validity: `MultipleChoiceQuestion.isAnswered` ensures the answer and
accepts it iff `isSelectionCountWithinBounds(length, bounds)` (exported); the matching encoding itself
does not read the bounds. `ensureValue`: removed choice ids are
dropped and the order of the rest kept, a duplicate or non-string item makes the whole value missing,
and `[]` is missing (unanswered). `DataRoot.formatAnswer` formats a ranking as its labels in rank order
through the `multipleTextAnswer` formatter. The base E2E dataset holds one partial opinion ranking
(`test-e2e-base-qu-opin-base-9-ranking`, 4 choices, 2–3) and one complete info ranking
(`test-e2e-base-qu-info-ranking`, 3 choices); the demo template holds a partial and a complete opinion
ranking and a complete info ranking.
