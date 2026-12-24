/**
 * perm-locale-subset minimal-data template: the rows the per-project locale subset spec reads while it changes the E2E project's offered locales.
 *
 * Topology: 1 election, 1 CG with 1 CO, 1 organisation, 1 candidate (no answers), via `buildMinimal`, and three questions written in chosen locales only:
 *   - `qu-opin-sv-info` — a published Likert-5 opinion question named in `en` and `fi` whose description (`info`) is written only in `sv`. The voter question page shows it only while the project offers `sv`; the admin question form has a `sv` input for it only then.
 *   - `qu-opin-fi-en` — a draft Likert-5 opinion question whose name and every choice label are written in `en` and `fi` and in no other locale. It is ready to publish exactly while the project offers no locale beyond those two.
 *   - `qu-info-text` — a multilingual text info question named in `en` and `fi`, so the candidate's profile shows one translatable input whose per-locale fields follow the project's subset.
 *
 * The candidate has no auth user: the spec force-registers one. The settings keep both apps available and the app out of maintenance.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-locale-subset-'`, distinct from every other perm template.
 */

import { buildMinimal } from '../../_helpers/buildMinimal';
import type { QuestionsFixedRow } from '../../../template/permittedKeys';
import type { Template } from '../../../template/types';

const P = 'e2e-perm-locale-subset-';

/** A Likert-5 scale labelled in `en` and `fi` only. */
const LIKERT_5_EN_FI: NonNullable<QuestionsFixedRow['choices']> = [
  { id: '1', label: { en: 'Fully disagree', fi: 'Täysin eri mieltä' }, normalizableValue: 1 },
  { id: '2', label: { en: 'Somewhat disagree', fi: 'Jokseenkin eri mieltä' }, normalizableValue: 2 },
  { id: '3', label: { en: 'Neutral', fi: 'Neutraali' }, normalizableValue: 3 },
  { id: '4', label: { en: 'Somewhat agree', fi: 'Jokseenkin samaa mieltä' }, normalizableValue: 4 },
  { id: '5', label: { en: 'Fully agree', fi: 'Täysin samaa mieltä' }, normalizableValue: 5 }
];

const base = buildMinimal({
  externalIdPrefix: P,
  candidates: 1,
  opinionQuestions: 0,
  infoQuestions: 0,
  organizations: 1,
  candidateAnswersDefault: 'none',
  settingsOverlay: {
    access: { contestantApp: true, underMaintenance: false }
  }
});

export const permLocaleSubsetTemplate: Template = {
  ...base,
  questions: {
    count: 0,
    fixed: [
      {
        external_id: 'qu-info-text',
        type: 'text',
        name: { en: '[LS-INFO] Your background (en)', fi: '[LS-INFO] Taustasi (fi)' },
        category: { external_id: `${P}qc-info` },
        allow_open: false,
        required: false,
        sort_order: 0
      },
      {
        external_id: 'qu-opin-sv-info',
        type: 'singleChoiceOrdinal',
        name: { en: '[LS-SV-INFO] Swedish description question (en)', fi: '[LS-SV-INFO] Ruotsinkielinen kuvaus (fi)' },
        info: { sv: '[LS-SV-ONLY] Beskrivning bara på svenska' },
        choices: LIKERT_5_EN_FI,
        category: { external_id: `${P}qc-opin` },
        allow_open: false,
        required: true,
        sort_order: 100
      },
      {
        external_id: 'qu-opin-fi-en',
        type: 'singleChoiceOrdinal',
        name: { en: '[LS-FI-EN] Finnish and English question (en)', fi: '[LS-FI-EN] Suomi ja englanti (fi)' },
        choices: LIKERT_5_EN_FI,
        category: { external_id: `${P}qc-opin` },
        allow_open: false,
        required: false,
        draft: true,
        sort_order: 101
      }
    ]
  }
};

export default permLocaleSubsetTemplate;
