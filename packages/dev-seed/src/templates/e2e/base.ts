/**
 * `base` built-in template — journey scaffolding.
 *
 * The canonical dataset for the voter journey at tests/tests/specs/voter/voter-journey.spec.ts.
 *
 * The single canonical base dataset; all external_ids carry the `test-e2e-base-` prefix and are cleared by `runTeardown('test-e2e-base-', client)`.
 * Runs as the base playwright chain (data-setup-base → voter-journey → data-teardown-base).
 *
 * ## Convention (top-of-file invariants)
 *
 * - `externalIdPrefix: ''` — fixed[] external_ids are pre-written with the
 *   full `test-e2e-base-` literal so `runTeardown('test-e2e-base-', ...)`
 *   matches verbatim.
 * - external_id kebabing: `test-e2e-base-{group}-{name}` lowercase. Symbolic
 *   names map as:
 *     - Elections:           test-e2e-base-el-reg, test-e2e-base-el-mun
 *     - Constituency groups: test-e2e-base-cg-reg, test-e2e-base-cg-mun
 *     - Constituencies:      test-e2e-base-co-reg-n, test-e2e-base-co-reg-s, test-e2e-base-co-mun-ne, test-e2e-base-co-mun-nw, test-e2e-base-co-mun-se, test-e2e-base-co-mun-sw
 *     - Question categories: test-e2e-base-qg-info, test-e2e-base-qg-opin-base, test-e2e-base-qg-opin-opt-a, test-e2e-base-qg-opin-opt-b, test-e2e-base-qg-opin-el-reg, test-e2e-base-qg-opin-co-mun-se-sw, test-e2e-base-qg-opin-filt-a, test-e2e-base-qg-opin-filt-b
 *     - Questions:           test-e2e-base-qu-info-{type}, test-e2e-base-qu-info-ranking, test-e2e-base-qu-opin-base-{i}-{type}, test-e2e-base-qu-opin-opt-a-1, test-e2e-base-qu-opin-opt-b-1, test-e2e-base-qu-opin-el-reg-1, test-e2e-base-qu-opin-co-mun-se-sw-1, test-e2e-base-qu-open-filt-mun-ne, test-e2e-base-qu-open-filt-mun-se
 *     - Alliances:           test-e2e-base-al-a, test-e2e-base-al-b
 *     - Organisations:       test-e2e-base-or-aa, test-e2e-base-or-ab, test-e2e-base-or-ba, test-e2e-base-or-bb, test-e2e-base-or-c, and the unconfirmed test-e2e-base-or-sel, test-e2e-base-or-invitation, test-e2e-base-or-registration, test-e2e-base-or-admin-contestants and test-e2e-base-or-admin-review
 *     - Candidates:          test-e2e-base-ca-{org}-{name} or test-e2e-base-ca-{org}-{n}-gen; the two unconfirmed selection rows are test-e2e-base-ca-sel-{a|b}, the unconfirmed invitation row is test-e2e-base-ca-invitation, the four unconfirmed rows reserved for the registration, recovery and scan tests are test-e2e-base-ca-registration, test-e2e-base-ca-recovery and test-e2e-base-ca-scan-{open|used}, and the unconfirmed row reserved for the Admin App's account-flow tests is test-e2e-base-ca-admin-flows, and the five unconfirmed rows reserved for the Admin App's contestant-management tests are test-e2e-base-ca-admin-contestants-{a|b|c|fix|idp}, and the six reserved for the Admin App's nomination-review tests are test-e2e-base-ca-admin-review-{a|b|c|d|e|name}
 *     - Nominations:         test-e2e-base-nom-{constituency-stub}-{entity-type}-{entity-name}
 * - `generateTranslationsForAllLocales: false` (single-locale E2E).
 * - `seed: 42` for deterministic generation.
 *
 * ## Hierarchy
 *
 * Per-constituency parent_id: each CO-Mun-* has parent_id pointing at the matching CO-Reg-* (the Reg constituency). This is implemented via `parent: { external_id }` on each CO-Mun row — the ConstituenciesGenerator passes the sentinel to bulk_import which resolves it server-side (see `ConstituenciesGenerator`).
 *   - CO-Mun-NE → parent CO-Reg-N
 *   - CO-Mun-NW → parent CO-Reg-N
 *   - CO-Mun-SE → parent CO-Reg-S
 *   - CO-Mun-SW → parent CO-Reg-S
 * NOTE: the "fully hierarchical, with CG-Reg as parent" arrangement is realized at the per-constituency level rather than at the CG level — there is no CG-level parent relationship in the dev-seed pipeline today.
 *
 * ## Question scoping
 *
 * - QG-Opin-EL-Reg carries `_elections: { external_id: ['test-e2e-base-el-reg'] }`
 *   so linkQuestionScopes (supabaseAdminClient.ts) resolves to `election_ids: [uuid(test-e2e-base-el-reg)]` on the question_categories row.
 * - QG-Opin-CO-Mun-SE-SW carries `_constituencies: { external_id: [...] }`
 *   resolved by linkQuestionScopes to `constituency_ids: [uuid(...)]` JSONB on the question_categories row.
 * - Per-question constituency scoping (QU-Open-Filt-Mun-NE under QG-Opin-Filt-A
 *   and QU-Open-Filt-Mun-SE under QG-Opin-Filt-B) carries the same `_constituencies: { external_id: [...] }` sentinel on the question row; resolved to `questions.constituency_ids` JSONB.
 *
 * ## Partial-answer candidate arrangement
 *
 * The voter journey skips QU-Opin-Opt-A-1 and QU-Opin-EL-Reg-1; skips QU-Open-Filt-Mun-NE; and never sees QG-Opin-Opt-B (unchecked) nor QG-Opin-CO-Mun-SE-SW (filtered out for CO-Mun-NE). CA-AA-Special's answer arrangement — one of two partial-answer roles — exercises this 4-case matrix:
 *   - (a) base-1, base-3, base-4, base-5: both answered
 *   - (b) base-2: voter answered, entity missing
 *   - (c) Opt-A-1 + EL-Reg-1: voter missing (skipped), entity answered
 *   - (d) Filt-Mun-NE: both missing (voter skipped + entity missing)
 *
 * ## Settings
 *
 * `BASE_APP_SETTINGS` (exported) is this dataset's settings literal; variants compose over it via `mergeSettings(...)`.
 */

import type { Json } from '@openvaa/supabase-types';
import type { Template } from '../../template/types';

// ---------------------------------------------------------------------------
// Choice arrays
// ---------------------------------------------------------------------------

const LIKERT_5_EN: Array<{ id: string; label: { en: string }; normalizableValue: number }> = [
  { id: '1', label: { en: 'Fully disagree' }, normalizableValue: 1 },
  { id: '2', label: { en: 'Somewhat disagree' }, normalizableValue: 2 },
  { id: '3', label: { en: 'Neutral' }, normalizableValue: 3 },
  { id: '4', label: { en: 'Somewhat agree' }, normalizableValue: 4 },
  { id: '5', label: { en: 'Fully agree' }, normalizableValue: 5 }
];

const LIKERT_4_EN: Array<{ id: string; label: { en: string }; normalizableValue: number }> = [
  { id: '1', label: { en: 'Strongly disagree' }, normalizableValue: 1 },
  { id: '2', label: { en: 'Disagree' }, normalizableValue: 2 },
  { id: '3', label: { en: 'Agree' }, normalizableValue: 3 },
  { id: '4', label: { en: 'Strongly agree' }, normalizableValue: 4 }
];

const LIKERT_7_EN: Array<{ id: string; label: { en: string }; normalizableValue: number }> = [
  { id: '1', label: { en: 'Strongly disagree' }, normalizableValue: 1 },
  { id: '2', label: { en: 'Disagree' }, normalizableValue: 2 },
  { id: '3', label: { en: 'Somewhat disagree' }, normalizableValue: 3 },
  { id: '4', label: { en: 'Neutral' }, normalizableValue: 4 },
  { id: '5', label: { en: 'Somewhat agree' }, normalizableValue: 5 },
  { id: '6', label: { en: 'Agree' }, normalizableValue: 6 },
  { id: '7', label: { en: 'Strongly agree' }, normalizableValue: 7 }
];

const OPIN_CATEGORICAL_EN: Array<{ id: string; label: { en: string } }> = [
  { id: 'a', label: { en: 'Option A' } },
  { id: 'b', label: { en: 'Option B' } },
  { id: 'c', label: { en: 'Option C' } }
];

// Multi-choice categorical opinion choices. 4 choices so the over-max boundary (4 selections vs maxSelections 3) is exercisable and the POLAR_MAX / POLAR_MIN answer templates can pick disjoint 2-choice subsets for maximal subdimension distance.
const OPIN_MULTICHOICE_EN: Array<{ id: string; label: { en: string } }> = [
  { id: 'a', label: { en: 'Multi option A' } },
  { id: 'b', label: { en: 'Multi option B' } },
  { id: 'c', label: { en: 'Multi option C' } },
  { id: 'd', label: { en: 'Multi option D' } }
];

// Ranking (preferenceOrder) opinion choices. 4 choices with a 2..3 window, so a partial ranking is allowed and each ranked row has a Remove button.
const OPIN_RANKING_EN: Array<{ id: string; label: { en: string } }> = [
  { id: 'a', label: { en: 'Rank option A' } },
  { id: 'b', label: { en: 'Rank option B' } },
  { id: 'c', label: { en: 'Rank option C' } },
  { id: 'd', label: { en: 'Rank option D' } }
];

// Ranking (preferenceOrder) info choices. The question sets no bounds, so an answer ranks all three.
const INFO_RANKING_EN: Array<{ id: string; label: { en: string } }> = [
  { id: 'a', label: { en: 'Ranked info A' } },
  { id: 'b', label: { en: 'Ranked info B' } },
  { id: 'c', label: { en: 'Ranked info C' } }
];

const INFO_MULTIPLE_CHOICE_EN: Array<{ id: string; label: { en: string } }> = [
  { id: 'a', label: { en: 'Choice A' } },
  { id: 'b', label: { en: 'Choice B' } },
  { id: 'c', label: { en: 'Choice C' } },
  { id: 'd', label: { en: 'Choice D' } }
];

