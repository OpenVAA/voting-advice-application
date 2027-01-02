/**
 * The closed event vocabulary: one valid sample per name, an unknown key rejected inside and beside `attributes` for every name, at least one rejected twin per name, the payloads that must not carry free text, the bounds on every string attribute, the stripped media URL and the sensitive set.
 */
import { REGISTRATION_MODES } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { SETTINGS_GROUPS } from '#lib/admin/settings/settingsFields.ts';
import { MAX_EVENT_AGE_MS } from './constants';
import { SAMPLE_ID, SAMPLE_VISIT_ID, VALID_EVENTS } from './events.fixtures';
import { EVENT_NAMES, EventSchema, isSensitiveEvent, SENSITIVE_EVENTS } from './events.schema';
import type { EventName } from './events.schema';

/**
 * The places a parse rejects, as dotted paths; an unknown key is reported at the path of the key itself.
 *
 * @param input - Any value.
 * @returns An empty list when the value parses, and one path per issue otherwise.
 */
function rejectedAt(input: unknown): Array<string> {
  const result = EventSchema.safeParse(input);
  if (result.success) return [];
  return result.error.issues.flatMap((issue) => {
    const base = issue.path.map(String);
    return issue.code === 'unrecognized_keys' ? issue.keys.map((key) => [...base, key].join('.')) : [base.join('.')];
  });
}

/**
 * A copy of the valid sample of `name` with members of its `attributes` replaced or added.
 *
 * @param name - The event name.
 * @param patch - The attribute members to set.
 * @returns A new wire-shaped object; the sample itself is not changed.
 */
function withAttributes(name: EventName, patch: Record<string, unknown>): Record<string, unknown> {
  const sample = structuredClone(VALID_EVENTS[name]) as Record<string, unknown>;
  return { ...sample, attributes: { ...(sample.attributes as Record<string, unknown>), ...patch } };
}

/**
 * A copy of the valid sample of `name` with one attribute removed.
 *
 * @param name - The event name.
 * @param key - The attribute to remove.
 * @returns A new wire-shaped object; the sample itself is not changed.
 */
function withoutAttribute(name: EventName, key: string): Record<string, unknown> {
  const sample = structuredClone(VALID_EVENTS[name]) as Record<string, unknown>;
  const attributes = { ...(sample.attributes as Record<string, unknown>) };
  delete attributes[key];
  return { ...sample, attributes };
}

/**
 * A copy of the valid sample of `name` with members beside `attributes` replaced or added.
 *
 * @param name - The event name.
 * @param patch - The members to set.
 * @returns A new wire-shaped object; the sample itself is not changed.
 */
function withMembers(name: EventName, patch: Record<string, unknown>): Record<string, unknown> {
  return { ...(structuredClone(VALID_EVENTS[name]) as Record<string, unknown>), ...patch };
}

/** A string one character longer than `max`, made of a character every bounded string attribute otherwise admits. */
function overLong(max: number): string {
  return '1'.repeat(max + 1);
}

/**
 * At least one rejected twin per name: a value of the right shape that breaks one bound of that event, with the path the rejection must name. The type makes a name without a twin a compile error.
 */
