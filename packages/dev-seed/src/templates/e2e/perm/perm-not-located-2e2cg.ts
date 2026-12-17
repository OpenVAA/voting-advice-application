/**
 * perm-not-located-2e2cg minimal-data template.
 *
 * Dataset for the voter-not-located-redirect spec (perm-not-located-2e2cg.spec.ts).
 *
 * Topology: 2 elections with 2 disjoint CGs × 2 COs each.
 *   - EL-1 → CG-1 → co-1a, co-1b
 *   - EL-2 → CG-2 → co-2a, co-2b
 *
 * The shape forces both the election selector AND the constituency selector to render — `getImpliedElectionIds` cannot auto-imply with 2 elections having disjoint constituency groups.
 *
 * Settings: MINIMAL_BASE_APP_SETTINGS verbatim.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-notloc-'`. Row external_ids bare; refs prefixed. No other teardown project may share or overlap this prefix.
 */

import {
  buildCandidate,
  buildElectionConstituencyNoms,
  buildOrganizations,
  buildQuestionCategories,
  buildQuestions,
  buildStandardCandidateAnswers,
  MINIMAL_BASE_APP_SETTINGS
} from './shared';
import { SEED_ELECTION_DATE } from '../../../ctx';
import type { Template } from '../../../template/types';

const P = 'e2e-perm-notloc-';

export const permNotLocated2e2cgTemplate: Template = {
  seed: 42,
  externalIdPrefix: P,
  generateTranslationsForAllLocales: false,

  elections: {
    count: 0,
    fixed: [
      {
        external_id: 'el-1',
        name: { en: '[EL1] Region election' },
        short_name: { en: 'EL1' },
        nomination_shape: 'organization_list_and_independents',
        election_date: SEED_ELECTION_DATE,
        sort_order: 0,
        multiple_rounds: false,
        current_round: 1,
        constituency_groups: [{ external_id: `${P}cg-1` }]
      },
      {
        external_id: 'el-2',
        name: { en: '[EL2] Municipal election' },
        short_name: { en: 'EL2' },
        nomination_shape: 'organization_list_and_independents',
        election_date: SEED_ELECTION_DATE,
        sort_order: 1,
        multiple_rounds: false,
        current_round: 1,
        constituency_groups: [{ external_id: `${P}cg-2` }]
      }
    ]
  },

  constituency_groups: {
    count: 0,
    fixed: [
      {
        external_id: 'cg-1',
        name: { en: '[CG1] Region' },
        sort_order: 0,
        constituencies: [{ external_id: `${P}co-1a` }, { external_id: `${P}co-1b` }]
      },
      {
        external_id: 'cg-2',
        name: { en: '[CG2] Municipal' },
        sort_order: 1,
        constituencies: [{ external_id: `${P}co-2a` }, { external_id: `${P}co-2b` }]
      }
    ]
  },

  constituencies: {
    count: 0,
    fixed: [
      { external_id: 'co-1a', name: { en: '[CO1A] Region North' }, sort_order: 0 },
      { external_id: 'co-1b', name: { en: '[CO1B] Region South' }, sort_order: 1 },
      { external_id: 'co-2a', name: { en: '[CO2A] Municipal East' }, sort_order: 2 },
      { external_id: 'co-2b', name: { en: '[CO2B] Municipal West' }, sort_order: 3 }
    ]
  },

  organizations: { count: 0, fixed: buildOrganizations() },
  question_categories: { count: 0, fixed: buildQuestionCategories() },
  questions: { count: 0, fixed: buildQuestions({ prefix: P }) },

  candidates: {
    count: 0,
    fixed: [
      buildCandidate({
        prefix: P,
        orgN: 1,
        candLetter: 'A',
        idSuffix: 'ca-1-1a',
        sortOrder: 0,
        answersByExternalId: buildStandardCandidateAnswers({ prefix: P })
      }),
      buildCandidate({
        prefix: P,
        orgN: 2,
        candLetter: 'A',
        idSuffix: 'ca-2-1a',
        sortOrder: 1,
        answersByExternalId: buildStandardCandidateAnswers({ prefix: P })
      }),
      buildCandidate({
        prefix: P,
        orgN: 1,
        candLetter: 'B',
        idSuffix: 'ca-1-1b',
        sortOrder: 2,
        answersByExternalId: buildStandardCandidateAnswers({ prefix: P })
      }),
      buildCandidate({
        prefix: P,
        orgN: 2,
        candLetter: 'B',
        idSuffix: 'ca-2-1b',
        sortOrder: 3,
        answersByExternalId: buildStandardCandidateAnswers({ prefix: P })
      }),
      buildCandidate({
        prefix: P,
        orgN: 1,
        candLetter: 'C',
        idSuffix: 'ca-1-2a',
        sortOrder: 4,
        answersByExternalId: buildStandardCandidateAnswers({ prefix: P })
      }),
      buildCandidate({
        prefix: P,
        orgN: 2,
        candLetter: 'C',
        idSuffix: 'ca-2-2a',
        sortOrder: 5,
        answersByExternalId: buildStandardCandidateAnswers({ prefix: P })
      }),
      buildCandidate({
        prefix: P,
        orgN: 1,
        candLetter: 'D',
        idSuffix: 'ca-1-2b',
        sortOrder: 6,
        answersByExternalId: buildStandardCandidateAnswers({ prefix: P })
      }),
      buildCandidate({
        prefix: P,
        orgN: 2,
        candLetter: 'D',
        idSuffix: 'ca-2-2b',
        sortOrder: 7,
        answersByExternalId: buildStandardCandidateAnswers({ prefix: P })
      })
    ]
  },

  nominations: {
    count: 0,
    fixed: [
      ...buildElectionConstituencyNoms({
        prefix: P,
        electionIdSuffix: 'el-1',
        constituencyIdSuffix: 'co-1a',
        candidateIdSuffixes: ['ca-1-1a', 'ca-2-1a'],
        electionSymbolStart: 1
      }),
      ...buildElectionConstituencyNoms({
        prefix: P,
        electionIdSuffix: 'el-1',
        constituencyIdSuffix: 'co-1b',
        candidateIdSuffixes: ['ca-1-1b', 'ca-2-1b'],
        electionSymbolStart: 10
      }),
      ...buildElectionConstituencyNoms({
        prefix: P,
        electionIdSuffix: 'el-2',
        constituencyIdSuffix: 'co-2a',
        candidateIdSuffixes: ['ca-1-2a', 'ca-2-2a'],
        electionSymbolStart: 20
      }),
      ...buildElectionConstituencyNoms({
        prefix: P,
        electionIdSuffix: 'el-2',
        constituencyIdSuffix: 'co-2b',
        candidateIdSuffixes: ['ca-1-2b', 'ca-2-2b'],
        electionSymbolStart: 30
      })
    ]
  },

  app_settings: {
    count: 0,
    fixed: [{ external_id: 'app-settings', settings: MINIMAL_BASE_APP_SETTINGS }]
  }
};

export default permNotLocated2e2cgTemplate;