const INFO_SINGLE_CATEGORICAL_EN: Array<{ id: string; label: { en: string } }> = [
  { id: 'x', label: { en: 'Selection X' } },
  { id: 'y', label: { en: 'Selection Y' } },
  { id: 'z', label: { en: 'Selection Z' } }
];

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export const BASE_APP_SETTINGS = {
  entityDetails: {
    contents: {
      candidate: ['info', 'opinions'],
      organization: ['info', 'children', 'opinions'],
      alliance: ['info', 'children']
    },
    showMissingElectionSymbol: {
      candidate: true,
      organization: false
    },
    showMissingAnswers: {
      candidate: true,
      organization: true
    }
  },
  header: {
    showFeedback: true,
    showHelp: true
  },
  headerStyle: {
    dark: {
      bgColor: 'var(--color-base-300)',
      overImgBgColor: 'transparent'
    },
    light: {
      bgColor: 'var(--color-base-300)',
      overImgBgColor: 'transparent'
    },
    imgSize: 'cover',
    imgPosition: 'center'
  },
  entities: {
    hideIfMissingAnswers: {
      candidate: false
    },
    showAllNominations: true
  },
  matching: {
    minimumAnswers: 5,
    organizationMatching: 'impute'
  },
  questions: {
    categoryIntros: {
      allowSkip: true,
      show: true
    },
    interactiveInfo: {
      enabled: false
    },
    questionsIntro: {
      allowCategorySelection: true,
      show: true
    },
    showCategoryTags: true,
    showResultsLink: true
  },
  results: {
    cardContents: {
      // Seed-time resolver: the {externalId} shape is flattened to the question's DB UUID by the Writer's Pass-5 resolver (resolveAppSettingsExternalIds) BEFORE the merge_jsonb_column RPC. The persisted JSONB contains plain UUID strings; e2e/base.ts never hardcodes post-seed UUIDs.
      candidate: ['submatches', { question: { externalId: 'test-e2e-base-qu-info-text' } }],
      organization: ['children'],
      alliance: ['children']
    },
    showFeedbackPopup: 180,
    showSurveyPopup: 500,
    // 'alliance' MUST be strictly LAST — the Org-first imputation cascade invariant in `matchState.svelte.ts` requires 'organization' to precede 'alliance' or orgProxiesById is empty and alliance scores silently degrade. Adding 'alliance' here is the single switch that turns on BOTH alliance matching and the results tab.
    sections: ['candidate', 'organization', 'alliance']
  },
  elections: {
    disallowSelection: false,
    showElectionTags: true
    // `startFromConstituencyGroup` is deliberately OMITTED rather than set to `undefined`: the two are equivalent here, but JSONB drops `undefined` on serialize, so writing the literal breaks post-seed `toMatchObject` parity.
  },
  access: {
    contestantApp: true,
    voterApp: true,
    adminApp: true,
    underMaintenance: false,
    contestantEditing: 'open'
  },
  notifications: {
    contestantApp: null,
    voterApp: null
  },
  // The whole root: a stored `servedEntityTypes` replaces the default whole, and the voter loaders merge the row over the static settings only. Both entity types are served, so the app names itself for candidates and parties; candidates and organizations alike register by email or code.
  contestantApp: {
    questions: {
      hideHero: false,
      hideVideo: false
    },
    servedEntityTypes: {
      candidate: { registrationModes: ['email', 'code'] },
      organization: { registrationModes: ['email', 'code'] }
    }
  }
  // `satisfies Json`, not `as const`: this object is written straight into the `app_settings.settings` JSONB column, whose type is the MUTABLE `Json`.
} satisfies Json;

// ---------------------------------------------------------------------------
// Info-question answers — every candidate gets a default for each info question, unless a row states a reason not to.
// ---------------------------------------------------------------------------

const DEFAULT_INFO_ANSWERS: Record<string, { value: unknown }> = {
  'test-e2e-base-qu-info-multipleChoiceCategorical': { value: ['a', 'b'] },
  'test-e2e-base-qu-info-singleChoiceCategorical': { value: 'y' },
  'test-e2e-base-qu-info-text': { value: { en: 'Default candidate biography text.' } },
  'test-e2e-base-qu-info-text-longText': {
    value: {
      en: 'Default longer biography text used to exercise the longText render branch in the voter entity-detail info tab.'
    }
  },
  'test-e2e-base-qu-info-text-link': { value: 'https://example.com/candidate-link' },
  'test-e2e-base-qu-info-number': { value: 42 },
  'test-e2e-base-qu-info-boolean': { value: true },
  'test-e2e-base-qu-info-date': { value: '1980-06-15' },
  // Two campaign-keyword strings; the voter-journey asserts both render on the entity-detail info tab (round-trip read proof).
  'test-e2e-base-qu-info-multipleText': { value: ['Campaign keyword alpha', 'Campaign keyword beta'] },
  // The rank order differs from the choice order, so an assertion of the order cannot pass on the choice order.
  'test-e2e-base-qu-info-ranking': { value: ['c', 'a', 'b'] }
};

function withInfoAnswers(extra: Record<string, { value: unknown }>): Record<string, { value: unknown }> {
  return { ...DEFAULT_INFO_ANSWERS, ...extra };
}

// Opinion-answer templates. Every non-special candidate uses ONE of these three templates verbatim; CA-AA-Special retains its asymmetric partial-answer arrangement (see the top-of-file docstring, "Partial-answer candidate arrangement").
//
// Coverage: all 15 opinion questions across all categories — base 1-9 (likert5/likert4/likert7/categorical/boolean/number/multi-choice 2..3/multi-choice exact-1/ranking 2..3), opt-a/opt-b (singleChoiceOrdinal likert5), el-reg-1 (singleChoiceOrdinal), co-mun-se-sw-1 (singleChoiceOrdinal), open-filt-mun-ne/se (singleChoiceOrdinal).
// Candidates outside a given scope still carry the answer; the matching algorithm picks only in-scope questions per voter, so the extra answers are inert (they cost ~nothing on import).
const POLAR_MAX: Record<string, { value: unknown }> = {
  'test-e2e-base-qu-opin-base-1-likert5': { value: '5' },
  'test-e2e-base-qu-opin-base-2-likert4': { value: '4' },
  'test-e2e-base-qu-opin-base-3-likert7': { value: '7' },
  'test-e2e-base-qu-opin-base-4-categorical': { value: 'c' },
  'test-e2e-base-qu-opin-base-5-boolean': { value: true },
  // Number values are JSON numbers (not strings); multi-choice values are choice-id arrays respecting 2..3 selections, POLAR_MAX/POLAR_MIN disjoint for maximal subdimension distance.
  'test-e2e-base-qu-opin-base-6-number': { value: 10 },
  'test-e2e-base-qu-opin-base-7-multichoice': { value: ['a', 'b'] },
  // Base-8 (exact-one multi-choice) is DELIBERATELY MATCHING-NEUTRAL: every answer template below gives it the SAME value (['a']), and every automated walk selects checkboxes from index 0 upward, so the voter also lands on 'a' in BOTH answerMode='min' and 'max'. Every candidate therefore sits at distance 0 on this dimension.
  //
  // Why that is safe rather than lazy: a categorical question's subdimensions are re-weighted to one dimension's worth of total weight (the subdimension weighting in `@openvaa/matching`'s `metric.ts`), so base-8 adds exactly 1 unit to the maximum possible distance and 0 to every candidate's actual distance. Scores become 1 - D/(Dmax+1) with D unchanged — a strictly monotone transform, so the existing ranking assertions (POLAR_MAX first at 100%, POLAR_MIN last, the min-walk ordering) are preserved EXACTLY rather than merely "probably".
  //
  // Base-7 above remains the multi-choice MATCHING-coverage question (its POLAR_MAX/POLAR_MIN values are disjoint on purpose); base-8's job is the `selectExact` helper-text render guard, not matching discrimination.
  'test-e2e-base-qu-opin-base-8-multichoice-exact': { value: ['a'] },
  // Base-9 (ranking 2..3) is matching-neutral like base-8: every template ranks ['a', 'b'], and every automated walk ranks the pool's rows from the first, so the voter ranks ['a', 'b'] too, in answerMode 'min' and 'max' alike.
  'test-e2e-base-qu-opin-base-9-ranking': { value: ['a', 'b'] },
  'test-e2e-base-qu-opin-opt-a-1': { value: '5' },
  'test-e2e-base-qu-opin-opt-b-1': { value: '5' },
  'test-e2e-base-qu-opin-el-reg-1': { value: '5' },
  'test-e2e-base-qu-opin-co-mun-se-sw-1': { value: '5' },
  'test-e2e-base-qu-open-filt-mun-ne': { value: '5' },
  'test-e2e-base-qu-open-filt-mun-se': { value: '5' }
};

const NEAR_MAX: Record<string, { value: unknown }> = {
  'test-e2e-base-qu-opin-base-1-likert5': { value: '4' },
  'test-e2e-base-qu-opin-base-2-likert4': { value: '3' },
  'test-e2e-base-qu-opin-base-3-likert7': { value: '6' },
  'test-e2e-base-qu-opin-base-4-categorical': { value: 'b' },
  'test-e2e-base-qu-opin-base-5-boolean': { value: true },
  'test-e2e-base-qu-opin-base-6-number': { value: 8 },
  'test-e2e-base-qu-opin-base-7-multichoice': { value: ['a', 'b', 'c'] },
  // Matching-neutral by construction — see the POLAR_MAX note above.
  'test-e2e-base-qu-opin-base-8-multichoice-exact': { value: ['a'] },
  'test-e2e-base-qu-opin-base-9-ranking': { value: ['a', 'b'] },
  'test-e2e-base-qu-opin-opt-a-1': { value: '4' },
  'test-e2e-base-qu-opin-opt-b-1': { value: '4' },
  'test-e2e-base-qu-opin-el-reg-1': { value: '4' },
  'test-e2e-base-qu-opin-co-mun-se-sw-1': { value: '4' },
  'test-e2e-base-qu-open-filt-mun-ne': { value: '4' },
  'test-e2e-base-qu-open-filt-mun-se': { value: '4' }
};

