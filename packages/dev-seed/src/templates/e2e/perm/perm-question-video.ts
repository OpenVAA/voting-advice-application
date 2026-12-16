/**
 * perm-question-video minimal-data template.
 *
 * Topology: 1 election, 1 CG with 1 CO, 2 organisations, 2 candidates. The opinion questions span THREE opinion categories (category intros SHOWN) so the voter visibility matrix can assert per-surface video placement:
 *
 *   - q-cat 1: q1 (video), q2 (no video), q3 (video)
 *   - q-cat 2: q4 (no video)
 *   - q-cat 3: q5 (video)
 *
 * `customData.video` (`StoredVideoContent`, per `packages/app-shared/src/data/schemas/storedVideo.schema.ts`) is attached to q1, q3, q5 ONLY — NEVER on the category intros (the matrix asserts that the question video and the category-intro video are distinct surfaces). The video is INFO ABOUT the question (rendered by the standalone `Video` component, not the hero `<figure>`). The three carriers cover the three video shapes:
 *
 *   - q1: a configured 16:9 `aspectRatio`, and captions per locale: an English VTT file and a Finnish SRT file, with no Swedish file, so Swedish falls back to the default locale's English captions.
 *   - q3: a configured 16:9 `aspectRatio` and `waitingSources`, a one-second 9:16 waiting loop.
 *   - q5: no `aspectRatio`, so the box is fitted to its container (default `center` alignment); its main clip has a 0.8 ratio. q5 is also the `noSpeech` carrier: it has no caption file, is flagged `noSpeech: true` and carries a `description`, its text alternative.
 *
 * The URLs are `/e2e-placeholder/**` paths that no server answers: the spec intercepts them with `serveVideoMedia` (tests/tests/fixtures/shared/video.fixture.ts) and serves tiny generated media for them, keyed on the clip label (`q1`, `q3`, `q3-loop`, `q5`).
 *
 * `questions.categoryIntros.show = true` (overriding the MINIMAL base default of `false`) so the 3-category intro walk is visible to the voter slice.
 *
 * Candidates fully answer the 5 opinion questions so the contestant-app questions overview (which the candidate `hideVideo` slice drives) is populated.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-qvid-'`. Row external_ids bare; nested refs prefixed. Its own namespaced dataset; does NOT touch `e2e/base`.
 */

import {
  buildCandidate,
  buildElectionConstituencyNoms,
  buildOrganizations,
  LIKERT_5_EN,
  MINIMAL_BASE_APP_SETTINGS
} from './shared';
import { SEED_ELECTION_DATE } from '../../../ctx';
import type { StoredVideoContent, VideoAlignment } from '@openvaa/app-shared';
import type { Template } from '../../../template/types';

const P = 'e2e-perm-qvid-';

/** The description of q5's `noSpeech` video, its text alternative. */
const Q5_DESCRIPTION = '[VIDEO-q5] A silent clip of moving shapes, with no speech or sound.';

/** Options of {@link placeholderVideo}. */
interface PlaceholderVideoOptions {
  /** The waiting-loop sources. Omitted by default. */
  waitingSources?: Array<string>;
  /** The configured ratio. Default `16 / 9`; `null` omits the key, so the video is fitted to its container. */
  aspectRatio?: number | null;
  /** Which part of a fitted video stays visible. Omitted by default. */
  alignment?: VideoAlignment;
  /** The caption files: by default the single `/e2e-placeholder/<label>.vtt`; a locale map is stored as given; `false` omits the key, as a `noSpeech` video needs. */
  captions?: false | Record<string, string>;
}

/**
 * A placeholder `StoredVideoContent` whose URLs are `/e2e-placeholder/<label>.*`. Distinct titles per carrier so a spec can disambiguate which question's video rendered.
 */
function placeholderVideo(label: string, options: PlaceholderVideoOptions = {}): StoredVideoContent {
  const { waitingSources, aspectRatio = 16 / 9, alignment, captions = `/e2e-placeholder/${label}.vtt` } = options;
  return {
    title: `[VIDEO-${label}] Placeholder question video ${label}`,
    sources: [`/e2e-placeholder/${label}.webm`, `/e2e-placeholder/${label}.mp4`],
    ...(captions ? { captions } : {}),
    poster: `/e2e-placeholder/${label}-poster.jpg`,
    ...(waitingSources ? { waitingSources } : {}),
    ...(aspectRatio === null ? {} : { aspectRatio }),
    ...(alignment ? { alignment } : {})
  };
}

/** Candidate answers for all 5 opinion questions (neutral Likert-5 = '3'). */
const QVID_CANDIDATE_ANSWERS: Record<string, { value: unknown }> = {
  [`${P}qu-opin-1`]: { value: '3' },
  [`${P}qu-opin-2`]: { value: '3' },
  [`${P}qu-opin-3`]: { value: '3' },
  [`${P}qu-opin-4`]: { value: '3' },
  [`${P}qu-opin-5`]: { value: '3' }
};

