/**
 * `load` and `load-served` built-in templates.
 *
 * The synthetic election of the load test: an election-scale candidate list that the voter and candidate journeys run against, seeded without portraits so that seeding uploads nothing to Storage.
 *
 * Shape:
 *   - 1 election, 1 constituency group, 1 constituency and 8 organizations, all synthetic
 *   - 1 opinion category with {@link LOAD_OPINION_QUESTION_COUNT} Likert-5 opinion questions, which the candidate journey answers
 *   - 1 info category with a long-text question (`longText`) and a short-text question, which the candidate journey's profile autosave writes
 *   - {@link LOAD_CANDIDATE_COUNT} candidates, answered by the latent-factor emitter, and one candidate nomination each, wired to the election × constituency
 *   - `portraits: false`: the writer uploads no portrait
 *   - a fixed seed and English only
 *
 * `load` writes the minimal application settings the perm datasets state, which open the Contestant App and leave candidates free to edit (`access.contestantApp: true`, `access.underMaintenance: false`, `access.contestantEditing: 'open'`, candidates served). `load-served` is the same data with no settings row, for seeding into the project a deployment serves: seeding it leaves that project's settings as they are.
 *
 * Neither sets a `projectId`: the project comes from the seed CLI's `--project-id`. Neither creates an auth user or account: the candidates' accounts come from `yarn workspace @openvaa/dev-seed load-accounts`. Neither changes whether the project is open for voters.
 *
 * Every row carries the external id prefix `load_`. Teardown follows the order in the package README: the accounts first, then `yarn db:seed:teardown --prefix load_ --project-id <id>`, then the load project itself.
 *
 * For a smaller local run, a template file that spreads {@link loadTemplate} and lowers `candidates.count` and `nominations.count` is passed to `--template` by path.
 */

import { LIKERT_5_EN, MINIMAL_BASE_APP_SETTINGS } from './e2e/perm/shared';
import type { QuestionsFixedRow } from '../template/permittedKeys';
import type { Template } from '../template/types';

const PREFIX = 'load_';
const OPINION_CATEGORY_ID = 'cat_opinion';
const INFO_CATEGORY_ID = 'cat_info';

/** Candidates, and candidate nominations, the `load` template seeds. */
export const LOAD_CANDIDATE_COUNT = 5000;

/** Opinion questions the `load` template seeds, all Likert-5. */
export const LOAD_OPINION_QUESTION_COUNT = 20;

const opinionQuestions: Array<QuestionsFixedRow> = Array.from({ length: LOAD_OPINION_QUESTION_COUNT }, (_, i) => ({
  external_id: `q_opinion_${i + 1}`,
  type: 'singleChoiceOrdinal',
  name: { en: `Statement ${i + 1}: the municipality should do more on issue ${i + 1}.` },
  choices: LIKERT_5_EN,
  category: { external_id: `${PREFIX}${OPINION_CATEGORY_ID}` },
  allow_open: false,
  required: true,
  sort_order: i
}));

const infoQuestions: Array<QuestionsFixedRow> = [
  {
    external_id: 'q_info_biography',
    type: 'text',
    name: { en: 'Biography' },
    category: { external_id: `${PREFIX}${INFO_CATEGORY_ID}` },
    custom_data: { longText: true },
    allow_open: false,
    required: false,
    sort_order: 0
  },
  {
    external_id: 'q_info_motto',
    type: 'text',
    name: { en: 'Motto' },
    category: { external_id: `${PREFIX}${INFO_CATEGORY_ID}` },
    allow_open: false,
    required: false,
    sort_order: 1
  }
];

export const loadTemplate: Template = {
  seed: 5000,
  externalIdPrefix: PREFIX,
  generateTranslationsForAllLocales: false,
  portraits: false,

  elections: { count: 1 },
  constituency_groups: { count: 1 },
  constituencies: { count: 1 },
  organizations: { count: 8 },

  question_categories: {
    count: 0,
    fixed: [
      {
        external_id: INFO_CATEGORY_ID,
        name: { en: 'About me' },
        category_type: 'info',
        sort_order: 0
      },
      {
        external_id: OPINION_CATEGORY_ID,
        name: { en: 'Opinions' },
        category_type: 'opinion',
        sort_order: 1
      }
    ]
  },

  questions: { count: 0, fixed: [...infoQuestions, ...opinionQuestions] },

  candidates: { count: LOAD_CANDIDATE_COUNT },

  nominations: { count: LOAD_CANDIDATE_COUNT },

  app_settings: {
    count: 0,
    fixed: [{ external_id: 'appsettings', settings: MINIMAL_BASE_APP_SETTINGS }]
  }
};

export const loadServedTemplate: Template = {
  ...loadTemplate,
  app_settings: { count: 0 }
};

export default loadTemplate;
