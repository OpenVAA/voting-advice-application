# 246-12 field audit: can a confirmed choice change be written in the browser on a base row?

Re-run of the planner's audit (research Open Question 2), at HEAD `ae013d5f0`, 2026-12-14. The question: is there a field of a base **answered** choice question that the editor renders an input for and that no concurrently running spec reads? If there is, the browser could prove "confirm writes" on it (option b). If not, the proof stays below the browser (option c).

## 1. The locales the editor can edit

`packages/app-shared/src/settings/staticSettings.ts` l.45-58:

```ts
  supportedLocales: [
    { code: 'en', name: 'English', isDefault: true },
    { code: 'fi', name: 'Suomi' },
    { code: 'sv', name: 'Svenska' }
  ]
```

`apps/frontend/src/lib/admin/questions/readinessMessages.ts` l.36-41:

```ts
export function projectLocales(): Array<string> {
  const locales = staticSettings.supportedLocales;
  return [...locales.filter((locale) => locale.isDefault), ...locales.filter((locale) => !locale.isDefault)].map(
    ({ code }) => code
  );
}
```

`QuestionForm.svelte` l.106 `const LOCALE_CODES = projectLocales();`, which is passed to `ChoiceEditor` as `locales`. `ChoiceEditor.svelte` l.80 derives `localeList` from it, and l.253-262 renders one `LocalizedField` per choice card with `locales={localeList}`.

`command grep -rn "choice-label" apps/frontend/src/lib/admin/questions/components`:

```
ChoiceEditor.svelte:262:          testIdPrefix="admin-question-editor-choice-label" />
QuestionForm.svelte.test.ts:406 / 416 / 424 / 439 / 508 / 558 / 602 / 652  (-en, -sv)
ChoiceEditor.svelte.test.ts:143 / 147 / 242                                  (-en, -fi)
```

So the label inputs are `admin-question-editor-choice-label-{en,fi,sv}` and nothing else. A Danish (`da`) label has no input and cannot be set through the editor.

The other choice fields are the id (never editable: it is kept so stored answers keep pointing at it) and, for ordinal types, the value (`admin-question-editor-choice-value`). A value change is semantic, and the stored answers of a Likert question are compared by matching on the value, which every concurrent voter spec scores. Removing or adding a choice changes what every answering screen offers.

## 2. Concurrency

`tests/playwright.config.ts` l.287-308, `PERM_CHAIN_ANCHOR`: `voter-journey`, `contestant-journey`, …, `contestant-entry-phone`, …, `admin-questions`, … All are anchors of the first perm setup, which means none of them waits for another.

The `dependencies` of the four projects:

| Project | Line | dependencies |
|---|---|---|
| `voter-journey` | l.564-569 | `['data-setup-base']` |
| `contestant-journey` | l.921-929 | `['data-setup-contestant-journey']` |
| `contestant-entry-phone` | l.887-895 | `['contestant-entry-scan', 'data-setup-passwordless-session', 'auth-setup']` (and `contestant-entry-scan` l.859 depends on `['data-setup-base']`) |
| `admin-questions` | l.838-846 | `['data-setup-base']` |

None of the three readers depends on `admin-questions`, and `admin-questions` depends on none of them. They run alongside it.

## 3. Each base answered choice question × `en` / `fi` / `sv`

The base dataset (`packages/dev-seed/src/templates/e2e/base.ts`) is English only: `generateTranslationsForAllLocales: false` at l.364. Every choice label is stored as `{ en: … }`, and a `fi` or `sv` screen shows the English text as the fallback.

The choice questions with candidate answers (answer sets at l.239-354) are listed below. The `fi`/`sv` column applies to every row. The base candidate `test-e2e-base-ca-aa-1` (`TEST_CANDIDATE_EXTERNAL_ID`, `tests/tests/utils/testCredentials.ts` l.52), whose stored session `contestant-entry-phone` uses, is nominated in every constituency of the dataset: `nom-reg-n` l.1496, `nom-reg-s` l.1672, `nom-mun-ne` l.1774, `nom-mun-se` l.1881, `nom-mun-sw` l.1951. Its profile, questions overview and preview therefore show every info and opinion question below, including the constituency-scoped `qu-opin-co-mun-se-sw-1` and the `open-filt` pair. `contestant-entry-phone.spec.ts` `FIT_LOCALES = ['fi', 'sv']` (l.68) opens, in each locale, under `the entry screens in Finnish and Swedish` (l.419-455), the `SIGNED_IN_SCREENS` (profile, l.278-296) and the `ANSWER_SCREENS` (questions overview, the page of `LONGEST_OPINION_QUESTION_LABEL = [qu-opin-base-8-multichoice-exact]` l.62, preview; l.299-327). Each is measured with `expectNothingClipped`. A stored `fi`/`sv` label would replace the fallback text those screens measure.

