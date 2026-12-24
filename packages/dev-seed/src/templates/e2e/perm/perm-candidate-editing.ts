/**
 * perm-candidate-editing minimal-data template: the dataset on which a candidate's editor fills in the profile and the opinion questions.
 *
 * Topology: 1 election, 1 constituency group with 1 constituency, 1 candidate with 1 nomination, two info and two opinion categories, 8 questions.
 *
 * What each row is for:
 *   - `ca-1` is the one candidate, with one nomination, `nom-ca-1`, in the one election and constituency under no parent. No organization row is seeded: an independent nomination needs none.
 *   - `qc-info-bg` and `qc-info-ct` are two info categories, so the profile groups its info questions under two headings.
 *   - `qu-info-req` is a required short text and `qu-info-bio` a long text (`longText`), both in the first info category.
 *   - `qu-info-lang` is a multiple-choice info question, which the profile edits as an ordered selection, and `qu-info-site` a short text, both in the second info category.
 *   - `qc-opin-a` and `qc-opin-b` are two opinion categories. `qu-opin-a-1` takes an open answer; `qu-opin-a-2` and `qu-opin-b-1` are five-step scales without one; `qu-opin-b-2` is a multiple choice of one or two values.
 *   - No answer is seeded: the specs write the state they read.
 *
 * Settings: `MINIMAL_BASE_APP_SETTINGS`, so the Contestant App serves candidates only.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-candidate-editing-'`. Row external_ids are bare; nested references are prefixed. The ids are semantic slugs with hyphens, which no generator emits.
 */

import { LIKERT_5_EN, MINIMAL_BASE_APP_SETTINGS } from './shared';
import { SEED_ELECTION_DATE } from '../../../ctx';
import type { Template } from '../../../template/types';

const P = 'e2e-perm-candidate-editing-';

const LANGUAGE_CHOICES_EN: Array<{ id: string; label: { en: string } }> = [
  { id: 'lang-fi', label: { en: 'Finnish' } },
  { id: 'lang-sv', label: { en: 'Swedish' } },
  { id: 'lang-en', label: { en: 'English' } },
  { id: 'lang-se', label: { en: 'Sami' } }
];

const POLICY_CHOICES_EN: Array<{ id: string; label: { en: string } }> = [
  { id: 'pol-a', label: { en: 'Forests' } },
  { id: 'pol-b', label: { en: 'Lakes' } },
  { id: 'pol-c', label: { en: 'Cities' } }
];

export const permCandidateEditingTemplate: Template = {
  seed: 42,
  externalIdPrefix: P,
  generateTranslationsForAllLocales: false,

  elections: {
    count: 0,
    fixed: [
      {
        external_id: 'el-1',
        name: { en: '[EL-1] Editing Election' },
        short_name: { en: 'EL-1' },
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
        name: { en: '[CG-1] Editing Group' },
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
        name: { en: '[CO-1] Editing Constituency' },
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
        first_name: '[CA-1] Editing',
        last_name: 'Candidate',
        sort_order: 0
      }
    ]
  },

  question_categories: {
    count: 0,
    fixed: [
      {
        external_id: 'qc-info-bg',
        name: { en: '[QC-BG] Background' },
        category_type: 'info',
        sort_order: 0
      },
      {
        external_id: 'qc-info-ct',
        name: { en: '[QC-CT] Contact' },
        category_type: 'info',
        sort_order: 1
      },
      {
        external_id: 'qc-opin-a',
        name: { en: '[QC-A] Economy' },
        category_type: 'opinion',
        sort_order: 2
      },
      {
        external_id: 'qc-opin-b',
        name: { en: '[QC-B] Environment' },
        category_type: 'opinion',
        sort_order: 3
      }
    ]
  },

  questions: {
    count: 0,
    fixed: [
      {
        external_id: 'qu-info-req',
        type: 'text',
        name: { en: '[qu-info-req] Required: short introduction.' },
        category: { external_id: `${P}qc-info-bg` },
        allow_open: false,
        required: true,
        sort_order: 0
      },
      {
        external_id: 'qu-info-bio',
        type: 'text',
        name: { en: '[qu-info-bio] Long biography.' },
        category: { external_id: `${P}qc-info-bg` },
        custom_data: { longText: true },
        allow_open: false,
        required: false,
        sort_order: 1
      },
      {
        external_id: 'qu-info-lang',
        type: 'multipleChoiceCategorical',
        name: { en: '[qu-info-lang] Languages you speak, in order.' },
        choices: LANGUAGE_CHOICES_EN,
        category: { external_id: `${P}qc-info-ct` },
        allow_open: false,
        required: false,
        sort_order: 2
      },
      {
        external_id: 'qu-info-site',
        type: 'text',
        name: { en: '[qu-info-site] Where to find you.' },
        category: { external_id: `${P}qc-info-ct` },
        allow_open: false,
        required: false,
        sort_order: 3
      },
      {
        external_id: 'qu-opin-a-1',
        type: 'singleChoiceOrdinal',
        name: { en: '[qu-opin-a-1] Economy opinion 1.' },
        choices: LIKERT_5_EN,
        category: { external_id: `${P}qc-opin-a` },
        allow_open: true,
        required: true,
        sort_order: 100
      },
      {
        external_id: 'qu-opin-a-2',
        type: 'singleChoiceOrdinal',
        name: { en: '[qu-opin-a-2] Economy opinion 2.' },
        choices: LIKERT_5_EN,
        category: { external_id: `${P}qc-opin-a` },
        allow_open: false,
        required: true,
        sort_order: 101
      },
      {
        external_id: 'qu-opin-b-1',
        type: 'singleChoiceOrdinal',
        name: { en: '[qu-opin-b-1] Environment opinion 1.' },
        choices: LIKERT_5_EN,
        category: { external_id: `${P}qc-opin-b` },
        allow_open: false,
        required: true,
        sort_order: 102
      },
      {
        external_id: 'qu-opin-b-2',
        type: 'multipleChoiceCategorical',
        name: { en: '[qu-opin-b-2] Environment opinion 2: pick one or two.' },
        choices: POLICY_CHOICES_EN,
        category: { external_id: `${P}qc-opin-b` },
        custom_data: { minSelections: 1, maxSelections: 2 },
        allow_open: false,
        required: true,
        sort_order: 103
      }
    ]
  },

  // The one seeded nomination, under no parent. It does not state `entity_type`: the column is generated from the entity reference.
  nominations: {
    count: 0,
    fixed: [
      {
        external_id: 'nom-ca-1',
        election_symbol: '7',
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
        settings: MINIMAL_BASE_APP_SETTINGS
      }
    ]
  }
};

export default permCandidateEditingTemplate;