const POLAR_MIN: Record<string, { value: unknown }> = {
  'test-e2e-base-qu-opin-base-1-likert5': { value: '1' },
  'test-e2e-base-qu-opin-base-2-likert4': { value: '1' },
  'test-e2e-base-qu-opin-base-3-likert7': { value: '1' },
  'test-e2e-base-qu-opin-base-4-categorical': { value: 'a' },
  'test-e2e-base-qu-opin-base-5-boolean': { value: false },
  'test-e2e-base-qu-opin-base-6-number': { value: 0 },
  'test-e2e-base-qu-opin-base-7-multichoice': { value: ['c', 'd'] },
  // Matching-neutral by construction — see the POLAR_MAX note above. NOT the opposite of POLAR_MAX on purpose: base-8 must not shift any score.
  'test-e2e-base-qu-opin-base-8-multichoice-exact': { value: ['a'] },
  'test-e2e-base-qu-opin-base-9-ranking': { value: ['a', 'b'] },
  'test-e2e-base-qu-opin-opt-a-1': { value: '1' },
  'test-e2e-base-qu-opin-opt-b-1': { value: '1' },
  'test-e2e-base-qu-opin-el-reg-1': { value: '1' },
  'test-e2e-base-qu-opin-co-mun-se-sw-1': { value: '1' },
  'test-e2e-base-qu-open-filt-mun-ne': { value: '1' },
  'test-e2e-base-qu-open-filt-mun-se': { value: '1' }
};

// Middle values with tiebreak-to-min:
//   likert5 (1-5):   middle = '3'
//   likert4 (1-4):   middle = 2.5 → tiebreak-to-min → '2'
//   likert7 (1-7):   middle = '4'
//   categorical:     middle = 'b' (choices a/b/c)
//   boolean:         no middle → tiebreak-to-min → false
const GENERIC: Record<string, { value: unknown }> = {
  'test-e2e-base-qu-opin-base-1-likert5': { value: '3' },
  'test-e2e-base-qu-opin-base-2-likert4': { value: '2' },
  'test-e2e-base-qu-opin-base-3-likert7': { value: '4' },
  'test-e2e-base-qu-opin-base-4-categorical': { value: 'b' },
  'test-e2e-base-qu-opin-base-5-boolean': { value: false },
  // Number midpoint (0..10 → 5); multi-choice mid subset (2 in range).
  'test-e2e-base-qu-opin-base-6-number': { value: 5 },
  'test-e2e-base-qu-opin-base-7-multichoice': { value: ['b', 'c'] },
  // Matching-neutral by construction — see the POLAR_MAX note above.
  'test-e2e-base-qu-opin-base-8-multichoice-exact': { value: ['a'] },
  'test-e2e-base-qu-opin-base-9-ranking': { value: ['a', 'b'] },
  'test-e2e-base-qu-opin-opt-a-1': { value: '3' },
  'test-e2e-base-qu-opin-opt-b-1': { value: '3' },
  'test-e2e-base-qu-opin-el-reg-1': { value: '3' },
  'test-e2e-base-qu-opin-co-mun-se-sw-1': { value: '3' },
  'test-e2e-base-qu-open-filt-mun-ne': { value: '3' },
  'test-e2e-base-qu-open-filt-mun-se': { value: '3' }
};

// ---------------------------------------------------------------------------
// Template
// ---------------------------------------------------------------------------