const REJECTED_TWINS: Record<EventName, Array<{ why: string; input: unknown; path: string }>> = {
  pageview: [
    { why: 'a visit id', input: withMembers('pageview', { visitId: SAMPLE_VISIT_ID }), path: 'visitId' },
    { why: 'a negative duration', input: withAttributes('pageview', { duration: -1 }), path: 'attributes.duration' },
    {
      why: 'a fractional duration',
      input: withAttributes('pageview', { duration: 1.5 }),
      path: 'attributes.duration'
    },
    {
      why: 'nine parameters',
      input: withAttributes('pageview', {
        params: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`p${i}`, 'x']))
      }),
      path: 'attributes.params'
    },
    {
      why: 'a parameter value of 65 characters',
      input: withAttributes('pageview', { params: { questionId: 'a'.repeat(65) } }),
      path: 'attributes.params.questionId'
    },
    {
      why: 'a parameter value with a space',
      input: withAttributes('pageview', { params: { questionId: 'two words' } }),
      path: 'attributes.params.questionId'
    },
    {
      why: 'a parameter name of 65 characters',
      input: withAttributes('pageview', { params: { ['a'.repeat(65)]: 'x' } }),
      path: 'attributes.params.' + 'a'.repeat(65)
    },
    {
      why: 'a path in place of the parameters',
      input: withAttributes('pageview', { params: '/results/candidates' }),
      path: 'attributes.params'
    }
  ],
  adminAiDrafts_reviewed: [
    {
      why: 'a decision outside approve and discard',
      input: withAttributes('adminAiDrafts_reviewed', { decision: 'publish' }),
      path: 'attributes.decision'
    },
    {
      why: 'a kind no model writes',
      input: withAttributes('adminAiDrafts_reviewed', { kind: 'info' }),
      path: 'attributes.kind'
    },
    {
      why: 'the id of a question',
      input: withAttributes('adminAiDrafts_reviewed', { questionId: 'q' }),
      path: 'attributes.questionId'
    }
  ],
  adminBranding_saved: [
    { why: 'no group', input: withoutAttribute('adminBranding_saved', 'group'), path: 'attributes.group' },
    {
      why: 'an action outside save, move, remove and reset',
      input: withAttributes('adminBranding_saved', { action: 'publish' }),
      path: 'attributes.action'
    },
    {
      why: 'a font name',
      input: withAttributes('adminBranding_saved', { font: 'Inter' }),
      path: 'attributes.font'
    }
  ],
  adminContestants_codesCreated: [
    {
      why: 'an entity type no contestant has',
      input: withAttributes('adminContestants_codesCreated', { entityType: 'faction' }),
      path: 'attributes.entityType'
    },
    {
      why: 'a negative count',
      input: withAttributes('adminContestants_codesCreated', { created: -1 }),
      path: 'attributes.created'
    },
    {
      why: 'a code',
      input: withAttributes('adminContestants_codesCreated', { code: 'ABCD-1234' }),
      path: 'attributes.code'
    }
  ],
  adminContestants_linkMade: [
    { why: 'no kind of link', input: withoutAttribute('adminContestants_linkMade', 'mail'), path: 'attributes.mail' },
    {
      why: 'an action outside send and copy',
      input: withAttributes('adminContestants_linkMade', { action: 'open' }),
      path: 'attributes.action'
    },
    {
      why: 'a contestant id',
      input: withAttributes('adminContestants_linkMade', { entityId: SAMPLE_ID }),
      path: 'attributes.entityId'
    },
    {
      why: 'a link',
      input: withAttributes('adminContestants_linkMade', { link: 'https://example.org/auth/confirm' }),
      path: 'attributes.link'
    }
  ],
  adminPreviewLink_made: [
    { why: 'no number of days', input: withoutAttribute('adminPreviewLink_made', 'days'), path: 'attributes.days' },
    {
      why: 'a number of days outside 1, 7 and 30',
      input: withAttributes('adminPreviewLink_made', { days: 3 }),
      path: 'attributes.days'
    },
    {
      why: "the link's name",
      input: withAttributes('adminPreviewLink_made', { name: 'For the board' }),
      path: 'attributes.name'
    },
    {
      why: "the link's address",
      input: withAttributes('adminPreviewLink_made', { href: 'https://example.org/preview/secret' }),
      path: 'attributes.href'
    }
  ],
  adminTestContestants_added: [
    {
      why: 'no count of candidates',
      input: withoutAttribute('adminTestContestants_added', 'candidates'),
      path: 'attributes.candidates'
    },
    {
      why: 'a negative count',
      input: withAttributes('adminTestContestants_added', { organizations: -1 }),
      path: 'attributes.organizations'
    },
    {
      why: 'a count that is no whole number',
      input: withAttributes('adminTestContestants_added', { candidates: 1.5 }),
      path: 'attributes.candidates'
    },
    {
      why: 'a contestant id',
      input: withAttributes('adminTestContestants_added', { entityId: SAMPLE_ID }),
      path: 'attributes.entityId'
    }
  ],
  adminPreviewLink_withdrawn: [
    {
      why: "the link's id",
      input: withAttributes('adminPreviewLink_withdrawn', { id: SAMPLE_ID }),
      path: 'attributes.id'
    }
  ],
  adminTestContestants_removed: [
    {
      why: 'a count',
      input: withAttributes('adminTestContestants_removed', { removed: 2 }),
      path: 'attributes.removed'
    }
  ],
  adminMailing_started: [
    {
      why: 'a kind outside message and announcement',
      input: withAttributes('adminMailing_started', { kind: 'test' }),
      path: 'attributes.kind'
    },
    {
      why: 'a fractional count',
      input: withAttributes('adminMailing_started', { recipients: 1.5 }),
      path: 'attributes.recipients'
    },
    {
      why: 'a subject',
      input: withAttributes('adminMailing_started', { subject: 'Welcome' }),
      path: 'attributes.subject'
    },
    { why: 'a mailing id', input: withAttributes('adminMailing_started', { id: SAMPLE_ID }), path: 'attributes.id' }
  ],
  adminOfficialList_saved: [
    { why: 'no count', input: withoutAttribute('adminOfficialList_saved', 'written'), path: 'attributes.written' },
    {
      why: 'a negative count',
      input: withAttributes('adminOfficialList_saved', { written: -1 }),
      path: 'attributes.written'
    },
    {
      why: 'a count above 10,000',
      input: withAttributes('adminOfficialList_saved', { written: 10_001 }),
      path: 'attributes.written'
    },
    {
      why: 'a candidate name',
      input: withAttributes('adminOfficialList_saved', { name: 'Anna Aalto' }),
      path: 'attributes.name'
    }
  ],
  adminQuestions_changed: [
    {
      why: 'a kind outside question and category',
      input: withAttributes('adminQuestions_changed', { kind: 'answer' }),
      path: 'attributes.kind'
    },
    {
      why: 'an action the question pages do not offer',
      input: withAttributes('adminQuestions_changed', { action: 'export' }),
      path: 'attributes.action'
    },
    { why: 'no count', input: withoutAttribute('adminQuestions_changed', 'count'), path: 'attributes.count' },
    {
      why: 'a question id',
      input: withAttributes('adminQuestions_changed', { questionId: SAMPLE_ID }),
      path: 'attributes.questionId'
    }
  ],
  adminQuestions_exported: [
    { why: 'no format', input: withoutAttribute('adminQuestions_exported', 'format'), path: 'attributes.format' },
    {
      why: 'a format outside xlsx, csv and json',
      input: withAttributes('adminQuestions_exported', { format: 'pdf' }),
      path: 'attributes.format'
    }
  ],
  adminQuestions_imported: [
    {
      why: 'a negative count',
      input: withAttributes('adminQuestions_imported', { created: -1 }),
      path: 'attributes.created'
    },
    {
      why: 'a fractional count',
      input: withAttributes('adminQuestions_imported', { updated: 1.5 }),
      path: 'attributes.updated'
    },
    {
      why: 'a question name',
      input: withAttributes('adminQuestions_imported', { name: 'Taxes' }),
      path: 'attributes.name'
    }
  ],
  adminRow_saved: [
    {
      why: 'a table that is no collection',
      input: withAttributes('adminRow_saved', { collection: 'answers' }),
      path: 'attributes.collection'
    },
    {
      why: 'an action outside create, save and delete',
      input: withAttributes('adminRow_saved', { action: 'publish' }),
      path: 'attributes.action'
    },
    { why: 'a row id', input: withAttributes('adminRow_saved', { id: SAMPLE_ID }), path: 'attributes.id' }
  ],
  adminRows_exported: [
    {
      why: 'a transfer the shared buttons do not serve',
      input: withAttributes('adminRows_exported', { transfer: 'questions' }),
      path: 'attributes.transfer'
    },
    {
      why: 'a format outside xlsx, csv and json',
      input: withAttributes('adminRows_exported', { format: 'pdf' }),
      path: 'attributes.format'
    },
    {
      why: 'a file name',
      input: withAttributes('adminRows_exported', { fileName: 'demo-structure.xlsx' }),
      path: 'attributes.fileName'
    }
  ],
  adminRows_imported: [
    { why: 'no transfer', input: withoutAttribute('adminRows_imported', 'transfer'), path: 'attributes.transfer' },
    {
      why: 'a negative count',
      input: withAttributes('adminRows_imported', { created: -1 }),
      path: 'attributes.created'
    },
    {
      why: 'a fractional count',
      input: withAttributes('adminRows_imported', { updated: 1.5 }),
      path: 'attributes.updated'
    }
  ],
  adminConstituencies_moved: [
    {
      why: 'a negative count',
      input: withAttributes('adminConstituencies_moved', { moved: -1 }),
      path: 'attributes.moved'
    },
    {
      why: 'the id of a constituency',
      input: withAttributes('adminConstituencies_moved', { parent: SAMPLE_ID }),
      path: 'attributes.parent'
    }
  ],
  adminProject_setUp: [
    {
      why: 'an arrangement the setup does not offer',
      input: withAttributes('adminProject_setUp', { arrangement: 'other' }),
      path: 'attributes.arrangement'
    },
    { why: 'a name', input: withAttributes('adminProject_setUp', { name: 'Vote' }), path: 'attributes.name' }
  ],
  adminProject_stepMarked: [
    {
      why: 'a step that is not marked by hand',
      input: withAttributes('adminProject_stepMarked', { step: 'open' }),
      path: 'attributes.step'
    },
    {
      why: 'no state',
      input: withoutAttribute('adminProject_stepMarked', 'done'),
      path: 'attributes.done'
    }
  ],
  adminProgram_answered: [
    {
      why: 'an action the page does not offer',
      input: withAttributes('adminProgram_answered', { action: 'list' }),
      path: 'attributes.action'
    },
    {
      why: 'an access the page does not offer',
      input: withAttributes('adminProgram_answered', { access: 'delete' }),
      path: 'attributes.access'
    },
    {
      why: 'the name of a program',
      input: withAttributes('adminProgram_answered', { name: 'Helper' }),
      path: 'attributes.name'
    }
  ],
  adminSettings_saved: [
    {
      why: 'a group no page has',
      input: withAttributes('adminSettings_saved', { group: 'secrets' }),
      path: 'attributes.group'
    },
    { why: 'a stored value', input: withAttributes('adminSettings_saved', { value: true }), path: 'attributes.value' }
  ],
  adminAccount_deleted: [
    {
      why: 'an attribute',
      input: withAttributes('adminAccount_deleted', { email: 'a@example.org' }),
      path: 'attributes.email'
    }
  ],
  adminSecondFactor_changed: [
    {
      why: 'an action outside setUp and remove',
      input: withAttributes('adminSecondFactor_changed', { action: 'verify' }),
      path: 'attributes.action'
    },
    {
      why: 'the id of a factor',
      input: withAttributes('adminSecondFactor_changed', { factorId: 'f' }),
      path: 'attributes.factorId'
    }
  ],
  adminTexts_saved: [
    {
      why: 'an action outside save and remove',
      input: withAttributes('adminTexts_saved', { action: 'import' }),
      path: 'attributes.action'
    },
    { why: 'a text key', input: withAttributes('adminTexts_saved', { key: 'common.save' }), path: 'attributes.key' },
    { why: 'a language', input: withAttributes('adminTexts_saved', { locale: 'fi' }), path: 'attributes.locale' }
  ],
  answer: [
    {
      why: 'a value with a space',
      input: withAttributes('answer', { value: 'I think so' }),
      path: 'attributes.value'
    },
    { why: 'an empty value', input: withAttributes('answer', { value: '' }), path: 'attributes.value' },
    {
      why: 'a value of 257 characters',
      input: withAttributes('answer', { value: overLong(256) }),
      path: 'attributes.value'
    },
    { why: 'a value that is a list', input: withAttributes('answer', { value: ['a', 'b'] }), path: 'attributes.value' },
    { why: 'an infinite value', input: withAttributes('answer', { value: Infinity }), path: 'attributes.value' },
    {
      why: 'a question id of 65 characters',
      input: withAttributes('answer', { questionId: overLong(64) }),
      path: 'attributes.questionId'
    },
    { why: 'no question id', input: withoutAttribute('answer', 'questionId'), path: 'attributes.questionId' }
  ],
  answer_delete: [
    {
      why: 'a question id of 65 characters',
      input: withAttributes('answer_delete', { questionId: overLong(64) }),
      path: 'attributes.questionId'
    },
    {
      why: 'a question id with a slash',
      input: withAttributes('answer_delete', { questionId: 'a/b' }),
      path: 'attributes.questionId'
    }
  ],
  answer_resetAll: [
    { why: 'an attribute', input: withAttributes('answer_resetAll', { count: 1 }), path: 'attributes.count' }
  ],
  answer_setWeight: [
    { why: 'a weight of 0', input: withAttributes('answer_setWeight', { weight: 0 }), path: 'attributes.weight' },
    { why: 'a negative weight', input: withAttributes('answer_setWeight', { weight: -1 }), path: 'attributes.weight' },
    {
      why: 'a weight that is a word',
      input: withAttributes('answer_setWeight', { weight: 'high' }),
      path: 'attributes.weight'
    },
    {
      why: 'an answer value',
      input: withAttributes('answer_setWeight', { value: 'choice_1' }),
      path: 'attributes.value'
    },
    {
      why: 'a question id of 65 characters',
      input: withAttributes('answer_setWeight', { questionId: overLong(64) }),
      path: 'attributes.questionId'
    },
    {
      why: 'a question id with a slash',
      input: withAttributes('answer_setWeight', { questionId: 'a/b' }),
      path: 'attributes.questionId'
    }
  ],
  answer_resetWeight: [
    { why: 'a weight', input: withAttributes('answer_resetWeight', { weight: 2 }), path: 'attributes.weight' },
    {
      why: 'a question id with a slash',
      input: withAttributes('answer_resetWeight', { questionId: 'a/b' }),
      path: 'attributes.questionId'
    }
  ],
  question_pin: [
    { why: 'no state', input: withoutAttribute('question_pin', 'pinned'), path: 'attributes.pinned' },
    {
      why: 'a question id with a slash',
      input: withAttributes('question_pin', { questionId: 'a/b' }),
      path: 'attributes.questionId'
    }
  ],
  answerSaving_shown: [
    { why: 'no origin', input: withoutAttribute('answerSaving_shown', 'from'), path: 'attributes.from' },
    {
      why: 'an origin that does not ask',
      input: withAttributes('answerSaving_shown', { from: 'menu' }),
      path: 'attributes.from'
    }
  ],
  answerSaving_chosen: [
    { why: 'no choice', input: withoutAttribute('answerSaving_chosen', 'choice'), path: 'attributes.choice' },
    {
      why: 'a choice outside device and session',
      input: withAttributes('answerSaving_chosen', { choice: 'cloud' }),
      path: 'attributes.choice'
    },
    { why: 'no origin', input: withoutAttribute('answerSaving_chosen', 'from'), path: 'attributes.from' },
    {
      why: 'an origin outside the three',
      input: withAttributes('answerSaving_chosen', { from: 'results' }),
      path: 'attributes.from'
    }
  ],
  contestantAccount_deleted: [
    {
      why: 'an attribute',
      input: withAttributes('contestantAccount_deleted', { email: 'a@example.org' }),
      path: 'attributes.email'
    }
  ],
  contestantAnswer_saved: [
    { why: 'no origin', input: withoutAttribute('contestantAnswer_saved', 'from'), path: 'attributes.from' },
    {
      why: 'an origin outside list and question',
      input: withAttributes('contestantAnswer_saved', { from: 'preview' }),
      path: 'attributes.from'
    },
    {
      why: 'an answer value',
      input: withAttributes('contestantAnswer_saved', { value: 3 }),
      path: 'attributes.value'
    }
  ],
  contestantSecondFactor_setUp: [
    {
      why: 'the factor’s id',
      input: withAttributes('contestantSecondFactor_setUp', { factorId: 'f' }),
      path: 'attributes.factorId'
    }
  ],
  dataConsent_granted: [
    {
      why: 'an attribute',
      input: withAttributes('dataConsent_granted', { consent: 'granted' }),
      path: 'attributes.consent'
    }
  ],
  emailSent_resend: [
    {
      why: 'an address',
      input: withAttributes('emailSent_resend', { email: 'first.last@example.org' }),
      path: 'attributes.email'
    }
  ],
  entityCard_expandSubcards: [
    {
      why: 'a length above 1000',
      input: withAttributes('entityCard_expandSubcards', { length: 1001 }),
      path: 'attributes.length'
    },
    {
      why: 'a negative length',
      input: withAttributes('entityCard_expandSubcards', { length: -1 }),
      path: 'attributes.length'
    }
  ],
  entityDetails_changeTab: [
    {
      why: 'a section of 65 characters',
      input: withAttributes('entityDetails_changeTab', { section: overLong(64) }),
      path: 'attributes.section'
    },
    {
      why: 'a section with a space',
      input: withAttributes('entityDetails_changeTab', { section: 'my tab' }),
      path: 'attributes.section'
    }
  ],
  feedback_error: [
    {
      why: "the visitor's typed description",
      input: withAttributes('feedback_error', { description: 'The site is broken' }),
      path: 'attributes.description'
    },
    { why: 'a rating of 6', input: withAttributes('feedback_error', { rating: 6 }), path: 'attributes.rating' }
  ],
  feedback_sent: [
    {
      why: "the visitor's typed description",
      input: withAttributes('feedback_sent', { description: 'Great app' }),
      path: 'attributes.description'
    },
    { why: 'a rating of 0', input: withAttributes('feedback_sent', { rating: 0 }), path: 'attributes.rating' },
    { why: 'a fractional rating', input: withAttributes('feedback_sent', { rating: 2.5 }), path: 'attributes.rating' }
  ],
  filters_active: [
    {
      why: 'the localised filter names',
      input: withAttributes('filters_active', { activeFilters: 'Age,Party' }),
      path: 'attributes.activeFilters'
    },
    { why: 'a count of 0', input: withAttributes('filters_active', { count: 0 }), path: 'attributes.count' },
    { why: 'a count of 101', input: withAttributes('filters_active', { count: 101 }), path: 'attributes.count' }
  ],
  filters_reset: [
    { why: 'an attribute', input: withAttributes('filters_reset', { count: 1 }), path: 'attributes.count' }
  ],
  logout_warned: [
    { why: 'no answer', input: withoutAttribute('logout_warned', 'proceeded'), path: 'attributes.proceeded' },
    {
      why: 'an answer given as a string',
      input: withAttributes('logout_warned', { proceeded: 'true' }),
      path: 'attributes.proceeded'
    },
    {
      why: 'the count of questions left',
      input: withAttributes('logout_warned', { opinionQuestionsLeft: 3 }),
      path: 'attributes.opinionQuestionsLeft'
    }
  ],
  maintenance_shown: [
    { why: 'no reason', input: withoutAttribute('maintenance_shown', 'reason'), path: 'attributes.reason' },
    {
      why: 'a reason outside the three',
      input: withAttributes('maintenance_shown', { reason: 'suspended' }),
      path: 'attributes.reason'
    },
    {
      why: 'a message',
      input: withAttributes('maintenance_shown', { message: 'Back soon' }),
      path: 'attributes.message'
    }
  ],
  menu_open: [{ why: 'an attribute', input: withAttributes('menu_open', { item: 'about' }), path: 'attributes.item' }],
  nameChange_requested: [
    {
      why: 'a requested name',
      input: withAttributes('nameChange_requested', { first_name: 'Ada' }),
      path: 'attributes.first_name'
    }
  ],
  notice_dismissed: [
    { why: 'no kind', input: withoutAttribute('notice_dismissed', 'kind'), path: 'attributes.kind' },
    {
      why: 'a kind outside name and parent',
      input: withAttributes('notice_dismissed', { kind: 'nomination' }),
      path: 'attributes.kind'
    },
    {
      why: "an administrator's reason",
      input: withAttributes('notice_dismissed', { reason: 'Not a legal name' }),
      path: 'attributes.reason'
    }
  ],
  image_edited: [
    { why: 'no turn', input: withoutAttribute('image_edited', 'turned'), path: 'attributes.turned' },
    {
      why: 'a number of turns',
      input: withAttributes('image_edited', { turned: 2 }),
      path: 'attributes.turned'
    },
    {
      why: 'a file name',
      input: withAttributes('image_edited', { fileName: 'portrait.jpg' }),
      path: 'attributes.fileName'
    }
  ],
  question_next: [
    {
      why: 'a question index above 10000',
      input: withAttributes('question_next', { questionIndex: 10_001 }),
      path: 'attributes.questionIndex'
    }
  ],
  question_previous: [
    {
      why: 'a negative question index',
      input: withAttributes('question_previous', { questionIndex: -1 }),
      path: 'attributes.questionIndex'
    }
  ],
  question_skip: [
    {
      why: 'a question index given as a string',
      input: withAttributes('question_skip', { questionIndex: '4' }),
      path: 'attributes.questionIndex'
    }
  ],
  question_startFrom: [
    {
      why: 'a question id of 65 characters',
      input: withAttributes('question_startFrom', { questionId: overLong(64) }),
      path: 'attributes.questionId'
    }
  ],
  questionInfo_collapse: [
    {
      why: 'an attribute',
      input: withAttributes('questionInfo_collapse', { title: 'Background' }),
      path: 'attributes.title'
    }
  ],
  questionInfo_expand: [
    {
      why: 'an attribute',
      input: withAttributes('questionInfo_expand', { title: 'Background' }),
      path: 'attributes.title'
    }
  ],
  questionExtendedInfo_collapseSection: [
    {
      why: 'a section index',
      input: withAttributes('questionExtendedInfo_collapseSection', { sectionIndex: 1 }),
      path: 'attributes.sectionIndex'
    },
    {
      why: 'a title over 256 characters',
      input: withAttributes('questionExtendedInfo_collapseSection', { title: 'x'.repeat(257) }),
      path: 'attributes.title'
    }
  ],
  questionExtendedInfo_expandSection: [
    {
      why: 'no section title',
      input: withoutAttribute('questionExtendedInfo_expandSection', 'title'),
      path: 'attributes.title'
    },
    {
      why: 'an empty section title',
      input: withAttributes('questionExtendedInfo_expandSection', { title: '' }),
      path: 'attributes.title'
    }
  ],
  questionExtendedInfo_open: [
    {
      why: 'an attribute',
      input: withAttributes('questionExtendedInfo_open', { title: 'More' }),
      path: 'attributes.title'
    }
  ],
  registration_modeChosen: [
    { why: 'no mode', input: withoutAttribute('registration_modeChosen', 'mode'), path: 'attributes.mode' },
    {
      why: 'a mode outside the registration modes',
      input: withAttributes('registration_modeChosen', { mode: 'password' }),
      path: 'attributes.mode'
    },
    {
      why: 'a registration code',
      input: withAttributes('registration_modeChosen', { code: 'ABCD-1234' }),
      path: 'attributes.code'
    }
  ],
  resultsPreview_open: [
    { why: 'no trigger', input: withoutAttribute('resultsPreview_open', 'trigger'), path: 'attributes.trigger' },
    {
      why: 'a trigger outside voter and auto',
      input: withAttributes('resultsPreview_open', { trigger: 'click' }),
      path: 'attributes.trigger'
    },
    {
      why: 'an unknown attribute',
      input: withAttributes('resultsPreview_open', { answerCount: 3 }),
      path: 'attributes.answerCount'
    }
  ],
  resultsPreview_close: [
    {
      why: 'an attribute',
      input: withAttributes('resultsPreview_close', { trigger: 'voter' }),
      path: 'attributes.trigger'
    }
  ],
  resultsPreview_shown: [
    {
      why: 'no answer count',
      input: withoutAttribute('resultsPreview_shown', 'answerCount'),
      path: 'attributes.answerCount'
    },
    {
      why: 'a fractional answer count',
      input: withAttributes('resultsPreview_shown', { answerCount: 2.5 }),
      path: 'attributes.answerCount'
    },
    {
      why: 'a negative answer count',
      input: withAttributes('resultsPreview_shown', { answerCount: -1 }),
      path: 'attributes.answerCount'
    },
    {
      why: 'an unknown attribute',
      input: withAttributes('resultsPreview_shown', { score: 50 }),
      path: 'attributes.score'
    }
  ],
  resultsPreview_entity: [
    { why: 'no score', input: withoutAttribute('resultsPreview_entity', 'score'), path: 'attributes.score' },
    {
      why: 'a score above 100',
      input: withAttributes('resultsPreview_entity', { score: 101 }),
      path: 'attributes.score'
    },
    {
      why: 'a negative score',
      input: withAttributes('resultsPreview_entity', { score: -1 }),
      path: 'attributes.score'
    },
    {
      why: 'a fractional score',
      input: withAttributes('resultsPreview_entity', { score: 73.5 }),
      path: 'attributes.score'
    },
    {
      why: 'an entity type outside the four',
      input: withAttributes('resultsPreview_entity', { entityType: 'voter' }),
      path: 'attributes.entityType'
    },
    {
      why: 'the id of the entity the voter opened',
      input: withAttributes('resultsPreview_entity', { entityId: SAMPLE_ID }),
      path: 'attributes.entityId'
    },
    {
      why: 'the name of the entity the voter opened',
      input: withAttributes('resultsPreview_entity', { name: 'Jane Doe' }),
      path: 'attributes.name'
    }
  ],
  results_browse: [
    {
      why: 'an election id of 65 characters',
      input: withAttributes('results_browse', { electionId: overLong(64) }),
      path: 'attributes.electionId'
    },
    {
      why: 'an entity type outside the four',
      input: withAttributes('results_browse', { entityType: 'party' }),
      path: 'attributes.entityType'
    },
    {
      why: 'an answer count above 10000',
      input: withAttributes('results_browse', { numAnswers: 10_001 }),
      path: 'attributes.numAnswers'
    }
  ],
  results_browse_entity: [
    {
      why: 'no entity type',
      input: withoutAttribute('results_browse_entity', 'entityType'),
      path: 'attributes.entityType'
    },
    {
      why: 'the id of the entity the voter opened',
      input: withAttributes('results_browse_entity', { entityId: SAMPLE_ID }),
      path: 'attributes.entityId'
    },
    {
      why: 'the id of the entity the voter opened, as `id`',
      input: withAttributes('results_browse_entity', { id: SAMPLE_ID }),
      path: 'attributes.id'
    },
    {
      why: 'a score',
      input: withAttributes('results_browse_entity', { score: 50 }),
      path: 'attributes.score'
    }
  ],
  results_changeElection: [
    {
      why: 'an election id of 65 characters',
      input: withAttributes('results_changeElection', { electionId: overLong(64) }),
      path: 'attributes.electionId'
    },
    {
      why: 'no election',
      input: withoutAttribute('results_changeElection', 'electionId'),
      path: 'attributes.electionId'
    }
  ],
  results_changeTab: [
    {
      why: 'an entity type outside the entity types',
      input: withAttributes('results_changeTab', { entityType: 'opinions' }),
      path: 'attributes.entityType'
    }
  ],
  entity_bookmark: [
    { why: 'no state', input: withoutAttribute('entity_bookmark', 'bookmarked'), path: 'attributes.bookmarked' },
    {
      why: 'the id of the entity',
      input: withAttributes('entity_bookmark', { entityId: SAMPLE_ID }),
      path: 'attributes.entityId'
    }
  ],
  bookmarks_export: [
    {
      why: 'a means outside the two',
      input: withAttributes('bookmarks_export', { method: 'print' }),
      path: 'attributes.method'
    },
    {
      why: 'an empty list',
      input: withAttributes('bookmarks_export', { numBookmarks: 0 }),
      path: 'attributes.numBookmarks'
    }
  ],
  bookmarks_clear: [
    {
      why: 'an empty list',
      input: withAttributes('bookmarks_clear', { numBookmarks: 0 }),
      path: 'attributes.numBookmarks'
    },
    {
      why: 'the type of the entities',
      input: withAttributes('bookmarks_clear', { entityType: 'candidate' }),
      path: 'attributes.entityType'
    }
  ],
  returningVoter_chosen: [
    {
      why: 'a choice outside the three',
      input: withAttributes('returningVoter_chosen', { choice: 'close' }),
      path: 'attributes.choice'
    }
  ],
  answerEditor_open: [
    { why: 'no election', input: withoutAttribute('answerEditor_open', 'electionId'), path: 'attributes.electionId' },
    {
      why: 'an entity type outside the four',
      input: withAttributes('answerEditor_open', { entityType: 'voter' }),
      path: 'attributes.entityType'
    },
    {
      why: 'a negative answer count',
      input: withAttributes('answerEditor_open', { numAnswers: -1 }),
      path: 'attributes.numAnswers'
    }
  ],
  results_ranked: [
    {
      why: 'an election id of 65 characters',
      input: withAttributes('results_ranked', { electionId: overLong(64) }),
      path: 'attributes.electionId'
    },
    {
      why: 'a negative answer count',
      input: withAttributes('results_ranked', { numAnswers: -1 }),
      path: 'attributes.numAnswers'
    }
  ],
  results_ranked_entity: [
    { why: 'no score', input: withoutAttribute('results_ranked_entity', 'score'), path: 'attributes.score' },
    {
      why: 'an infinite score',
      input: withAttributes('results_ranked_entity', { score: Infinity }),
      path: 'attributes.score'
    },
    {
      why: 'a score above 100',
      input: withAttributes('results_ranked_entity', { score: 101 }),
      path: 'attributes.score'
    },
    {
      why: 'the id of the entity the voter opened',
      input: withAttributes('results_ranked_entity', { entityId: SAMPLE_ID }),
      path: 'attributes.entityId'
    },
    {
      why: 'an entity type outside the four',
      input: withAttributes('results_ranked_entity', { entityType: 'party' }),
      path: 'attributes.entityType'
    }
  ],
  share: [
    {
      why: 'a cancelled copy, which cannot occur',
      input: withAttributes('share', { method: 'clipboard', outcome: 'cancelled' }),
      path: 'attributes.outcome'
    },
    { why: 'an unknown method', input: withAttributes('share', { method: 'email' }), path: 'attributes.method' },
    { why: 'no outcome', input: withoutAttribute('share', 'outcome'), path: 'attributes.outcome' },
    {
      why: 'the shared address',
      input: withAttributes('share', { url: 'https://vaa.example.org/fi' }),
      path: 'attributes.url'
    },
    {
      why: 'the shared address of a copied link',
      input: withAttributes('share', {
        method: 'clipboard',
        outcome: 'completed',
        url: 'https://vaa.example.org/fi'
      }),
      path: 'attributes.url'
    }
  ],
  support_error: [
    { why: 'no reason', input: withoutAttribute('support_error', 'reason'), path: 'attributes.reason' },
    {
      why: 'a reason outside the set',
      input: withAttributes('support_error', { reason: 'noProject' }),
      path: 'attributes.reason'
    },
    {
      why: 'the category of the request',
      input: withAttributes('support_error', { category: 'results' }),
      path: 'attributes.category'
    },
    {
      why: "the visitor's typed message",
      input: withAttributes('support_error', { message: 'I cannot sign in' }),
      path: 'attributes.message'
    },
    {
      why: 'the reply address',
      input: withAttributes('support_error', { replyEmail: 'a@example.org' }),
      path: 'attributes.replyEmail'
    },
    {
      why: "a ticket's reference",
      input: withAttributes('support_error', { reference: 'ABCD2345' }),
      path: 'attributes.reference'
    }
  ],
  survey_opened: [
    {
      why: 'an attribute',
      input: withAttributes('survey_opened', { link: 'https://survey.example.org/?s=1' }),
      path: 'attributes.link'
    }
  ],
  video: [
    {
      why: 'a src of 2049 characters',
      input: withAttributes('video', { src: overLong(2048) }),
      path: 'attributes.src'
    },
    {
      why: 'a jump of 513 characters',
      input: withAttributes('video', { jump: '1,'.repeat(257) }),
      path: 'attributes.jump'
    },
    { why: 'a jump holding a letter', input: withAttributes('video', { jump: '1,a,' }), path: 'attributes.jump' },
    {
      why: 'a transcript toggle of 513 characters',
      input: withAttributes('video', { toggleTranscript: 'true,'.repeat(103) }),
      path: 'attributes.toggleTranscript'
    },
    {
      why: 'a transcript toggle holding another word',
      input: withAttributes('video', { toggleTranscript: 'true,maybe,' }),
      path: 'attributes.toggleTranscript'
    },
    { why: 'an end point above 1', input: withAttributes('video', { endAt: 1.5 }), path: 'attributes.endAt' },
    {
      why: 'an end point given as another word',
      input: withAttributes('video', { endAt: 'start' }),
      path: 'attributes.endAt'
    },
    { why: 'a negative duration', input: withAttributes('video', { duration: -1 }), path: 'attributes.duration' },
    { why: 'a flag given as a string', input: withAttributes('video', { ended: 'true' }), path: 'attributes.ended' }
  ]
};

