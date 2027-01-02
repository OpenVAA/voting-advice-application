/**
 * One valid wire event per name of the vocabulary, for tests only.
 *
 * The object is checked against `Record<EventName, WireEvent>`, so a name added to the vocabulary without a sample here does not compile. Every sample carries each optional attribute its event admits, so that a test which breaks one attribute starts from a value where that attribute is present.
 */
import { MAX_BATCH_EVENTS } from './constants';
import type { ExceptionEvent } from './analyticsEvent.type';
import type { EventName, WireEvent } from './events.schema';

/**
 * Split events into lists that one batch may each hold, since the vocabulary has more names than a batch holds events.
 *
 * @param events - The events, in order.
 * @returns The lists, in order.
 */
export function inBatches<TEvent>(events: ReadonlyArray<TEvent>): Array<Array<TEvent>> {
  return Array.from({ length: Math.ceil(events.length / MAX_BATCH_EVENTS) }, (_, i) =>
    events.slice(i * MAX_BATCH_EVENTS, (i + 1) * MAX_BATCH_EVENTS)
  );
}

/** A fixed UUIDv7, used as the visit id of every sample that may carry one. */
export const SAMPLE_VISIT_ID = '01234567-89ab-7001-8203-040506070809';

/** A fixed uuid in the form the database issues, used wherever a sample needs an identifier. */
export const SAMPLE_ID = '3b241101-e2bb-4255-8caf-4136c566a962';

/** A second fixed uuid, for samples that name two different objects. */
export const SAMPLE_OTHER_ID = '7d0f1c2a-55b3-4c0e-9a4e-2f8d6b1e0c93';