| External id (`test-e2e-base-qu-…`) | Type | `en` reader (concurrent) | `fi` / `sv` reader (concurrent) |
|---|---|---|---|
| `info-multipleChoiceCategorical` | multipleChoiceCategorical | `voter-journey.spec.ts` l.1548 and l.1569 (`Choice A`, `Choice B` filter selections) | `contestant-entry-phone` profile and preview, `fi` and `sv` |
| `info-singleChoiceCategorical` | singleChoiceCategorical | `voter-journey.spec.ts` l.1344 (`Selection Y`) | same |
| `info-ranking` | preferenceOrder | `voter-journey.spec.ts` l.1373, `contestant-journey.spec.ts` l.274 and l.817-859 (`Ranked info A/B/C …`) | same |
| `opin-base-1-likert5` | singleChoiceOrdinal | `voter-journey` question walk (renders every base opinion question's choices; answers by position) | overview, preview |
| `opin-base-2-likert4` | singleChoiceOrdinal | same | same |
| `opin-base-3-likert7` | singleChoiceOrdinal | same | same |
| `opin-base-4-categorical` | singleChoiceCategorical | same | same |
| `opin-base-7-multichoice` | multipleChoiceCategorical | same | same |
| `opin-base-8-multichoice-exact` | multipleChoiceCategorical | same | overview, preview, and the longest-question page (l.62, l.310-318) |
| `opin-base-9-ranking` | preferenceOrder | `voter-journey.spec.ts` l.450-451, `contestant-journey.spec.ts` l.1054-1190 (`Rank option A/B`) | overview, preview |
| `opin-opt-a-1`, `opin-opt-b-1`, `opin-el-reg-1` | singleChoiceOrdinal | `voter-journey` question walk | overview, preview |
| `opin-co-mun-se-sw-1` | singleChoiceOrdinal | `voter-journey` question walk where the constituency is chosen | overview, preview (CA-AA-1 is nominated in `mun-se` and `mun-sw`) |
| `open-filt-mun-ne`, `open-filt-mun-se` | singleChoiceOrdinal | `voter-journey` filter walk | overview, preview |

`command grep -rn "qu-info-\|Choice A\|Selection \|Ranked info" tests/tests/specs` finds the `en` readers quoted above. The Likert labels are not asserted by their text anywhere (`command grep -rn "Fully agree\|Strongly agree\|Option A" tests/tests/specs` finds no match outside this spec). The voter and contestant walks still render them, and a label written there by this spec would be a write to a shared row during their run. UI-SPEC § Axe and E2E Contract forbids such a write.

No cell of the table is empty. No base answered choice question has a choice field that the editor renders and that no concurrent spec reads.

## 4. Why an owned answered question needs a publish window

`apps/supabase/schema/105-answers.sql` l.18: "Refuses an answer to a draft question, or to a question of a draft category, with OV011 for every writer". l.51-53: `IF private.question_is_draft (p_question_id::uuid, NEW.project_id) THEN RAISE … USING ERRCODE = 'OV011'`. The owned categories are seeded as drafts (`seedOwnedRows`, `draft: true`). To answer an owned question, the spec would have to publish it, write an answer and make it a draft again. Concurrent voter specs list every published question of the project and could see it during that window (research Pitfall 2, option a, rejected).

## Verdict

verdict: option-c
"Confirm writes" is proven below the browser: the 246-10 `QuestionForm` component test (Confirm sets `confirmed=true` and submits), the 246-09 route test (`confirmed=true` leads to a write), the 246-07 `adminWriter` test (a data row gives `saved`) and the 246-12 pgTAP relabel cells in `81-question-integrity-guards.test.sql`. In the browser, the OV012 test confirms the change and gets the database's refusal.