describe('EventSchema', () => {
  it('declares the names once: EVENT_NAMES and the samples name the same set, and each sample sits under its own name', () => {
    expect(EVENT_NAMES.length).toBeGreaterThan(0);
    expect(new Set(EVENT_NAMES).size).toBe(EVENT_NAMES.length);
    expect([...EVENT_NAMES].sort()).toEqual(Object.keys(VALID_EVENTS).sort());
    for (const name of EVENT_NAMES) expect(VALID_EVENTS[name].name).toBe(name);
  });

  it('holds the two fixed entity-view names and no name built from an entity type', () => {
    expect(EVENT_NAMES).toContain('results_browse_entity');
    expect(EVENT_NAMES).toContain('results_ranked_entity');
    for (const type of ['candidate', 'faction', 'organization', 'alliance']) {
      expect(EVENT_NAMES).not.toContain(`results_browse_${type}`);
      expect(EVENT_NAMES).not.toContain(`results_ranked_${type}`);
    }
  });

  it.each(EVENT_NAMES)('accepts the valid sample of %s', (name) => {
    const result = EventSchema.safeParse(VALID_EVENTS[name]);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
  });

  it('rejects a name outside the vocabulary, and a former template name', () => {
    expect(EventSchema.safeParse({ name: 'page_leave', ago: 0, attributes: {} }).success).toBe(false);
    expect(
      EventSchema.safeParse({ ...VALID_EVENTS.results_browse_entity, name: 'results_browse_candidate' }).success
    ).toBe(false);
    expect(EventSchema.safeParse({ ago: 0, attributes: {} }).success).toBe(false);
  });

  it.each(EVENT_NAMES)('rejects an unknown key inside the attributes of %s', (name) => {
    expect(rejectedAt(withAttributes(name, { extra: 1 }))).toContain('attributes.extra');
  });

  it.each(EVENT_NAMES)('rejects an unknown key beside the attributes of %s', (name) => {
    expect(rejectedAt(withMembers(name, { extra: 1 }))).toContain('extra');
  });

  it.each(EVENT_NAMES)('rejects %s without attributes', (name) => {
    const sample = structuredClone(VALID_EVENTS[name]) as Record<string, unknown>;
    delete sample.attributes;
    expect(rejectedAt(sample)).toContain('attributes');
  });

  describe.each(EVENT_NAMES)('rejected twins of %s', (name) => {
    it('has at least one', () => {
      expect(REJECTED_TWINS[name].length).toBeGreaterThan(0);
    });
    it.each(REJECTED_TWINS[name])('rejects $why at $path', ({ input, path }) => {
      expect(rejectedAt(input)).toContain(path);
    });
  });

  it.each(SETTINGS_GROUPS.map(({ id }) => id))('admits the settings group %s', (group) => {
    expect(rejectedAt(withAttributes('adminSettings_saved', { group }))).toEqual([]);
  });

  describe('the payloads that carried free text', () => {
    it.each(['feedback_sent', 'feedback_error'] as const)('%s keeps the rating and admits no description', (name) => {
      expect(rejectedAt(withAttributes(name, { description: 'Free text' }))).toContain('attributes.description');
      expect(EventSchema.safeParse(withoutAttribute(name, 'rating')).success).toBe(true);
    });

    it('filters_active sends a count, not the filter names', () => {
      expect(rejectedAt(withAttributes('filters_active', { activeFilters: 'Age' }))).toContain(
        'attributes.activeFilters'
      );
      expect(rejectedAt(withoutAttribute('filters_active', 'count'))).toContain('attributes.count');
    });

    it.each(['questionExtendedInfo_expandSection', 'questionExtendedInfo_collapseSection'] as const)(
      '%s sends the localised section title, not an index (operator ruling 2026-10-20)',
      (name) => {
        expect(rejectedAt(withAttributes(name, { title: 'Argumentit puolesta' }))).toEqual([]);
        expect(rejectedAt(withAttributes(name, { title: 'x'.repeat(256) }))).toEqual([]);
        expect(rejectedAt(withAttributes(name, { title: 'x'.repeat(257) }))).toContain('attributes.title');
        expect(rejectedAt(withAttributes(name, { sectionIndex: 0 }))).toContain('attributes.sectionIndex');
        expect(isSensitiveEvent(name)).toBe(false);
      }
    );
  });

  describe('the entity views', () => {
    it.each(['candidate', 'faction', 'organization', 'alliance'])('accepts the entity type %s', (entityType) => {
      expect(rejectedAt(withAttributes('results_browse_entity', { entityType }))).toEqual([]);
      expect(rejectedAt(withAttributes('results_ranked_entity', { entityType }))).toEqual([]);
    });
  });

  describe('the media URL', () => {
    it('drops the query string and the fragment of src', () => {
      const result = EventSchema.safeParse(
        withAttributes('video', { src: 'https://media.example.org/v/intro.mp4?token=secret&u=42#t=10' })
      );
      expect(result.success === false ? result.error.issues : result.success).toBe(true);
      const attributes = result.success && result.data.name === 'video' ? result.data.attributes : undefined;
      expect(attributes?.src).toBe('https://media.example.org/v/intro.mp4');
    });

    it('drops a fragment that comes before any question mark', () => {
      const result = EventSchema.safeParse(withAttributes('video', { src: 'https://m.example.org/a.mp4#x?y=1' }));
      const attributes = result.success && result.data.name === 'video' ? result.data.attributes : undefined;
      expect(attributes?.src).toBe('https://m.example.org/a.mp4');
    });

    it('accepts the end of the video as the word end', () => {
      expect(rejectedAt(withAttributes('video', { endAt: 'end' }))).toEqual([]);
    });

    it('accepts a video event with only its start flags, as one ended by navigation before its end is known', () => {
      expect(
        rejectedAt({
          name: 'video',
          ago: 0,
          attributes: { startMuted: true, startWithTranscript: false, startWithCaptions: true }
        })
      ).toEqual([]);
    });
  });

  it.each(REGISTRATION_MODES)('registration_modeChosen admits the registration mode %s', (mode) => {
    expect(rejectedAt(withAttributes('registration_modeChosen', { mode }))).toEqual([]);
  });

  it.each(['list', 'question'])('contestantAnswer_saved admits from %s', (from) => {
    expect(rejectedAt(withAttributes('contestantAnswer_saved', { from }))).toEqual([]);
  });

  it.each(['name', 'parent'])('notice_dismissed admits the kind %s', (kind) => {
    expect(rejectedAt(withAttributes('notice_dismissed', { kind }))).toEqual([]);
  });

  it.each([true, false])('logout_warned admits proceeded %s', (proceeded) => {
    expect(rejectedAt(withAttributes('logout_warned', { proceeded }))).toEqual([]);
  });

  describe('the results preview', () => {
    it.each(['voter', 'auto'])('resultsPreview_open admits the trigger %s', (trigger) => {
      expect(rejectedAt(withAttributes('resultsPreview_open', { trigger }))).toEqual([]);
    });

    it('accepts resultsPreview_close with no attributes', () => {
      expect(rejectedAt({ name: 'resultsPreview_close', ago: 0, attributes: {} })).toEqual([]);
    });

    it.each([0, 12])('resultsPreview_shown admits the answer count %s', (answerCount) => {
      expect(rejectedAt(withAttributes('resultsPreview_shown', { answerCount }))).toEqual([]);
    });

    it.each([
      ['candidate', 0],
      ['organization', 100]
    ])('resultsPreview_entity admits the entity type %s with the score %s', (entityType, score) => {
      expect(rejectedAt(withAttributes('resultsPreview_entity', { entityType, score }))).toEqual([]);
    });
  });

  it.each([
    ['sheet', 'completed'],
    ['sheet', 'cancelled'],
    ['clipboard', 'completed']
  ])('share admits the method %s with the outcome %s', (method, outcome) => {
    expect(rejectedAt(withAttributes('share', { method, outcome }))).toEqual([]);
  });

  describe('the members beside the attributes', () => {
    it('admits a visit id on every event but the pageview', () => {
      for (const name of EVENT_NAMES) {
        const expected = name === 'pageview' ? ['visitId'] : [];
        expect(rejectedAt(withMembers(name, { visitId: SAMPLE_VISIT_ID }))).toEqual(expected);
      }
    });

    it('admits an event without a visit id', () => {
      for (const name of EVENT_NAMES) {
        const sample = structuredClone(VALID_EVENTS[name]) as Record<string, unknown>;
        delete sample.visitId;
        expect(rejectedAt(sample)).toEqual([]);
      }
    });

    it.each([
      ['a version 4 uuid', SAMPLE_ID],
      ['an upper-case UUIDv7', SAMPLE_VISIT_ID.toUpperCase()],
      ['a UUIDv7 with a suffix', `${SAMPLE_VISIT_ID}x`],
      ['a number', 7]
    ])('rejects %s as the visit id', (_, visitId) => {
      expect(rejectedAt(withMembers('answer', { visitId }))).toContain('visitId');
    });

    it.each([
      ['negative', -1],
      ['fractional', 1.5],
      ['above the age limit', MAX_EVENT_AGE_MS + 1],
      ['a string', '0']
    ])('rejects an age that is %s', (_, ago) => {
      expect(rejectedAt(withMembers('menu_open', { ago }))).toContain('ago');
    });

    it('accepts an age of exactly the age limit', () => {
      expect(rejectedAt(withMembers('menu_open', { ago: MAX_EVENT_AGE_MS }))).toEqual([]);
    });
  });
});