export const permQuestionVideoTemplate: Template = {
  seed: 42,
  externalIdPrefix: P,
  generateTranslationsForAllLocales: false,

  elections: {
    count: 0,
    fixed: [
      {
        external_id: 'el-1',
        name: { en: '[EL1] Question-video election' },
        short_name: { en: 'EL1' },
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
        name: { en: '[CG1] Only group' },
        sort_order: 0,
        constituencies: [{ external_id: `${P}co-1a` }]
      }
    ]
  },

  constituencies: {
    count: 0,
    fixed: [
      {
        external_id: 'co-1a',
        name: { en: '[CO1A] Only constituency' },
        sort_order: 0
      }
    ]
  },

  organizations: { count: 0, fixed: buildOrganizations() },

  // 3 opinion categories so the category-intro walk surfaces all 3 intros.
  question_categories: {
    count: 0,
    fixed: [
      {
        external_id: 'qc-1',
        name: { en: '[QC1] Video category one' },
        category_type: 'opinion',
        sort_order: 0
      },
      {
        external_id: 'qc-2',
        name: { en: '[QC2] Video category two' },
        category_type: 'opinion',
        sort_order: 1
      },
      {
        external_id: 'qc-3',
        name: { en: '[QC3] Video category three' },
        category_type: 'opinion',
        sort_order: 2
      }
    ]
  },

  // 5 opinion questions; video on q1 / q3 / q5 ONLY (none on category intros).
  questions: {
    count: 0,
    fixed: [
      {
        external_id: 'qu-opin-1',
        type: 'singleChoiceOrdinal',
        name: { en: '[QU1-VIDEO] Opinion 1 — has video.' },
        choices: LIKERT_5_EN,
        category: { external_id: `${P}qc-1` },
        custom_data: {
          video: placeholderVideo('q1', {
            captions: { en: '/e2e-placeholder/q1-en.vtt', fi: '/e2e-placeholder/q1-fi.srt' }
          })
        },
        allow_open: false,
        required: true,
        sort_order: 0
      },
      {
        external_id: 'qu-opin-2',
        type: 'singleChoiceOrdinal',
        name: { en: '[QU2-NOVIDEO] Opinion 2 — no video.' },
        choices: LIKERT_5_EN,
        category: { external_id: `${P}qc-1` },
        allow_open: false,
        required: true,
        sort_order: 1
      },
      {
        external_id: 'qu-opin-3',
        type: 'singleChoiceOrdinal',
        name: { en: '[QU3-VIDEO] Opinion 3 — has video.' },
        choices: LIKERT_5_EN,
        category: { external_id: `${P}qc-1` },
        custom_data: {
          video: placeholderVideo('q3', {
            waitingSources: ['/e2e-placeholder/q3-loop.webm', '/e2e-placeholder/q3-loop.mp4']
          })
        },
        allow_open: false,
        required: true,
        sort_order: 2
      },
      {
        external_id: 'qu-opin-4',
        type: 'singleChoiceOrdinal',
        name: { en: '[QU4-NOVIDEO] Opinion 4 — no video.' },
        choices: LIKERT_5_EN,
        category: { external_id: `${P}qc-2` },
        allow_open: false,
        required: true,
        sort_order: 3
      },
      {
        external_id: 'qu-opin-5',
        type: 'singleChoiceOrdinal',
        name: { en: '[QU5-VIDEO] Opinion 5 — has video.' },
        choices: LIKERT_5_EN,
        category: { external_id: `${P}qc-3` },
        custom_data: {
          video: {
            ...placeholderVideo('q5', { aspectRatio: null, captions: false }),
            noSpeech: true,
            description: { en: Q5_DESCRIPTION }
          }
        },
        allow_open: false,
        required: true,
        sort_order: 4
      }
    ]
  },

  candidates: {
    count: 0,
    fixed: [
      buildCandidate({
        prefix: P,
        orgN: 1,
        candLetter: 'A',
        idSuffix: 'ca-1-1a',
        sortOrder: 0,
        answersByExternalId: QVID_CANDIDATE_ANSWERS
      }),
      buildCandidate({
        prefix: P,
        orgN: 2,
        candLetter: 'A',
        idSuffix: 'ca-2-1a',
        sortOrder: 1,
        answersByExternalId: QVID_CANDIDATE_ANSWERS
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
      })
    ]
  },

  app_settings: {
    count: 0,
    fixed: [
      {
        external_id: 'app-settings',
        settings: {
          ...MINIMAL_BASE_APP_SETTINGS,
          questions: {
            ...MINIMAL_BASE_APP_SETTINGS.questions,
            // Category intros SHOWN — the voter matrix walks each of the 3 category intros and asserts NONE carries the question video.
            categoryIntros: {
              allowSkip: true,
              show: true
            }
          }
        }
      }
    ]
  }
};

export default permQuestionVideoTemplate;
