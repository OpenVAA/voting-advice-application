/**
 * perm-optional-features minimal-data template: the E2E dataset of the small optional features of the voter app, which are the distance metric, the few-nominations warnings, the question number, the arguments in the basic info and a ranking question's range labels.
 *
 * Topology: 1 election; 1 constituency group with 2 constituencies, so that the constituency picker shows; 2 organizations; 2 candidates, one of each organization, nominated in both constituencies. `buildMinimal` gives the shape, and the questions, the constituencies and the nominations are replaced here.
 *
 * Questions, in one opinion category:
 *   - `qu-opin-l5-1`, a Likert-5 question with an info text and no arguments.
 *   - `qu-opin-ranking`, a ranking of 2 to 3 of 4 choices without range labels.
 *
 * Answers: `cand-1` gives `4` and ranks b above a; `cand-2` gives `3` and ranks c above d. The spec's voter answers `5` and ranks a above b. The spec's expected scores of `cand-1` depend on these answers and on there being two questions:
 *   - Likert: `5` and `4` are a quarter of the scale apart, 1/4.
 *   - Ranking: one coordinate per pair of choices, each weighing 1/6. The two differ fully on the pair a-b and agree on the other five.
 *   - Manhattan: (1/4 + 1/6) / 2 = 0.208, which is 79 %.
 *   - Euclidean: sqrt((1/4)² + 1/6) / sqrt(2) = 0.339, which is 66 %.
 *   - Directional, which the app does not offer: (1/4 + 1/4) / 2 = 0.25, which is 75 %.
 *
 * Settings: the minimal ones with the category tags on. Every feature the spec tests is left at its default.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-optional-features-'`.
 */

import { buildElectionConstituencyNoms, LIKERT_5_EN } from './shared';
import { buildMinimal } from '../../_helpers/buildMinimal';
import type { Template } from '../../../template/types';

/**
 * The external-id prefix of the dataset.
 */
export const PERM_OPTIONAL_FEATURES_PREFIX = 'e2e-perm-optional-features-';

const P = PERM_OPTIONAL_FEATURES_PREFIX;

const RANKING_CHOICES: Array<{ id: string; label: { en: string } }> = [
  { id: 'a', label: { en: 'Rank option A' } },
  { id: 'b', label: { en: 'Rank option B' } },
  { id: 'c', label: { en: 'Rank option C' } },
  { id: 'd', label: { en: 'Rank option D' } }
];

const base = buildMinimal({
  externalIdPrefix: P,
  candidates: 2,
  opinionQuestions: 0,
  answersByCandidate: {
    'cand-1': { 'qu-opin-l5-1': { value: '4' }, 'qu-opin-ranking': { value: ['b', 'a'] } },
    'cand-2': { 'qu-opin-l5-1': { value: '3' }, 'qu-opin-ranking': { value: ['c', 'd'] } }
  },
  settingsOverlay: { questions: { showCategoryTags: true } }
});

export const permOptionalFeaturesTemplate: Template = {
  ...base,

  constituency_groups: {
    count: 0,
    fixed: [
      {
        external_id: 'cg-1',
        name: { en: '[CG1] Only group' },
        sort_order: 0,
        constituencies: [{ external_id: `${P}co-1a` }, { external_id: `${P}co-1b` }]
      }
    ]
  },

  constituencies: {
    count: 0,
    fixed: [
      { external_id: 'co-1a', name: { en: '[CO1A] Region A' }, sort_order: 0 },
      { external_id: 'co-1b', name: { en: '[CO1B] Region B' }, sort_order: 1 }
    ]
  },

  questions: {
    count: 0,
    fixed: [
      {
        external_id: 'qu-opin-l5-1',
        type: 'singleChoiceOrdinal',
        name: { en: '[QU-OPIN-L5-1] I agree with this statement.' },
        info: { en: '[QU-OPIN-L5-1-INFO] Background to the statement.' },
        choices: LIKERT_5_EN,
        category: { external_id: `${P}qc-opin` },
        allow_open: false,
        required: true,
        sort_order: 100
      },
      {
        external_id: 'qu-opin-ranking',
        type: 'preferenceOrder',
        name: { en: '[QU-OPIN-RANKING] Rank these in your order of preference.' },
        choices: RANKING_CHOICES,
        category: { external_id: `${P}qc-opin` },
        custom_data: { minSelections: 2, maxSelections: 3 },
        allow_open: false,
        required: false,
        sort_order: 101
      }
    ]
  },

  nominations: {
    count: 0,
    fixed: ['co-1a', 'co-1b'].flatMap((constituencyIdSuffix, i) =>
      buildElectionConstituencyNoms({
        prefix: P,
        electionIdSuffix: 'el-1',
        constituencyIdSuffix,
        candidateIdSuffixes: ['cand-1', 'cand-2'],
        electionSymbolStart: (i + 1) * 10
      })
    )
  }
};

export default permOptionalFeaturesTemplate;