describe('SENSITIVE_EVENTS', () => {
  it('holds exactly the events that reveal an answer or a leaning', () => {
    expect([...SENSITIVE_EVENTS].sort()).toEqual(
      [
        'answer',
        'answer_delete',
        'answer_resetWeight',
        'answer_setWeight',
        'entity_bookmark',
        'filters_active',
        'question_pin',
        'question_skip',
        'results_browse_entity',
        'results_ranked_entity',
        'resultsPreview_entity'
      ].sort()
    );
  });

  it.each(['registration_modeChosen', 'emailSent_resend', 'logout_warned'] as const)(
    'does not hold %s, which says how an account was reached or left and nothing of an opinion',
    (name) => {
      expect(isSensitiveEvent(name)).toBe(false);
    }
  );

  it.each(['contestantAnswer_saved', 'nameChange_requested', 'notice_dismissed'] as const)(
    'does not hold %s, which carries no answer, name or reason of the contestant',
    (name) => {
      expect(isSensitiveEvent(name)).toBe(false);
    }
  );

  it.each([
    'adminSecondFactor_changed',
    'adminAccount_deleted',
    'contestantAccount_deleted',
    'contestantSecondFactor_setUp'
  ] as const)('does not hold %s, which carries nothing of the account', (name) => {
    expect(isSensitiveEvent(name)).toBe(false);
  });

  it.each([
    'adminPreviewLink_made',
    'adminPreviewLink_withdrawn',
    'adminTestContestants_added',
    'adminTestContestants_removed'
  ] as const)(
    'does not hold %s, which carries a number of days, two counts or nothing, and no link, name or id',
    (name) => {
      expect(isSensitiveEvent(name)).toBe(false);
    }
  );

  it.each(['resultsPreview_open', 'resultsPreview_close', 'resultsPreview_shown'] as const)(
    'does not hold %s, which says how the preview was used and nothing of a match',
    (name) => {
      expect(isSensitiveEvent(name)).toBe(false);
    }
  );

  it('does not hold bookmarks_export, which says how a list was taken along and nothing of what is on it', () => {
    expect(isSensitiveEvent('bookmarks_export')).toBe(false);
  });

  it('does not hold bookmarks_clear, which says how many bookmarks were removed and nothing of what they were', () => {
    expect(isSensitiveEvent('bookmarks_clear')).toBe(false);
  });

  it('does not hold share, which says how the front page was shared and nothing of an answer or a match', () => {
    expect(isSensitiveEvent('share')).toBe(false);
  });

  it('holds resultsPreview_entity, which says which match the voter opened and how well it matched', () => {
    expect(isSensitiveEvent('resultsPreview_entity')).toBe(true);
  });

  it('does not hold support_error, which says only why a support request could not be filed', () => {
    expect(isSensitiveEvent('support_error')).toBe(false);
  });

  it('holds no event of an administrator, each of which says what kind of work was done and on how many', () => {
    expect([...SENSITIVE_EVENTS].filter((name) => name.startsWith('admin'))).toEqual([]);
  });

  it('never holds the pageview', () => {
    expect(SENSITIVE_EVENTS.has('pageview')).toBe(false);
    expect(isSensitiveEvent('pageview')).toBe(false);
  });

  it('is what isSensitiveEvent answers for every name', () => {
    for (const name of EVENT_NAMES) expect(isSensitiveEvent(name)).toBe(SENSITIVE_EVENTS.has(name));
  });
});