export const baseTemplate: Template = {
  seed: 42,
  externalIdPrefix: '',
  generateTranslationsForAllLocales: false,

  // ------------------------------------------------------------------- elections
  elections: {
    count: 0,
    fixed: [
      {
        external_id: 'test-e2e-base-el-reg',
        name: { en: '[el-reg] Regional Election' },
        short_name: { en: 'Regional' },
        nomination_shape: 'organization_list_and_independents',
        election_date: '2026-06-15',
        sort_order: 0,
        multiple_rounds: false,
        current_round: 1,
        constituency_groups: [{ external_id: 'test-e2e-base-cg-reg' }]
      },
      {
        external_id: 'test-e2e-base-el-mun',
        name: { en: '[el-mun] Municipal Election' },
        short_name: { en: 'Municipal' },
        nomination_shape: 'organization_list_and_independents',
        election_date: '2026-06-15',
        sort_order: 1,
        multiple_rounds: false,
        current_round: 1,
        constituency_groups: [{ external_id: 'test-e2e-base-cg-mun' }]
      }
    ]
  },

  // ------------------------------------------------------------- constituency_groups
  constituency_groups: {
    count: 0,
    fixed: [
      {
        external_id: 'test-e2e-base-cg-reg',
        name: { en: '[cg-reg] Regions' },
        sort_order: 0,
        constituencies: [{ external_id: 'test-e2e-base-co-reg-n' }, { external_id: 'test-e2e-base-co-reg-s' }]
      },
      {
        external_id: 'test-e2e-base-cg-mun',
        name: { en: '[cg-mun] Municipalities' },
        sort_order: 1,
        constituencies: [
          { external_id: 'test-e2e-base-co-mun-ne' },
          { external_id: 'test-e2e-base-co-mun-nw' },
          { external_id: 'test-e2e-base-co-mun-se' },
          { external_id: 'test-e2e-base-co-mun-sw' }
        ]
      }
    ]
  },

  // ------------------------------------------------------------------- constituencies

  // CO-Mun-* rows carry `parent: { external_id }` → resolves to parent_id on the constituencies table via bulk_import (see `ConstituenciesGenerator`).
  constituencies: {
    count: 0,
    fixed: [
      {
        external_id: 'test-e2e-base-co-reg-n',
        name: { en: '[co-reg-n] Region North' },
        sort_order: 0
      },
      {
        external_id: 'test-e2e-base-co-reg-s',
        name: { en: '[co-reg-s] Region South' },
        sort_order: 1
      },
      {
        external_id: 'test-e2e-base-co-mun-ne',
        name: { en: '[co-mun-ne] Municipality North-East' },
        sort_order: 2,
        parent: { external_id: 'test-e2e-base-co-reg-n' }
      },
      {
        external_id: 'test-e2e-base-co-mun-nw',
        name: { en: '[co-mun-nw] Municipality North-West' },
        sort_order: 3,
        parent: { external_id: 'test-e2e-base-co-reg-n' }
      },
      {
        external_id: 'test-e2e-base-co-mun-se',
        name: { en: '[co-mun-se] Municipality South-East' },
        sort_order: 4,
        parent: { external_id: 'test-e2e-base-co-reg-s' }
      },
      {
        external_id: 'test-e2e-base-co-mun-sw',
        name: { en: '[co-mun-sw] Municipality South-West' },
        sort_order: 5,
        parent: { external_id: 'test-e2e-base-co-reg-s' }
      }
    ]
  },

  // ------------------------------------------------------------------- organizations
  organizations: {
    count: 0,
    fixed: [
      {
        external_id: 'test-e2e-base-or-aa',
        name: { en: '[or-aa] Party AA' },
        short_name: { en: 'AA' },
        color: { normal: '#1f4ea0', dark: '#7aa3d6' },
        sort_order: 0
      },
      {
        external_id: 'test-e2e-base-or-ab',
        name: { en: '[or-ab] Party AB' },
        short_name: { en: 'AB' },
        color: { normal: '#3a72c2', dark: '#8db5dc' },
        sort_order: 1
      },
      {
        external_id: 'test-e2e-base-or-ba',
        name: { en: '[or-ba] Party BA' },
        short_name: { en: 'BA' },
        color: { normal: '#a82525', dark: '#d67070' },
        sort_order: 2
      },
      {
        external_id: 'test-e2e-base-or-bb',
        name: { en: '[or-bb] Party BB - Best-Regional-Party' },
        short_name: { en: 'BB' },
        color: { normal: '#c24545', dark: '#dc8d8d' },
        sort_order: 3
      },
      {
        external_id: 'test-e2e-base-or-c',
        name: { en: '[or-c] Party C' },
        short_name: { en: 'C' },
        color: { normal: '#1f8b3c', dark: '#6bdc88' },
        sort_order: 4
      },
      // OR-Sel is reserved for entity-selection tests, with CA-Sel-A and CA-Sel-B below: three rows a test may edit. It is seeded unconfirmed, so voters see neither it nor its nomination, and a write to it cannot move a voter assertion. The dataset gives it no editor; a test that edits it grants its own.
      {
        external_id: 'test-e2e-base-or-sel',
        name: { en: '[or-sel] Party Sel' },
        short_name: { en: 'SEL' },
        color: { normal: '#6b3fa0', dark: '#b79ad9' },
        confirmed: false,
        sort_order: 5
      },
      // OR-Invitation is the organization invitation tests promise a grant on, with CA-Invitation below. It is seeded unconfirmed and has no nomination, so it can never be public; an invitation confirms it only when its call says so. The dataset gives it no editor.
      {
        external_id: 'test-e2e-base-or-invitation',
        name: { en: '[or-invitation] Party Invitation' },
        short_name: { en: 'INV' },
        color: { normal: '#8a5a00', dark: '#d9b36b' },
        confirmed: false,
        sort_order: 6
      },
      // OR-Registration is the organization registration tests promise a grant on, with CA-Registration below, so that they share no row with the invitation tests that run beside them. It is seeded unconfirmed and has no nomination, so it can never be public, even after an invitation whose call confirms it. The dataset gives it no answer and no editor.
      {
        external_id: 'test-e2e-base-or-registration',
        name: { en: '[or-registration] Party Registration' },
        short_name: { en: 'REG' },
        color: { normal: '#0f6b6b', dark: '#6bcfcf' },
        confirmed: false,
        sort_order: 7
      },
      // OR-Admin-Contestants is the organization the Admin App's contestant-management tests list and edit. It has one unconfirmed nomination, in EL-Reg / CO-Reg-N under AL-A's nomination there, and is itself unconfirmed, so it can never be public. The dataset gives it no answer and no editor.
      {
        external_id: 'test-e2e-base-or-admin-contestants',
        name: { en: 'Admin Contestants Party' },
        short_name: { en: 'ACP' },
        confirmed: false,
        sort_order: 8
      },
      // OR-Admin-Review is the party the Admin App's nomination-review tests link requested parties to and merge placeholders into. It is named as CA-Admin-Review-A and -B request it, so it is the one party their request matches. It has no nomination in the dataset, is itself unconfirmed and has no answer or editor, so it can never be public.
      {
        external_id: 'test-e2e-base-or-admin-review',
        name: { en: 'E2E Review Party' },
        confirmed: false,
        sort_order: 9
      }
    ]
  },

  // ------------------------------------------------------------------- alliances
  alliances: {
    count: 0,
    fixed: [
      {
        external_id: 'test-e2e-base-al-a',
        name: { en: '[al-a] Alliance A' },
        short_name: { en: 'AL-A' },
        color: { normal: '#1f4ea0', dark: '#7aa3d6' },
        sort_order: 0
      },
      {
        external_id: 'test-e2e-base-al-b',
        name: { en: '[al-b] Alliance B' },
        short_name: { en: 'AL-B' },
        color: { normal: '#a82525', dark: '#d67070' },
        sort_order: 1
      }
    ]
  },

  // -------------------------------------------------------------- question_categories

  // 8 categories total: 1 info + 7 opinion (Base + Opt-A + Opt-B + EL-Reg scoped + CO-Mun-SE-SW scoped + Filt-A + Filt-B).
  // Scoping refs (resolved by linkQuestionScopes from `_<sentinel>` shape):
  //   - QG-Opin-EL-Reg → `_elections` sentinel → election_ids JSONB column.
  //   - QG-Opin-CO-Mun-SE-SW → `_constituencies` sentinel → constituency_ids
  //     JSONB column. Per-question (test-e2e-base-qu-open-filt-mun-ne / -se) entries in `questions` use the same `_constituencies` sentinel.
  question_categories: {
    count: 0,
    fixed: [
      {
        external_id: 'test-e2e-base-qg-info',
        name: { en: '[qg-info] Info Questions' },
        category_type: 'info',
        sort_order: 0
      },
      {
        external_id: 'test-e2e-base-qg-opin-base',
        name: { en: '[qg-opin-base] Base Opinion Questions' },
        category_type: 'opinion',
        custom_data: { hero: { url: '/images/e2e-test-image-1.jpg', type: 'image' } },
        sort_order: 1
      },
      {
        external_id: 'test-e2e-base-qg-opin-opt-a',
        name: { en: '[qg-opin-opt-a-NotSelected] Optional Opinion Questions A' },
        category_type: 'opinion',
        sort_order: 2
      },
      {
        external_id: 'test-e2e-base-qg-opin-opt-b',
        name: { en: '[qg-opin-opt-b-Skipped] Optional Opinion Questions B' },
        category_type: 'opinion',
        sort_order: 3
      },
      {
        external_id: 'test-e2e-base-qg-opin-el-reg',
        name: { en: '[qg-opin-el-reg] Opinion Questions for Regional Elections Only' },
        category_type: 'opinion',
        sort_order: 4,
        _elections: { external_id: ['test-e2e-base-el-reg'] }
      },
      {
        external_id: 'test-e2e-base-qg-opin-co-mun-se-sw',
        name: { en: '[qg-opin-co-mun-se-sw] Opinion Questions for Municipalities SE and SW Only' },
        category_type: 'opinion',
        sort_order: 5,
        _constituencies: { external_id: ['test-e2e-base-co-mun-se', 'test-e2e-base-co-mun-sw'] }
      },
      {
        external_id: 'test-e2e-base-qg-opin-filt-a',
        name: { en: '[qg-opin-filt-a] Opinion Questions Filtered per Question NE' },
        category_type: 'opinion',
        sort_order: 6
      },
      {
        external_id: 'test-e2e-base-qg-opin-filt-b',
        name: { en: '[qg-opin-filt-b] Opinion Questions Filtered per Question SE' },
        category_type: 'opinion',
        sort_order: 7
      }
    ]
  },

  // ------------------------------------------------------------------- questions

  // 28 questions = 13 info + 15 opinion.
  //   info    (13): 9 general (multipleChoiceCategorical, singleChoiceCategorical, text, text-longText, text-link, number, boolean, date, multipleText) + 3 constituency-filtered (filt-mun-only, filt-co-reg-n, filt-co-reg-s) + 1 complete ranking (ranking).
  //   opinion (15): 9 in QG-Opin-Base + Opt-A-1 + Opt-B-1 + EL-Reg-1 + CO-Mun-SE-SW-1 + Filt-Mun-NE + Filt-Mun-SE.
  // The enumeration above is derived from the `fixed` array below and is the authoritative count — do not trust any figure stated elsewhere.
  questions: {
    count: 0,
    fixed: [
      // QG-Info — 9 questions covering all info question types
      {
        external_id: 'test-e2e-base-qu-info-multipleChoiceCategorical',
        type: 'multipleChoiceCategorical',
        name: { en: '[qu-info-multipleChoiceCategorical] Info: pick multiple categories that apply.' },
        choices: INFO_MULTIPLE_CHOICE_EN,
        category: { external_id: 'test-e2e-base-qg-info' },
        custom_data: { filterable: true },
        allow_open: false,
        required: false,
        sort_order: 0
      },
      {
        external_id: 'test-e2e-base-qu-info-singleChoiceCategorical',
        type: 'singleChoiceCategorical',
        name: { en: '[qu-info-singleChoiceCategorical] Info: pick one category.' },
        choices: INFO_SINGLE_CATEGORICAL_EN,
        category: { external_id: 'test-e2e-base-qg-info' },
        // filterable:false — this question is deliberately NOT filterable
        allow_open: false,
        required: false,
        sort_order: 1
      },
      {
        external_id: 'test-e2e-base-qu-info-text',
        type: 'text',
        name: { en: '[qu-info-text] Info: short biography.' },
        category: { external_id: 'test-e2e-base-qg-info' },
        allow_open: false,
        required: true,
        sort_order: 2
      },
      {
        external_id: 'test-e2e-base-qu-info-text-longText',
        type: 'text',
        name: { en: '[qu-info-text-longText] Info: long biography.' },
        category: { external_id: 'test-e2e-base-qg-info' },
        custom_data: { longText: true },
        allow_open: false,
        required: false,
        sort_order: 3
      },
      {
        external_id: 'test-e2e-base-qu-info-text-link',
        type: 'text',
        subtype: 'link',
        name: { en: '[qu-info-text-link] Info: personal link.' },
        category: { external_id: 'test-e2e-base-qg-info' },
        settings: { type: 'link' },
        allow_open: false,
        required: false,
        sort_order: 4
      },
      {
        external_id: 'test-e2e-base-qu-info-number',
        type: 'number',
        name: { en: '[qu-info-number] Info: years of experience.' },
        category: { external_id: 'test-e2e-base-qg-info' },
        custom_data: { filterable: true, min: 0, max: 80 },
        allow_open: false,
        required: false,
        sort_order: 5
      },
      {
        external_id: 'test-e2e-base-qu-info-boolean',
        type: 'boolean',
        name: { en: '[qu-info-boolean] Info: would-you-run-again-yes-no?' },
        category: { external_id: 'test-e2e-base-qg-info' },
        custom_data: { filterable: false },
        allow_open: false,
        required: false,
        sort_order: 6
      },
      {
        external_id: 'test-e2e-base-qu-info-date',
        type: 'date',
        name: { en: '[qu-info-date] Info: date of birth.' },
        category: { external_id: 'test-e2e-base-qg-info' },
        allow_open: false,
        required: false,
        sort_order: 7
      },
      // multipleText info question; the frontend MultipleTextInput renders it. Its DEFAULT_INFO_ANSWERS entry seeds two keyword strings the voter-journey asserts render on the entity-detail info tab (the round-trip read-path proof).
      {
        external_id: 'test-e2e-base-qu-info-multipleText',
        type: 'multipleText',
        name: { en: '[qu-info-multipleText] Info: keywords.' },
        category: { external_id: 'test-e2e-base-qg-info' },
        allow_open: false,
        required: false,
        sort_order: 8
      },

      // 3 filtered info questions scoped to municipal-only / north-only / south-only constituencies/elections.
      // Voter-journey's voter (CO-Reg-N + CO-Mun-NE per voter-journey fixture's first-option pick) sees ONLY the north-only filtered question on the candidate-details info tab.
      {
        external_id: 'test-e2e-base-qu-info-filt-mun-only',
        type: 'text',
        name: { en: '[qu-info-filt-mun-only] Info: filtered to municipal election only.' },
        category: { external_id: 'test-e2e-base-qg-info' },
        _elections: { external_id: ['test-e2e-base-el-mun'] },
        allow_open: false,
        required: false,
        sort_order: 9
      },
      {
        external_id: 'test-e2e-base-qu-info-filt-co-reg-n',
        type: 'text',
        name: { en: '[qu-info-filt-co-reg-n] Info: filtered to Region North constituency only.' },
        category: { external_id: 'test-e2e-base-qg-info' },
        _constituencies: { external_id: ['test-e2e-base-co-reg-n'] },
        allow_open: false,
        required: false,
        sort_order: 10
      },
      {
        external_id: 'test-e2e-base-qu-info-filt-co-reg-s',
        type: 'text',
        name: { en: '[qu-info-filt-co-reg-s] Info: filtered to Region South constituency only.' },
        category: { external_id: 'test-e2e-base-qg-info' },
        _constituencies: { external_id: ['test-e2e-base-co-reg-s'] },
        allow_open: false,
        required: false,
        sort_order: 11
      },
      // A complete ranking: it sets no bounds. Sorted after the filtered texts so the info items before it keep their positions.
      {
        external_id: 'test-e2e-base-qu-info-ranking',
        type: 'preferenceOrder',
        name: { en: '[qu-info-ranking] Info: rank these in your order of preference.' },
        choices: INFO_RANKING_EN,
        category: { external_id: 'test-e2e-base-qg-info' },
        allow_open: false,
        required: false,
        sort_order: 12
      },

      // QG-Opin-Base — 9 opinion questions covering the ordinal / categorical / boolean / number-scale / multi-choice (range AND exact-one) / ranking variants
      {
        external_id: 'test-e2e-base-qu-opin-base-1-likert5',
        type: 'singleChoiceOrdinal',
        name: { en: '[qu-opin-base-1-likert5] Base opinion 1 — Likert 5.' },
        info: { en: '[qu-opin-base-1-info] Hero info content for Likert-5 question 1.' },
        choices: LIKERT_5_EN,
        category: { external_id: 'test-e2e-base-qg-opin-base' },
        custom_data: { hero: { emoji: '🗳️' } },
        allow_open: true,
        sort_order: 100
      },
      {
        external_id: 'test-e2e-base-qu-opin-base-2-likert4',
        type: 'singleChoiceOrdinal',
        name: { en: '[qu-opin-base-2-likert4] Base opinion 2 — Likert 4.' },
        choices: LIKERT_4_EN,
        category: { external_id: 'test-e2e-base-qg-opin-base' },
        custom_data: { hero: { url: '/images/e2e-test-image-1.jpg', type: 'image' } },
        allow_open: true,
        sort_order: 101
      },
      {
        external_id: 'test-e2e-base-qu-opin-base-3-likert7',
        type: 'singleChoiceOrdinal',
        name: { en: '[qu-opin-base-3-likert7] Base opinion 3 — Likert 7.' },
        choices: LIKERT_7_EN,
        category: { external_id: 'test-e2e-base-qg-opin-base' },
        // customData.terms lets the voter-journey assert the in-text term-trigger affordance + definition popup. The trigger 'Likert' appears verbatim in this question's title text above, so the in-text term affordance renders.
        custom_data: {
          terms: [
            {
              triggers: ['Likert'],
              title: 'Likert scale',
              content: 'An ordered rating scale measuring agreement, from strong disagreement to strong agreement.'
            }
          ]
        },
        allow_open: true,
        sort_order: 102
      },
      {
        external_id: 'test-e2e-base-qu-opin-base-4-categorical',
        type: 'singleChoiceCategorical',
        name: { en: '[qu-opin-base-4-categorical] Base opinion 4 — Categorical.' },
        choices: OPIN_CATEGORICAL_EN,
        category: { external_id: 'test-e2e-base-qg-opin-base' },
        allow_open: true,
        sort_order: 103
      },
      {
        external_id: 'test-e2e-base-qu-opin-base-5-boolean',
        type: 'boolean',
        name: { en: '[qu-opin-base-5-boolean] Base opinion 5 — Boolean.' },
        category: { external_id: 'test-e2e-base-qg-opin-base' },
        allow_open: true,
        sort_order: 104
      },
      // Number-scale opinion question in the MAIN category. custom_data.min/max makes it matchable via the NumberQuestion bridge; surfaces the NumberScaleInput slider in the voter question flow.
      {
        external_id: 'test-e2e-base-qu-opin-base-6-number',
        type: 'number',
        name: { en: '[qu-opin-base-6-number] Base opinion 6 — Number scale.' },
        category: { external_id: 'test-e2e-base-qg-opin-base' },
        custom_data: { min: 0, max: 10 },
        allow_open: true,
        sort_order: 105
      },
      // multipleChoiceCategorical opinion question in the MAIN category. 4 choices + minSelections 2 / maxSelections 3 (constraint edge-coverage); surfaces the checkbox multi-select input.
      {
        external_id: 'test-e2e-base-qu-opin-base-7-multichoice',
        type: 'multipleChoiceCategorical',
        name: { en: '[qu-opin-base-7-multichoice] Base opinion 7 — Multi-choice.' },
        choices: OPIN_MULTICHOICE_EN,
        category: { external_id: 'test-e2e-base-qg-opin-base' },
        custom_data: { minSelections: 2, maxSelections: 3 },
        allow_open: true,
        sort_order: 106
      },
      // A SECOND multipleChoiceCategorical opinion question in the MAIN category, carrying an EQUAL selection window (min === max === 1). The equality is the whole point: QuestionChoices.svelte renders `questions.multiChoice.selectExact` when `effectiveMin === effectiveMax` and `selectRange` otherwise, so without an equal-window question the running app can NEVER reach the `selectExact` branch and its message key has no runtime coverage. Exact-ONE (not exact-two) is deliberate: it renders the MF2 `countPlural=one` branch — the branch carrying the constructed non-English singulars, i.e. the one most worth guarding.
      //
      // Base-7 above keeps its 2..3 window for range edge-coverage; the two questions cover different branches.
      {
        external_id: 'test-e2e-base-qu-opin-base-8-multichoice-exact',
        type: 'multipleChoiceCategorical',
        name: { en: '[qu-opin-base-8-multichoice-exact] Base opinion 8 — Multi-choice exact one.' },
        choices: OPIN_MULTICHOICE_EN,
        category: { external_id: 'test-e2e-base-qg-opin-base' },
        custom_data: { minSelections: 1, maxSelections: 1 },
        allow_open: true,
        sort_order: 107
      },
      // A ranking (preferenceOrder) opinion question in the MAIN category, ranking 2 to 3 of its 4 choices: a partial ranking is allowed, so the voter's Next and the candidate's Save wait for the second ranked choice. Its answers are matching-neutral (see the POLAR_MAX note).
      {
        external_id: 'test-e2e-base-qu-opin-base-9-ranking',
        type: 'preferenceOrder',
        name: { en: '[qu-opin-base-9-ranking] Base opinion 9 — Ranking.' },
        choices: OPIN_RANKING_EN,
        category: { external_id: 'test-e2e-base-qg-opin-base' },
        custom_data: { min: 2, max: 3 },
        allow_open: true,
        sort_order: 108
      },

      // QG-Opin-Opt-A (used for testing category intros and selection)
      {
        external_id: 'test-e2e-base-qu-opin-opt-a-1',
        type: 'singleChoiceOrdinal',
        name: { en: '[qu-opin-opt-a-1] Opt-A opinion 1 — Likert 5.' },
        choices: LIKERT_5_EN,
        category: { external_id: 'test-e2e-base-qg-opin-opt-a' },
        allow_open: true,
        sort_order: 110
      },

      // QG-Opin-Opt-B (used for filtering out)
      {
        external_id: 'test-e2e-base-qu-opin-opt-b-1',
        type: 'singleChoiceOrdinal',
        name: { en: '[qu-opin-opt-b-1] Opt-B opinion 1 — Likert 5.' },
        choices: LIKERT_5_EN,
        category: { external_id: 'test-e2e-base-qg-opin-opt-b' },
        allow_open: true,
        sort_order: 120
      },

      // QG-Opin-EL-Reg — Regional-only scoped category; question carries election_ids
      {
        external_id: 'test-e2e-base-qu-opin-el-reg-1',
        type: 'singleChoiceOrdinal',
        name: { en: '[qu-opin-el-reg-1] Regional-only opinion 1 — Likert 5.' },
        choices: LIKERT_5_EN,
        category: { external_id: 'test-e2e-base-qg-opin-el-reg' },
        // The category itself carries election_ids via _elections (above); the question inherits scoping via its category.
        allow_open: true,
        sort_order: 130
      },

      // QG-Opin-CO-Mun-SE-SW
      {
        external_id: 'test-e2e-base-qu-opin-co-mun-se-sw-1',
        type: 'singleChoiceOrdinal',
        name: { en: '[qu-opin-co-mun-se-sw-1] Municipal SE/SW opinion 1 — Likert 5.' },
        choices: LIKERT_5_EN,
        category: { external_id: 'test-e2e-base-qg-opin-co-mun-se-sw' },
        _constituencies: { external_id: ['test-e2e-base-co-mun-se', 'test-e2e-base-co-mun-sw'] },
        allow_open: true,
        sort_order: 140
      },

      // QG-Opin-Filt-A — per-question constituency_ids (CO-Mun-NE)
      {
        external_id: 'test-e2e-base-qu-open-filt-mun-ne',
        type: 'singleChoiceOrdinal',
        name: { en: '[qu-open-filt-mun-ne] Filtered Mun-NE opinion — Likert 5.' },
        choices: LIKERT_5_EN,
        category: { external_id: 'test-e2e-base-qg-opin-filt-a' },
        _constituencies: { external_id: ['test-e2e-base-co-mun-ne'] },
        allow_open: true,
        sort_order: 150
      },

      // QG-Opin-Filt-B — per-question constituency_ids (CO-Mun-SE)
      {
        external_id: 'test-e2e-base-qu-open-filt-mun-se',
        type: 'singleChoiceOrdinal',
        name: { en: '[qu-open-filt-mun-se] Filtered Mun-SE opinion — Likert 5.' },
        choices: LIKERT_5_EN,
        category: { external_id: 'test-e2e-base-qg-opin-filt-b' },
        _constituencies: { external_id: ['test-e2e-base-co-mun-se'] },
        allow_open: true,
        sort_order: 160
      }
    ]
  },

  // ------------------------------------------------------------------- candidates

  // Every candidate that states confirmed: false is hidden from voters (the negative controls CA-AA-Hidden and CA-AA-Unregistered, and the rows reserved for the selection, invitation, registration, recovery, scan and admin-flow tests); every other candidate takes the import's confirmed default. Every candidate answers every info question by default; opinion answers vary to support the matching invariants.
  //
  // Perfect-match candidate: CA-AA-Special (also exercises 4-case matrix below).
  // Worst-match candidate: CA-BA-1 (CO-Reg-N) — all base opinions at polar min.
  // Partial-answer candidate: CA-AA-Special — selected answers per arrangement.
  // Independent candidate: test-e2e-base-ca-independent (no organization).
  candidates: {
    count: 0,
    fixed: [
      // ---- CO-Reg-N — 13 candidates (the bulk of them) ----

      // The partial-answer arrangement supports the voter-detail matrix given the voter SKIPS qu-opin-opt-a-1 and qu-opin-el-reg-1 (and filt-mun-ne). CA-AA-Special is the partial-answer candidate; its answer set is asymmetric across the 4 cases (see top-of-file docstring).
      {
        external_id: 'test-e2e-base-ca-aa-special',
        first_name: 'Special',
        last_name: 'Candidate AA',
        sort_order: 0,
        organization: { external_id: 'test-e2e-base-or-aa' },
        // Partial-answer arrangement (top-of-file docstring, "Partial-answer candidate arrangement"):
        //   (a) both answered: base-1, base-3, base-4, base-5
        //   (b) voter answered, entity missing: base-2 (omitted)
        //   (c) voter missing (skipped), entity answered: Opt-A-1, EL-Reg-1
        //   (d) both missing: Filt-Mun-NE (entity also skipped)
        answersByExternalId: withInfoAnswers({
          'test-e2e-base-qu-opin-base-1-likert5': { value: '5' },
          // base-2 INTENTIONALLY missing — case (b)
          'test-e2e-base-qu-opin-base-3-likert7': { value: '7' },
          'test-e2e-base-qu-opin-base-4-categorical': { value: 'c' },
          'test-e2e-base-qu-opin-base-5-boolean': { value: true },
          // base-6/base-7 — case (a) both answered; max values so CA-AA-Special stays a perfect match for the answerMode='max' voter (number 10, multi-choice ['a','b']).
          'test-e2e-base-qu-opin-base-6-number': { value: 10 },
          'test-e2e-base-qu-opin-base-7-multichoice': { value: ['a', 'b'] },
          // base-8 — case (a) both answered. Matching-neutral value, identical across every template (see POLAR_MAX).
          'test-e2e-base-qu-opin-base-8-multichoice-exact': { value: ['a'] },
          // base-9 — case (a) both answered, with the matching-neutral value of every template.
          'test-e2e-base-qu-opin-base-9-ranking': { value: ['a', 'b'] },
          // case (c) — voter skips these, entity has answers
          'test-e2e-base-qu-opin-opt-a-1': { value: '5' },
          'test-e2e-base-qu-opin-el-reg-1': { value: '5' },
          // test-e2e-base-qu-open-filt-mun-ne INTENTIONALLY missing — case (d).
          // Info answers for filtering.
          'test-e2e-base-qu-info-multipleChoiceCategorical': { value: ['c'] },
          'test-e2e-base-qu-info-number': { value: 99 }
        })
      },
      {
        external_id: 'test-e2e-base-ca-aa-hidden',
        first_name: 'Hidden',
        last_name: 'Candidate AA',
        confirmed: false,
        sort_order: 1,
        organization: { external_id: 'test-e2e-base-or-aa' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      // CA-AA-1 — a generic candidate (GENERIC answers)
      {
        external_id: 'test-e2e-base-ca-aa-1',
        first_name: 'Generic',
        last_name: 'AA One',
        sort_order: 2,
        organization: { external_id: 'test-e2e-base-or-aa' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-aa-2',
        first_name: 'Generic',
        last_name: 'AA Two',
        sort_order: 3,
        organization: { external_id: 'test-e2e-base-or-aa' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-aa-3',
        first_name: 'Generic',
        last_name: 'AA Three',
        sort_order: 4,
        organization: { external_id: 'test-e2e-base-or-aa' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-aa-4',
        first_name: 'Generic',
        last_name: 'AA Four',
        sort_order: 5,
        organization: { external_id: 'test-e2e-base-or-aa' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      // OR-AB — 1 candidate in CO-Reg-N
      {
        external_id: 'test-e2e-base-ca-ab-1',
        first_name: 'Generic',
        last_name: 'AB One',
        sort_order: 6,
        organization: { external_id: 'test-e2e-base-or-ab' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      // OR-BA — 2 candidates in CO-Reg-N. CA-BA-1 = worst-match (polar min)
      {
        external_id: 'test-e2e-base-ca-ba-1',
        first_name: 'Polar-Min',
        last_name: 'BA One',
        sort_order: 7,
        organization: { external_id: 'test-e2e-base-or-ba' },
        answersByExternalId: withInfoAnswers(POLAR_MIN)
      },
      {
        external_id: 'test-e2e-base-ca-ba-2',
        first_name: 'Near-Max',
        last_name: 'BA Two',
        sort_order: 8,
        organization: { external_id: 'test-e2e-base-or-ba' },
        answersByExternalId: withInfoAnswers(NEAR_MAX)
      },
      // OR-BB — 2 candidates in CO-Reg-N
      {
        external_id: 'test-e2e-base-ca-bb-1',
        first_name: 'Polar-Max',
        last_name: 'BB One',
        sort_order: 9,
        organization: { external_id: 'test-e2e-base-or-bb' },
        answersByExternalId: withInfoAnswers(POLAR_MAX)
      },
      {
        external_id: 'test-e2e-base-ca-bb-2',
        first_name: 'Generic',
        last_name: 'BB Two',
        sort_order: 10,
        organization: { external_id: 'test-e2e-base-or-bb' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      // OR-C — 2 candidates in CO-Reg-N (unaffiliated party)
      {
        external_id: 'test-e2e-base-ca-c-1',
        first_name: 'Generic',
        last_name: 'C One',
        sort_order: 11,
        organization: { external_id: 'test-e2e-base-or-c' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-c-2',
        first_name: 'Generic',
        last_name: 'C Two',
        sort_order: 12,
        organization: { external_id: 'test-e2e-base-or-c' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      // Unregistered candidate under party AA. Seeded unconfirmed and with no nomination. NO answersByExternalId (unregistered → no answers). NO editor grant (the claim of the contestant journey's invitation writes it).
      // The contestant journey's invitation confirms it and states its one nomination — under party AA in CO-Reg-N of the regional election, election symbol "999", unconfirmed — so voters never see it.
      // candidates table has NO email column; email lives in a sibling const file.
      {
        external_id: 'test-e2e-base-ca-aa-unregistered',
        first_name: 'Unregistered',
        last_name: 'Candidate AA',
        confirmed: false,
        sort_order: 14,
        organization: { external_id: 'test-e2e-base-or-aa' }
        // answersByExternalId DELIBERATELY absent (unregistered → no answers)
      },
      // Independent in CO-Reg-N (also the only candidate in CO-Mun-NW)
      {
        external_id: 'test-e2e-base-ca-independent',
        first_name: 'Free',
        last_name: 'Independent',
        sort_order: 13,
        // No organization — independent
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      // CA-Sel-A and CA-Sel-B are the two candidates reserved for entity-selection tests; OR-Sel above is the organization. Both are seeded unconfirmed, so voters see neither them nor their nominations, and a write to them cannot move a voter assertion. Neither belongs to an organization, so no party's member count includes them, and the dataset gives neither an editor; a test that edits them grants its own. They answer every info question, as CA-AA-1 does, and differ from each other in first name, last name and one opinion answer (QU-Opin-Base-1).
      {
        external_id: 'test-e2e-base-ca-sel-a',
        first_name: 'Switch-A',
        last_name: 'Entity One',
        confirmed: false,
        sort_order: 15,
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-sel-b',
        first_name: 'Switch-B',
        last_name: 'Entity Two',
        confirmed: false,
        sort_order: 16,
        answersByExternalId: withInfoAnswers({
          ...GENERIC,
          'test-e2e-base-qu-opin-base-1-likert5': { value: '5' }
        })
      },
      // CA-Invitation is the candidate invitation tests promise a grant on; OR-Invitation above is the organization. It is seeded unconfirmed and has no nomination, so it can never be public; an invitation confirms it only when its call says so. It belongs to no organization, answers nothing, and the dataset gives it no editor.
      {
        external_id: 'test-e2e-base-ca-invitation',
        first_name: 'Invited',
        last_name: 'Entity Three',
        confirmed: false,
        sort_order: 17
      },
      // CA-Registration is the candidate registration tests promise a grant on; OR-Registration above is the organization. A candidate admits one editor, so the tests that claim an invitation for a candidate each have a candidate of their own and can run side by side. It is seeded unconfirmed and has no nomination, so it can never be public, even after an invitation whose call confirms it. It belongs to no organization, answers nothing, and the dataset gives it no editor.
      {
        external_id: 'test-e2e-base-ca-registration',
        first_name: 'Registering',
        last_name: 'Entity Four',
        confirmed: false,
        sort_order: 18
      },
      // CA-Recovery is the candidate password-recovery tests promise a grant on. Unconfirmed, with no nomination, organization, answer or editor, as CA-Registration is, so it can never be public.
      {
        external_id: 'test-e2e-base-ca-recovery',
        first_name: 'Recovering',
        last_name: 'Entity Five',
        confirmed: false,
        sort_order: 19
      },
      // CA-Scan-Open and CA-Scan-Used are the two candidates the scans of the signed-out entry screens seed registration codes for: one code that is still open and one that has been used, each on a candidate of its own because a candidate admits one editor. Both are unconfirmed, with no nomination, organization, answer or editor, as CA-Registration is, so neither can ever be public. Their sort orders are the next two no candidate holds.
      {
        external_id: 'test-e2e-base-ca-scan-open',
        first_name: 'Scanned',
        last_name: 'Entity Six',
        confirmed: false,
        sort_order: 24
      },
      {
        external_id: 'test-e2e-base-ca-scan-used',
        first_name: 'Scanned',
        last_name: 'Entity Seven',
        confirmed: false,
        sort_order: 25
      },
      // CA-Admin-Flows is the candidate the Admin App's account-flow tests make an admin the editor of, beside the admin's own admin grant, to show such a user uses both apps. Unconfirmed, with no nomination, organization, answer or editor, as CA-Recovery is, so it can never be public. Its sort order is the next no candidate holds.
      {
        external_id: 'test-e2e-base-ca-admin-flows',
        first_name: 'Administering',
        last_name: 'Entity Eight',
        confirmed: false,
        sort_order: 26
      },
      // CA-Admin-Contestants-A, -B and -C are the candidates the Admin App's contestant-management tests list, filter and edit. A has an unconfirmed nomination in each election, the one in EL-Reg under OR-AA's nomination; B has two unconfirmed nominations in EL-Mun; C has an external id and no nomination. Each is unconfirmed, with no organization, answer or editor, and its nominations are unconfirmed, so none of them can ever be public. Their sort orders are the next three no candidate holds.
      {
        external_id: 'test-e2e-base-ca-admin-contestants-a',
        first_name: 'Listed',
        last_name: 'Contestant Alpha',
        confirmed: false,
        sort_order: 27
      },
      {
        external_id: 'test-e2e-base-ca-admin-contestants-b',
        first_name: 'Listed',
        last_name: 'Contestant Bravo',
        confirmed: false,
        sort_order: 28
      },
      {
        external_id: 'test-e2e-base-ca-admin-contestants-c',
        first_name: 'Listed',
        last_name: 'Contestant Charlie',
        confirmed: false,
        sort_order: 29
      },
      // CA-Admin-Contestants-Fix is the candidate whose account the Admin App's contestant-management tests fix, and whose editor then answers questions in the Contestant App, so it has one unconfirmed nomination in EL-Reg. Unconfirmed, with no organization, answer or editor in the dataset, so it can never be public. Its sort order is the next no candidate holds.
      {
        external_id: 'test-e2e-base-ca-admin-contestants-fix',
        first_name: 'Fixable',
        last_name: 'Contestant Delta',
        confirmed: false,
        sort_order: 35
      },
      // CA-Admin-Contestants-Idp is the candidate the Admin App's contestant-management tests give an identity-provider account as its editor. Unconfirmed, with no nomination, organization, answer or editor in the dataset, so it can never be public. Its sort order is the next no candidate holds.
      {
        external_id: 'test-e2e-base-ca-admin-contestants-idp',
        first_name: 'Banked',
        last_name: 'Contestant Echo',
        confirmed: false,
        sort_order: 36
      },
      // CA-Admin-Review-A, -B and -C are the candidates the Admin App's nomination-review tests resolve requested parties for: A and B request 'E2E Review Party' in two constituencies of EL-Reg, C requests 'E2E Review Newparty', which no party is named. CA-Admin-Review-D and -E each have a plain unconfirmed nomination the tests confirm. Each is unconfirmed, with no organization, answer or editor, so none of them can ever be public, even with a confirmed nomination. Their sort orders are the next five no candidate holds.
      {
        external_id: 'test-e2e-base-ca-admin-review-a',
        first_name: 'Reviewed',
        last_name: 'Requester Alpha',
        confirmed: false,
        sort_order: 37
      },
      {
        external_id: 'test-e2e-base-ca-admin-review-b',
        first_name: 'Reviewed',
        last_name: 'Requester Bravo',
        confirmed: false,
        sort_order: 38
      },
      {
        external_id: 'test-e2e-base-ca-admin-review-c',
        first_name: 'Reviewed',
        last_name: 'Requester Charlie',
        confirmed: false,
        sort_order: 39
      },
      {
        external_id: 'test-e2e-base-ca-admin-review-d',
        first_name: 'Reviewed',
        last_name: 'Nominee Delta',
        confirmed: false,
        sort_order: 44
      },
      {
        external_id: 'test-e2e-base-ca-admin-review-e',
        first_name: 'Reviewed',
        last_name: 'Nominee Echo',
        confirmed: false,
        sort_order: 45
      },
      // CA-Admin-Review-Name is the candidate whose name change the nomination-review tests decide. A name change is asked only for a confirmed entity, so it is seeded confirmed; its one nomination is unconfirmed and no test confirms it, so it can never be public. It has no organization, answer or editor. Its sort order is the next no candidate holds.
      {
        external_id: 'test-e2e-base-ca-admin-review-name',
        first_name: 'Reviewed',
        last_name: 'Renamed Foxtrot',
        confirmed: true,
        sort_order: 46
      },

      // ---- CO-Reg-S — 4 candidates ("not always allied" foil) ----

      // OR-AA + OR-AB are present BUT NOT under AL-A here: CO-Reg-S has OR-AA + OR-AB UNGROUPED, plus AL-B with OR-BA + OR-BB.
      {
        external_id: 'test-e2e-base-ca-reg-s-aa-1',
        first_name: 'South',
        last_name: 'AA One',
        sort_order: 20,
        organization: { external_id: 'test-e2e-base-or-aa' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-reg-s-ab-1',
        first_name: 'South',
        last_name: 'AB One',
        sort_order: 21,
        organization: { external_id: 'test-e2e-base-or-ab' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-reg-s-ba-1',
        first_name: 'South',
        last_name: 'BA One',
        sort_order: 22,
        organization: { external_id: 'test-e2e-base-or-ba' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-reg-s-bb-1',
        first_name: 'South',
        last_name: 'BB One',
        sort_order: 23,
        organization: { external_id: 'test-e2e-base-or-bb' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },

      // ---- CO-Mun-NE — 6 candidates (CA-AA-Special re-nominated + 1 AA-gen + 1 per other party) ----

      // CA-AA-Special is re-nominated (same candidate row, additional nomination triangle below).
      {
        external_id: 'test-e2e-base-ca-mun-ne-aa-1',
        first_name: 'NE',
        last_name: 'AA One',
        sort_order: 30,
        organization: { external_id: 'test-e2e-base-or-aa' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-mun-ne-ab-1',
        first_name: 'NE',
        last_name: 'AB One',
        sort_order: 31,
        organization: { external_id: 'test-e2e-base-or-ab' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-mun-ne-ba-1',
        first_name: 'NE',
        last_name: 'BA One',
        sort_order: 32,
        organization: { external_id: 'test-e2e-base-or-ba' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-mun-ne-bb-1',
        first_name: 'NE',
        last_name: 'BB One',
        sort_order: 33,
        organization: { external_id: 'test-e2e-base-or-bb' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-mun-ne-c-1',
        first_name: 'NE',
        last_name: 'C One',
        sort_order: 34,
        organization: { external_id: 'test-e2e-base-or-c' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },

      // ---- CO-Mun-SE — 4 candidates (1 per OR-AA..BB) ----
      {
        external_id: 'test-e2e-base-ca-mun-se-aa-1',
        first_name: 'SE',
        last_name: 'AA One',
        sort_order: 40,
        organization: { external_id: 'test-e2e-base-or-aa' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-mun-se-ab-1',
        first_name: 'SE',
        last_name: 'AB One',
        sort_order: 41,
        organization: { external_id: 'test-e2e-base-or-ab' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-mun-se-ba-1',
        first_name: 'SE',
        last_name: 'BA One',
        sort_order: 42,
        organization: { external_id: 'test-e2e-base-or-ba' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-mun-se-bb-1',
        first_name: 'SE',
        last_name: 'BB One',
        sort_order: 43,
        organization: { external_id: 'test-e2e-base-or-bb' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },

      // ---- CO-Mun-SW — 2 candidates (OR-AA + OR-BA) ----
      {
        external_id: 'test-e2e-base-ca-mun-sw-aa-1',
        first_name: 'SW',
        last_name: 'AA One',
        sort_order: 50,
        organization: { external_id: 'test-e2e-base-or-aa' },
        answersByExternalId: withInfoAnswers(GENERIC)
      },
      {
        external_id: 'test-e2e-base-ca-mun-sw-ba-1',
        first_name: 'SW',
        last_name: 'BA One',
        sort_order: 51,
        organization: { external_id: 'test-e2e-base-or-ba' },
        answersByExternalId: withInfoAnswers(GENERIC)
      }
    ]
  },

  // ------------------------------------------------------------------- nominations

  // Each constituency / election triangle:
  //   1. Alliance-type nomination (declared first; parent for the OR-* nominations under it)
  //   2. Organization-type nominations (parent for the candidate nominations under each)
  //   3. Candidate-type nominations (each links candidate ID + parent_nomination → its OR)
  //
  // CO-Mun-NW carries ONLY CA-Independent.
  // OR-C is NOT alliance-affiliated.
  nominations: {
    count: 0,
    fixed: [
      // ================== EL-Reg / CO-Reg-N ==================

      // Alliances
      {
        external_id: 'test-e2e-base-nom-reg-n-al-a',
        alliance: { external_id: 'test-e2e-base-al-a' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-al-b',
        alliance: { external_id: 'test-e2e-base-al-b' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      // Organizations under AL-A
      {
        external_id: 'test-e2e-base-nom-reg-n-or-aa',
        organization: { external_id: 'test-e2e-base-or-aa' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-al-a' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-or-ab',
        organization: { external_id: 'test-e2e-base-or-ab' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-al-a' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      // Organizations under AL-B
      {
        external_id: 'test-e2e-base-nom-reg-n-or-ba',
        organization: { external_id: 'test-e2e-base-or-ba' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-al-b' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-or-bb',
        organization: { external_id: 'test-e2e-base-or-bb' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-al-b' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      // OR-C — standalone (no alliance)
      {
        external_id: 'test-e2e-base-nom-reg-n-or-c',
        organization: { external_id: 'test-e2e-base-or-c' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      // Candidates (CO-Reg-N)
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-aa-special',
        candidate: { external_id: 'test-e2e-base-ca-aa-special' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-aa' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-aa-hidden',
        election_symbol: '2',
        candidate: { external_id: 'test-e2e-base-ca-aa-hidden' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-aa' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-aa-1',
        election_symbol: '3',
        candidate: { external_id: 'test-e2e-base-ca-aa-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-aa' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-aa-2',
        election_symbol: '4',
        candidate: { external_id: 'test-e2e-base-ca-aa-2' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-aa' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-aa-3',
        election_symbol: '5',
        candidate: { external_id: 'test-e2e-base-ca-aa-3' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-aa' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-aa-4',
        election_symbol: '6',
        candidate: { external_id: 'test-e2e-base-ca-aa-4' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-aa' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-ab-1',
        election_symbol: '7',
        candidate: { external_id: 'test-e2e-base-ca-ab-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-ab' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-ba-1',
        election_symbol: '8',
        candidate: { external_id: 'test-e2e-base-ca-ba-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-ba' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-ba-2',
        election_symbol: '9',
        candidate: { external_id: 'test-e2e-base-ca-ba-2' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-ba' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-bb-1',
        election_symbol: '10',
        candidate: { external_id: 'test-e2e-base-ca-bb-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-bb' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-bb-2',
        election_symbol: '11',
        candidate: { external_id: 'test-e2e-base-ca-bb-2' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-bb' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-c-1',
        election_symbol: '12',
        candidate: { external_id: 'test-e2e-base-ca-c-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-c' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-c-2',
        election_symbol: '13',
        candidate: { external_id: 'test-e2e-base-ca-c-2' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-c' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-independent',
        election_symbol: '14',
        candidate: { external_id: 'test-e2e-base-ca-independent' },
        // No parent_nomination — independent
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      // One nomination for each of the three entity-selection rows, none under a parent. Their entities are unconfirmed, so voters do not see these nominations either.
      {
        external_id: 'test-e2e-base-nom-reg-n-or-sel',
        organization: { external_id: 'test-e2e-base-or-sel' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-sel-a',
        election_symbol: '31',
        candidate: { external_id: 'test-e2e-base-ca-sel-a' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-sel-b',
        election_symbol: '32',
        candidate: { external_id: 'test-e2e-base-ca-sel-b' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1
      },

      // ================== EL-Reg / CO-Reg-S ==================

      // OR-AA + OR-AB UNGROUPED (no AL-A), plus AL-B with OR-BA + OR-BB.
      {
        external_id: 'test-e2e-base-nom-reg-s-al-b',
        alliance: { external_id: 'test-e2e-base-al-b' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-s' },
        election_round: 1
      },
      // OR-AA + OR-AB standalone (no AL-A here)
      {
        external_id: 'test-e2e-base-nom-reg-s-or-aa',
        organization: { external_id: 'test-e2e-base-or-aa' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-s' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-s-or-ab',
        organization: { external_id: 'test-e2e-base-or-ab' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-s' },
        election_round: 1
      },
      // OR-BA + OR-BB under AL-B
      {
        external_id: 'test-e2e-base-nom-reg-s-or-ba',
        organization: { external_id: 'test-e2e-base-or-ba' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-s-al-b' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-s' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-s-or-bb',
        organization: { external_id: 'test-e2e-base-or-bb' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-s-al-b' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-s' },
        election_round: 1
      },
      // CO-Reg-S candidates
      {
        external_id: 'test-e2e-base-nom-reg-s-ca-aa-1',
        election_symbol: '15',
        candidate: { external_id: 'test-e2e-base-ca-reg-s-aa-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-s-or-aa' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-s' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-s-ca-ab-1',
        election_symbol: '16',
        candidate: { external_id: 'test-e2e-base-ca-reg-s-ab-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-s-or-ab' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-s' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-s-ca-ba-1',
        election_symbol: '17',
        candidate: { external_id: 'test-e2e-base-ca-reg-s-ba-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-s-or-ba' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-s' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-reg-s-ca-bb-1',
        election_symbol: '18',
        candidate: { external_id: 'test-e2e-base-ca-reg-s-bb-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-s-or-bb' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-s' },
        election_round: 1
      },

      // ================== EL-Mun / CO-Mun-NE ==================

      // Alliances + orgs at the municipal constituency
      {
        external_id: 'test-e2e-base-nom-mun-ne-al-a',
        alliance: { external_id: 'test-e2e-base-al-a' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-al-b',
        alliance: { external_id: 'test-e2e-base-al-b' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-or-aa',
        organization: { external_id: 'test-e2e-base-or-aa' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-ne-al-a' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-or-ab',
        organization: { external_id: 'test-e2e-base-or-ab' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-ne-al-a' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-or-ba',
        organization: { external_id: 'test-e2e-base-or-ba' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-ne-al-b' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-or-bb',
        organization: { external_id: 'test-e2e-base-or-bb' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-ne-al-b' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-or-c',
        organization: { external_id: 'test-e2e-base-or-c' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },
      // Candidates (CO-Mun-NE). CA-AA-Special is re-nominated here.
      {
        external_id: 'test-e2e-base-nom-mun-ne-ca-aa-special',
        candidate: { external_id: 'test-e2e-base-ca-aa-special' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-ne-or-aa' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-ca-aa-1',
        election_symbol: '19',
        candidate: { external_id: 'test-e2e-base-ca-mun-ne-aa-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-ne-or-aa' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-ca-ab-1',
        election_symbol: '20',
        candidate: { external_id: 'test-e2e-base-ca-mun-ne-ab-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-ne-or-ab' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-ca-ba-1',
        election_symbol: '21',
        candidate: { external_id: 'test-e2e-base-ca-mun-ne-ba-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-ne-or-ba' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-ca-bb-1',
        election_symbol: '22',
        candidate: { external_id: 'test-e2e-base-ca-mun-ne-bb-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-ne-or-bb' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-ca-c-1',
        election_symbol: '23',
        candidate: { external_id: 'test-e2e-base-ca-mun-ne-c-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-ne-or-c' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1
      },

      // ================== EL-Mun / CO-Mun-NW ==================

      // Only CA-Independent
      {
        external_id: 'test-e2e-base-nom-mun-nw-ca-independent',
        election_symbol: '24',
        candidate: { external_id: 'test-e2e-base-ca-independent' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-nw' },
        election_round: 1
      },

      // ================== EL-Mun / CO-Mun-SE ==================

      // OR-AA..BB each with 1 candidate
      {
        external_id: 'test-e2e-base-nom-mun-se-al-a',
        alliance: { external_id: 'test-e2e-base-al-a' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-se' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-se-al-b',
        alliance: { external_id: 'test-e2e-base-al-b' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-se' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-se-or-aa',
        organization: { external_id: 'test-e2e-base-or-aa' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-se-al-a' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-se' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-se-or-ab',
        organization: { external_id: 'test-e2e-base-or-ab' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-se-al-a' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-se' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-se-or-ba',
        organization: { external_id: 'test-e2e-base-or-ba' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-se-al-b' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-se' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-se-or-bb',
        organization: { external_id: 'test-e2e-base-or-bb' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-se-al-b' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-se' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-se-ca-aa-1',
        election_symbol: '25',
        candidate: { external_id: 'test-e2e-base-ca-mun-se-aa-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-se-or-aa' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-se' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-se-ca-ab-1',
        election_symbol: '26',
        candidate: { external_id: 'test-e2e-base-ca-mun-se-ab-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-se-or-ab' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-se' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-se-ca-ba-1',
        election_symbol: '27',
        candidate: { external_id: 'test-e2e-base-ca-mun-se-ba-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-se-or-ba' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-se' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-se-ca-bb-1',
        election_symbol: '28',
        candidate: { external_id: 'test-e2e-base-ca-mun-se-bb-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-se-or-bb' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-se' },
        election_round: 1
      },

      // ================== EL-Mun / CO-Mun-SW ==================

      // OR-AA + OR-BA each with 1 candidate
      {
        external_id: 'test-e2e-base-nom-mun-sw-al-a',
        alliance: { external_id: 'test-e2e-base-al-a' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-sw' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-sw-al-b',
        alliance: { external_id: 'test-e2e-base-al-b' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-sw' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-sw-or-aa',
        organization: { external_id: 'test-e2e-base-or-aa' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-sw-al-a' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-sw' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-sw-or-ba',
        organization: { external_id: 'test-e2e-base-or-ba' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-sw-al-b' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-sw' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-sw-ca-aa-1',
        election_symbol: '29',
        candidate: { external_id: 'test-e2e-base-ca-mun-sw-aa-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-sw-or-aa' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-sw' },
        election_round: 1
      },
      {
        external_id: 'test-e2e-base-nom-mun-sw-ca-ba-1',
        election_symbol: '30',
        candidate: { external_id: 'test-e2e-base-ca-mun-sw-ba-1' },
        parent_nomination: { external_id: 'test-e2e-base-nom-mun-sw-or-ba' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-sw' },
        election_round: 1
      },

      // ================== Admin contestant-management rows ==================

      // The nominations of the rows reserved for the Admin App's contestant-management tests, each stated unconfirmed, so no voter reads them even under a confirmed parent. Their election symbols, 801 to 806, are held by no other nomination.
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-admin-contestants-a',
        election_symbol: '801',
        candidate: { external_id: 'test-e2e-base-ca-admin-contestants-a' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-or-aa' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1,
        confirmed: false
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-ca-admin-contestants-a',
        election_symbol: '802',
        candidate: { external_id: 'test-e2e-base-ca-admin-contestants-a' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1,
        confirmed: false
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-ca-admin-contestants-b',
        election_symbol: '803',
        candidate: { external_id: 'test-e2e-base-ca-admin-contestants-b' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1,
        confirmed: false
      },
      {
        external_id: 'test-e2e-base-nom-mun-nw-ca-admin-contestants-b',
        election_symbol: '804',
        candidate: { external_id: 'test-e2e-base-ca-admin-contestants-b' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-nw' },
        election_round: 1,
        confirmed: false
      },
      {
        external_id: 'test-e2e-base-nom-reg-s-ca-admin-contestants-fix',
        election_symbol: '805',
        candidate: { external_id: 'test-e2e-base-ca-admin-contestants-fix' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-s' },
        election_round: 1,
        confirmed: false
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-or-admin-contestants',
        election_symbol: '806',
        organization: { external_id: 'test-e2e-base-or-admin-contestants' },
        parent_nomination: { external_id: 'test-e2e-base-nom-reg-n-al-a' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1,
        confirmed: false
      },

      // ================== Admin nomination-review rows ==================

      // The nominations of the rows reserved for the Admin App's nomination-review tests, each stated unconfirmed and with no parent: A, B and C ask for a party in `custom_data`, which a confirmation refuses until the request is resolved. A confirmed nomination of D or E is still not public, since D and E stay unconfirmed, and no test confirms Name's. Their election symbols, 811 to 816, are held by no other nomination.
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-admin-review-a',
        election_symbol: '811',
        candidate: { external_id: 'test-e2e-base-ca-admin-review-a' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1,
        custom_data: { requestedParentOrganization: 'E2E Review Party' },
        confirmed: false
      },
      {
        external_id: 'test-e2e-base-nom-reg-s-ca-admin-review-b',
        election_symbol: '812',
        candidate: { external_id: 'test-e2e-base-ca-admin-review-b' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-s' },
        election_round: 1,
        custom_data: { requestedParentOrganization: 'E2E Review Party' },
        confirmed: false
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-admin-review-c',
        election_symbol: '813',
        candidate: { external_id: 'test-e2e-base-ca-admin-review-c' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1,
        custom_data: { requestedParentOrganization: 'E2E Review Newparty' },
        confirmed: false
      },
      {
        external_id: 'test-e2e-base-nom-reg-s-ca-admin-review-d',
        election_symbol: '814',
        candidate: { external_id: 'test-e2e-base-ca-admin-review-d' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-s' },
        election_round: 1,
        confirmed: false
      },
      {
        external_id: 'test-e2e-base-nom-mun-ne-ca-admin-review-e',
        election_symbol: '815',
        candidate: { external_id: 'test-e2e-base-ca-admin-review-e' },
        election: { external_id: 'test-e2e-base-el-mun' },
        constituency: { external_id: 'test-e2e-base-co-mun-ne' },
        election_round: 1,
        confirmed: false
      },
      {
        external_id: 'test-e2e-base-nom-reg-n-ca-admin-review-name',
        election_symbol: '816',
        candidate: { external_id: 'test-e2e-base-ca-admin-review-name' },
        election: { external_id: 'test-e2e-base-el-reg' },
        constituency: { external_id: 'test-e2e-base-co-reg-n' },
        election_round: 1,
        confirmed: false
      }
    ]
  },

  // ------------------------------------------------------------------- app_settings
  app_settings: {
    count: 0,
    fixed: [
      {
        external_id: 'test-e2e-base-app-settings-base',
        settings: BASE_APP_SETTINGS
      }
    ]
  }
};

export default baseTemplate;
