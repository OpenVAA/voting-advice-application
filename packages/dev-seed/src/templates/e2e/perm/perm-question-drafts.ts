/**
 * perm-question-drafts minimal-data template: the dataset on which draft questions and a draft category are shown to be hidden from voters and candidates while their published siblings are shown.
 *
 * Topology: 1 election, 1 constituency group with 1 constituency, 1 candidate with 1 nomination, two opinion categories and one info category, 6 questions.
 *
 * What each row is for:
 *   - `ca-1` is the one candidate, with one nomination, `nom-ca-1`, under no parent. It answers all six questions, so every question has a stored answer whether or not it is shown.
 *   - `qc-pub` is an opinion category that stays published. `qu-pub-1` and `qu-pub-2` in it are the published siblings every absence is checked against; `qu-draft-1` in it is turned into a draft by the dataset's setup.
 *   - `qc-draft` is an opinion category the setup turns into a draft. `qu-in-draft-cat` in it stays published, so only its category hides it.
 *   - `qc-info` is an info category. `qu-info-pub` in it stays published; `qu-info-draft` is turned into a draft by the setup.
 *
 * Every row is seeded published: an answer to a draft question, or to a question in a draft category, is refused by every writer, so the setup writes `draft` after the answers exist.
 *
 * Every name and choice label is written in each of `staticSettings.supportedLocales`, so the Admin App counts each draft ready to publish.
 *
 * Settings: `MINIMAL_BASE_APP_SETTINGS` with the candidate results section alone, since the dataset holds no organization.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-qdrafts-'`. Row external_ids are bare; nested references are prefixed.
 */

import { staticSettings } from '@openvaa/app-shared';
import { MINIMAL_BASE_APP_SETTINGS } from './shared';
import { SEED_ELECTION_DATE } from '../../../ctx';
import type { Template } from '../../../template/types';

const P = 'e2e-perm-qdrafts-';

/** The same text in every supported locale. */
function inEveryLocale(text: string): Record<string, string> {
  return Object.fromEntries(staticSettings.supportedLocales.map(({ code }) => [code, text]));
}

const LIKERT_5: Array<{ id: string; label: Record<string, string>; normalizableValue: number }> = [
  { id: '1', label: inEveryLocale('Fully disagree'), normalizableValue: 1 },
  { id: '2', label: inEveryLocale('Somewhat disagree'), normalizableValue: 2 },
  { id: '3', label: inEveryLocale('Neutral'), normalizableValue: 3 },
  { id: '4', label: inEveryLocale('Somewhat agree'), normalizableValue: 4 },
  { id: '5', label: inEveryLocale('Fully agree'), normalizableValue: 5 }
];

/** The candidate's answers, one to each of the six questions. */
const CANDIDATE_ANSWERS: Record<string, { value: unknown }> = {
  [`${P}qu-pub-1`]: { value: '4' },
  [`${P}qu-pub-2`]: { value: '2' },
  [`${P}qu-draft-1`]: { value: '5' },
  [`${P}qu-in-draft-cat`]: { value: '1' },
  [`${P}qu-info-pub`]: { value: { en: '[qu-info-pub answer] Published info answer.' } },
  [`${P}qu-info-draft`]: { value: { en: '[qu-info-draft answer] Draft info answer.' } }
};

/** An opinion question of the five-step scale. */
function opinion(externalId: string, name: string, category: string, sortOrder: number) {
  return {
    external_id: externalId,
    type: 'singleChoiceOrdinal' as const,
    name: inEveryLocale(name),
    choices: LIKERT_5,
    category: { external_id: `${P}${category}` },
    allow_open: false,
    required: true,
    sort_order: sortOrder
  };
}

/** A short-text info question. */
function info(externalId: string, name: string, sortOrder: number) {
  return {
    external_id: externalId,
    type: 'text' as const,
    name: inEveryLocale(name),
    category: { external_id: `${P}qc-info` },
    allow_open: false,
    required: false,
    sort_order: sortOrder
  };
}

export const permQuestionDraftsTemplate: Template = {
  seed: 42,
  externalIdPrefix: P,
  generateTranslationsForAllLocales: false,

  elections: {
    count: 0,
    fixed: [
      {
        external_id: 'el-1',
        name: inEveryLocale('[EL-1] Drafts Election'),
        short_name: inEveryLocale('EL-1'),
        nomination_shape: 'organization_list_and_independents',
        election_date: SEED_ELECTION_DATE,
        sort_order: 0,
        multiple_rounds: false,
        current_round: 1,
        constituency_groups: [{ external_id: `${P}cg-1` }]
      }
    ]
  },

  constituency_groups: {
    count: 0,
    fixed: [
      {
        external_id: 'cg-1',
        name: inEveryLocale('[CG-1] Drafts Group'),
        sort_order: 0,
        constituencies: [{ external_id: `${P}co-1` }]
      }
    ]
  },

  constituencies: {
    count: 0,
    fixed: [
      {
        external_id: 'co-1',
        name: inEveryLocale('[CO-1] Drafts Constituency'),
        sort_order: 0
      }
    ]
  },

  organizations: { count: 0 },
  alliances: { count: 0 },
  factions: { count: 0 },

  candidates: {
    count: 0,
    fixed: [
      {
        external_id: 'ca-1',
        first_name: '[QD-CA-1] Drafts',
        last_name: 'Candidate',
        sort_order: 0,
        answersByExternalId: CANDIDATE_ANSWERS
      }
    ]
  },

  question_categories: {
    count: 0,
    fixed: [
      {
        external_id: 'qc-info',
        name: inEveryLocale('[QC-INFO] Background'),
        category_type: 'info',
        sort_order: 0
      },
      {
        external_id: 'qc-pub',
        name: inEveryLocale('[QC-PUB] Published category'),
        category_type: 'opinion',
        sort_order: 1
      },
      {
        external_id: 'qc-draft',
        name: inEveryLocale('[QC-DRAFT] Draft category'),
        category_type: 'opinion',
        sort_order: 2
      }
    ]
  },

  questions: {
    count: 0,
    fixed: [
      info('qu-info-pub', '[qu-info-pub] Published info question.', 0),
      info('qu-info-draft', '[qu-info-draft] Draft info question.', 1),
      opinion('qu-pub-1', '[qu-pub-1] Published opinion one.', 'qc-pub', 100),
      opinion('qu-pub-2', '[qu-pub-2] Published opinion two.', 'qc-pub', 101),
      opinion('qu-draft-1', '[qu-draft-1] Draft opinion.', 'qc-pub', 102),
      opinion('qu-in-draft-cat', '[qu-in-draft-cat] Opinion in the draft category.', 'qc-draft', 103)
    ]
  },

  // The one seeded nomination, under no parent. It does not state `entity_type`: the column is generated from the entity reference.
  nominations: {
    count: 0,
    fixed: [
      {
        external_id: 'nom-ca-1',
        election_symbol: '3',
        candidate: { external_id: `${P}ca-1` },
        election: { external_id: `${P}el-1` },
        constituency: { external_id: `${P}co-1` },
        election_round: 1
      }
    ]
  },

  app_settings: {
    count: 0,
    fixed: [
      {
        external_id: 'app-settings',
        settings: {
          ...MINIMAL_BASE_APP_SETTINGS,
          results: {
            ...MINIMAL_BASE_APP_SETTINGS.results,
            sections: ['candidate']
          }
        }
      }
    ]
  }
};

export default permQuestionDraftsTemplate;