export const VALID_EVENTS = {
  pageview: {
    name: 'pageview',
    ago: 0,
    attributes: {
      params: { electionTab: SAMPLE_ID, entityTab: 'candidates', entity: 'candidate' },
      duration: 12_300
    }
  },
  adminAiDrafts_reviewed: {
    name: 'adminAiDrafts_reviewed',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { decision: 'approve', kind: 'arguments' }
  },
  adminBranding_saved: {
    name: 'adminBranding_saved',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { group: 'colors', action: 'save' }
  },
  adminContestants_codesCreated: {
    name: 'adminContestants_codesCreated',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { entityType: 'candidate', created: 25 }
  },
  adminContestants_linkMade: {
    name: 'adminContestants_linkMade',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { entityType: 'candidate', mail: 'sign-in', action: 'copy' }
  },
  adminPreviewLink_made: {
    name: 'adminPreviewLink_made',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { days: 7 }
  },
  adminTestContestants_added: {
    name: 'adminTestContestants_added',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { organizations: 3, candidates: 6 }
  },
  adminPreviewLink_withdrawn: {
    name: 'adminPreviewLink_withdrawn',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: {}
  },
  adminTestContestants_removed: {
    name: 'adminTestContestants_removed',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: {}
  },
  adminMailing_started: {
    name: 'adminMailing_started',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { kind: 'message', entityType: 'organization', recipients: 140 }
  },
  adminOfficialList_saved: {
    name: 'adminOfficialList_saved',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { written: 12 }
  },
  adminQuestions_changed: {
    name: 'adminQuestions_changed',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { kind: 'question', action: 'publish', count: 3 }
  },
  adminQuestions_exported: {
    name: 'adminQuestions_exported',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { format: 'xlsx' }
  },
  adminQuestions_imported: {
    name: 'adminQuestions_imported',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { created: 3, updated: 12 }
  },
  adminRow_saved: {
    name: 'adminRow_saved',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { collection: 'elections', action: 'save' }
  },
  adminRows_exported: {
    name: 'adminRows_exported',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { transfer: 'structure', format: 'xlsx' }
  },
  adminRows_imported: {
    name: 'adminRows_imported',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { transfer: 'entities', created: 3, updated: 12 }
  },
  adminConstituencies_moved: {
    name: 'adminConstituencies_moved',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { moved: 4 }
  },
  adminProject_setUp: {
    name: 'adminProject_setUp',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { elections: 2, arrangement: 'nested' }
  },
  adminProject_stepMarked: {
    name: 'adminProject_stepMarked',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { step: 'look', done: true }
  },
  adminProgram_answered: {
    name: 'adminProgram_answered',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { action: 'allow', access: 'read' }
  },
  adminAccount_deleted: { name: 'adminAccount_deleted', ago: 0, visitId: SAMPLE_VISIT_ID, attributes: {} },
  adminSecondFactor_changed: {
    name: 'adminSecondFactor_changed',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { action: 'setUp' }
  },
  adminSettings_saved: {
    name: 'adminSettings_saved',
    ago: 200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { group: 'results' }
  },
  adminTexts_saved: { name: 'adminTexts_saved', ago: 200, visitId: SAMPLE_VISIT_ID, attributes: { action: 'save' } },
  answer: {
    name: 'answer',
    ago: 1_500,
    visitId: SAMPLE_VISIT_ID,
    attributes: { questionId: SAMPLE_ID, value: 'choice_1,choice_3' }
  },
  answer_delete: {
    name: 'answer_delete',
    ago: 1_200,
    visitId: SAMPLE_VISIT_ID,
    attributes: { questionId: SAMPLE_ID }
  },
  answer_resetAll: { name: 'answer_resetAll', ago: 900, visitId: SAMPLE_VISIT_ID, attributes: {} },
  answer_setWeight: {
    name: 'answer_setWeight',
    ago: 850,
    visitId: SAMPLE_VISIT_ID,
    attributes: { questionId: SAMPLE_ID, weight: 2 }
  },
  question_pin: {
    name: 'question_pin',
    ago: 820,
    visitId: SAMPLE_VISIT_ID,
    attributes: { questionId: SAMPLE_ID, pinned: true }
  },
  entity_bookmark: {
    name: 'entity_bookmark',
    ago: 815,
    visitId: SAMPLE_VISIT_ID,
    attributes: { entityType: 'candidate', bookmarked: true }
  },
  bookmarks_export: {
    name: 'bookmarks_export',
    ago: 10,
    visitId: SAMPLE_VISIT_ID,
    attributes: { method: 'copy', numBookmarks: 4 }
  },
  bookmarks_clear: {
    name: 'bookmarks_clear',
    ago: 11,
    visitId: SAMPLE_VISIT_ID,
    attributes: { numBookmarks: 4 }
  },
  returningVoter_chosen: {
    name: 'returningVoter_chosen',
    ago: 812,
    visitId: SAMPLE_VISIT_ID,
    attributes: { choice: 'results' }
  },
  answer_resetWeight: {
    name: 'answer_resetWeight',
    ago: 800,
    visitId: SAMPLE_VISIT_ID,
    attributes: { questionId: SAMPLE_ID }
  },
  answerSaving_shown: {
    name: 'answerSaving_shown',
    ago: 800,
    visitId: SAMPLE_VISIT_ID,
    attributes: { from: 'beforeQuestions' }
  },
  answerSaving_chosen: {
    name: 'answerSaving_chosen',
    ago: 700,
    visitId: SAMPLE_VISIT_ID,
    attributes: { choice: 'device', from: 'beforeQuestions' }
  },
  contestantAccount_deleted: { name: 'contestantAccount_deleted', ago: 0, visitId: SAMPLE_VISIT_ID, attributes: {} },
  contestantAnswer_saved: {
    name: 'contestantAnswer_saved',
    ago: 300,
    visitId: SAMPLE_VISIT_ID,
    attributes: { from: 'list' }
  },
  contestantSecondFactor_setUp: {
    name: 'contestantSecondFactor_setUp',
    ago: 0,
    visitId: SAMPLE_VISIT_ID,
    attributes: {}
  },
  dataConsent_granted: { name: 'dataConsent_granted', ago: 0, visitId: SAMPLE_VISIT_ID, attributes: {} },
  emailSent_resend: { name: 'emailSent_resend', ago: 0, visitId: SAMPLE_VISIT_ID, attributes: {} },
  entityCard_expandSubcards: {
    name: 'entityCard_expandSubcards',
    ago: 300,
    visitId: SAMPLE_VISIT_ID,
    attributes: { length: 4 }
  },
  entityDetails_changeTab: {
    name: 'entityDetails_changeTab',
    ago: 300,
    visitId: SAMPLE_VISIT_ID,
    attributes: { section: 'opinions' }
  },
  feedback_error: { name: 'feedback_error', ago: 50, visitId: SAMPLE_VISIT_ID, attributes: { rating: 2 } },
  feedback_sent: { name: 'feedback_sent', ago: 50, visitId: SAMPLE_VISIT_ID, attributes: { rating: 5 } },
  filters_active: { name: 'filters_active', ago: 700, visitId: SAMPLE_VISIT_ID, attributes: { count: 2 } },
  filters_reset: { name: 'filters_reset', ago: 600, visitId: SAMPLE_VISIT_ID, attributes: {} },
  logout_warned: { name: 'logout_warned', ago: 200, visitId: SAMPLE_VISIT_ID, attributes: { proceeded: true } },
  maintenance_shown: {
    name: 'maintenance_shown',
    ago: 0,
    visitId: SAMPLE_VISIT_ID,
    attributes: { reason: 'maintenance' }
  },
  menu_open: { name: 'menu_open', ago: 2_000, visitId: SAMPLE_VISIT_ID, attributes: {} },
  nameChange_requested: { name: 'nameChange_requested', ago: 100, visitId: SAMPLE_VISIT_ID, attributes: {} },
  notice_dismissed: { name: 'notice_dismissed', ago: 100, visitId: SAMPLE_VISIT_ID, attributes: { kind: 'name' } },
  image_edited: {
    name: 'image_edited',
    ago: 100,
    visitId: SAMPLE_VISIT_ID,
    attributes: { turned: true, cropped: false, backgroundRemoved: false }
  },
  question_next: { name: 'question_next', ago: 400, visitId: SAMPLE_VISIT_ID, attributes: { questionIndex: 3 } },
  question_previous: {
    name: 'question_previous',
    ago: 400,
    visitId: SAMPLE_VISIT_ID,
    attributes: { questionIndex: 2 }
  },
  question_skip: { name: 'question_skip', ago: 400, visitId: SAMPLE_VISIT_ID, attributes: { questionIndex: 4 } },
  question_startFrom: {
    name: 'question_startFrom',
    ago: 100,
    visitId: SAMPLE_VISIT_ID,
    attributes: { questionId: '__first__' }
  },
  questionInfo_collapse: { name: 'questionInfo_collapse', ago: 100, visitId: SAMPLE_VISIT_ID, attributes: {} },
  questionInfo_expand: { name: 'questionInfo_expand', ago: 100, visitId: SAMPLE_VISIT_ID, attributes: {} },
  questionExtendedInfo_collapseSection: {
    name: 'questionExtendedInfo_collapseSection',
    ago: 100,
    visitId: SAMPLE_VISIT_ID,
    attributes: { title: 'Arguments for' }
  },
  questionExtendedInfo_expandSection: {
    name: 'questionExtendedInfo_expandSection',
    ago: 100,
    visitId: SAMPLE_VISIT_ID,
    attributes: { title: 'Background' }
  },
  questionExtendedInfo_open: { name: 'questionExtendedInfo_open', ago: 100, visitId: SAMPLE_VISIT_ID, attributes: {} },
  registration_modeChosen: {
    name: 'registration_modeChosen',
    ago: 100,
    visitId: SAMPLE_VISIT_ID,
    attributes: { mode: 'email' }
  },
  resultsPreview_open: {
    name: 'resultsPreview_open',
    ago: 700,
    visitId: SAMPLE_VISIT_ID,
    attributes: { trigger: 'voter' }
  },
  resultsPreview_close: { name: 'resultsPreview_close', ago: 600, visitId: SAMPLE_VISIT_ID, attributes: {} },
  resultsPreview_shown: {
    name: 'resultsPreview_shown',
    ago: 700,
    visitId: SAMPLE_VISIT_ID,
    attributes: { answerCount: 5 }
  },
  answerEditor_open: {
    name: 'answerEditor_open',
    ago: 500,
    visitId: SAMPLE_VISIT_ID,
    attributes: { electionId: SAMPLE_ID, entityType: 'candidate', numAnswers: 17 }
  },
  resultsPreview_entity: {
    name: 'resultsPreview_entity',
    ago: 500,
    visitId: SAMPLE_VISIT_ID,
    attributes: { entityType: 'candidate', score: 64 }
  },
  results_browse: {
    name: 'results_browse',
    ago: 800,
    visitId: SAMPLE_VISIT_ID,
    attributes: { electionId: SAMPLE_ID, entityType: 'candidate', numAnswers: 0 }
  },
  results_browse_entity: {
    name: 'results_browse_entity',
    ago: 800,
    visitId: SAMPLE_VISIT_ID,
    attributes: { entityType: 'organization' }
  },
  results_changeElection: {
    name: 'results_changeElection',
    ago: 800,
    visitId: SAMPLE_VISIT_ID,
    attributes: { electionId: SAMPLE_OTHER_ID }
  },
  results_changeTab: {
    name: 'results_changeTab',
    ago: 800,
    visitId: SAMPLE_VISIT_ID,
    attributes: { entityType: 'alliance' }
  },
  results_ranked: {
    name: 'results_ranked',
    ago: 800,
    visitId: SAMPLE_VISIT_ID,
    attributes: { electionId: SAMPLE_ID, entityType: 'candidate', numAnswers: 17 }
  },
  results_ranked_entity: {
    name: 'results_ranked_entity',
    ago: 800,
    visitId: SAMPLE_VISIT_ID,
    attributes: { entityType: 'candidate', score: 73 }
  },
  share: {
    name: 'share',
    ago: 800,
    visitId: SAMPLE_VISIT_ID,
    attributes: { method: 'sheet', outcome: 'completed' }
  },
  support_error: { name: 'support_error', ago: 50, visitId: SAMPLE_VISIT_ID, attributes: { reason: 'timeout' } },
  survey_opened: { name: 'survey_opened', ago: 0, visitId: SAMPLE_VISIT_ID, attributes: {} },
  video: {
    name: 'video',
    ago: 0,
    visitId: SAMPLE_VISIT_ID,
    attributes: {
      startMuted: true,
      startWithTranscript: false,
      startWithCaptions: true,
      started: true,
      src: 'https://media.example.org/videos/intro.mp4',
      duration: 94.5,
      endAt: 0.42,
      ended: false,
      endMuted: false,
      endWithTranscript: true,
      endWithCaptions: true,
      error: false,
      jump: '1,1,-1,',
      seeked: true,
      fullscreen: false,
      toggleTranscript: 'true,false,true,'
    }
  }
} satisfies Record<EventName, WireEvent>;

/**
 * A valid `$exception` event, as the server builds it from a voter's navigation error report with two frames. Every optional attribute is present.
 */
export const VALID_EXCEPTION_EVENT: ExceptionEvent = {
  name: '$exception',
  time: 1_792_400_000_000,
  app: 'voter',
  usage: 'public',
  project: '00000000-0000-0000-0000-0000000000c1',
  host: 'vaa.example.org',
  attributes: {
    $exception_list: [
      {
        type: 'TypeError',
        value: 'x is not a function',
        mechanism: { handled: false, synthetic: false },
        stacktrace: {
          type: 'raw',
          frames: [
            { platform: 'web:javascript', function: 'fn', filename: '/_app/x.js', lineno: 2, colno: 3, in_app: true },
            {
              platform: 'web:javascript',
              function: 'new Foo',
              filename: '/_app/y.js',
              lineno: 10,
              colno: 20,
              in_app: true
            }
          ]
        }
      }
    ],
    $exception_level: 'error',
    kind: 'navigation',
    routeId: '/(voters)/elections',
    status: 503,
    build: 'server-1',
    clientBuild: 'client-1'
  }
};
