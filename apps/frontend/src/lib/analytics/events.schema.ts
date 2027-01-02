/**
 * The closed vocabulary of usage events: every event the browser may send, with the exact attributes each may carry.
 *
 * ## Strict at every level
 *
 * Each event is a `z.strictObject`, and so is its `attributes`, so an unknown key anywhere fails the parse. Names are literals, closed sets are enums, and every string has a pattern or a length cap. No member admits text a visitor typed. Text taken from published content is admitted in one place only: the localised title of an information section, which the two section events carry and which is length-capped. Every other event identifies content by an index or a count, never by its text.
 *
 * ## The wire shape of one event
 *
 * `name`, `ago` (the event's age in whole milliseconds when the batch is sent; the relay subtracts it from its own receive time) and `attributes`. Every event but the pageview may also carry `visitId`, which must be a UUIDv7. The pageview never has a `visitId` member, and its route id and locale are those of the batch it travels in.
 */
import { AI_WRITTEN_LISTS, CONTESTANT_LINK_MAILS, REGISTRATION_MODES, SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { ENTITY_TYPE } from '@openvaa/data';
import { z } from 'zod';
import { CLIENT_ERROR_KINDS } from '#lib/clientErrors/clientErrorReport.ts';
import { ID_PATTERN, MAX_EVENT_AGE_MS } from './constants';
import { stripQueryAndFragment } from './stripQueryAndFragment';
import { isUuidV7 } from './uuidv7';

/** The event's age in whole milliseconds at send time. */
const AgeSchema = z.number().int().min(0).max(MAX_EVENT_AGE_MS);

/** The visit id: a UUIDv7 in canonical lower-case form. */
const VisitIdSchema = z.string().max(36).refine(isUuidV7, { message: 'Expected a UUIDv7' });

/** The members every event but the pageview has beside its name and attributes. */
const COMMON = { ago: AgeSchema, visitId: VisitIdSchema.optional() };

/** An identifier: one to 64 letters, digits, underscores or hyphens. It admits a uuid and the first-question placeholder, and no free text. */
const IdSchema = z.string().regex(ID_PATTERN);

/** The four entity types, taken from the values `@openvaa/data` declares. */
const EntityTypeSchema = z.enum(ENTITY_TYPE);

/** The entity types a contestant may be, taken from the values `@openvaa/app-shared` declares. */
const ContestantTypeSchema = z.enum(SERVED_ENTITY_TYPES);

/** The ways a contestant may register, taken from the values `@openvaa/app-shared` declares. */
const RegistrationModeSchema = z.enum(REGISTRATION_MODES);

/** How many answers a results event may report. */
const NumAnswersSchema = z.number().int().min(0).max(10_000);

/** How many rows an administrator's action wrote. */
const RowCountSchema = z.number().int().min(0).max(10_000);

/** How many people or contestants an administrator's action reached. */
const PeopleCountSchema = z.number().int().min(0).max(1_000_000);

/** The file formats an administrator may export. */
const ExportFormatSchema = z.enum(['xlsx', 'csv', 'json']);

/** The exports and imports that the Admin App's shared Import and Export buttons serve, by what the file holds. */
const TransferSchema = z.enum(['structure', 'entities', 'project', 'texts']);

/** The position of a question in the voter's question sequence. */
const QuestionIndexSchema = z.number().int().min(0).max(10_000);

/** The longest information-section title a section event may carry. */
const MAX_SECTION_TITLE_LENGTH = 256;

/** The localised title of an information section, as the voter sees it: published content, not text a visitor typed. */
const SectionTitleSchema = z.string().min(1).max(MAX_SECTION_TITLE_LENGTH);

/** The most route parameters one pageview may carry. */
const MAX_PAGEVIEW_PARAMS = 8;

/**
 * The route parameters of a pageview, keyed by parameter name.
 *
 * A name starts with a letter, so an inherited name such as `__proto__` cannot appear. Which names a route may send is decided by the per-route allowlist when the relay builds the record; this schema bounds the shape only.
 */
const PageviewParamsSchema = z
  .record(z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,63}$/), z.string().regex(ID_PATTERN))
  .refine((params) => Object.keys(params).length <= MAX_PAGEVIEW_PARAMS, {
    message: `At most ${MAX_PAGEVIEW_PARAMS} parameters`
  });

/**
 * An answer value as the answer store sends it: a number, a boolean, or a choice id. A multiple-choice answer is its choice ids joined with commas. The character set admits ids and no free text.
 */
const AnswerValueSchema = z.union([
  z.number(),
  z.boolean(),
  z
    .string()
    .min(1)
    .max(256)
    .regex(/^[A-Za-z0-9_.:,-]+$/)
]);

/** The longest media URL a video event may carry, before its query string and fragment are removed. */
const MAX_VIDEO_SRC_LENGTH = 2048;

/** The longest list of jumps or transcript toggles a video event may carry. */
const MAX_VIDEO_LIST_LENGTH = 512;

/** The attributes of a video event. A video that is shown sends its event whether or not it is started. The start flags are set when the video is loaded, `startMuted` again when a press starts it; `started`, `seeked`, `fullscreen`, `error`, `ended`, `jump` and `toggleTranscript` when they happen; the rest when the event ends. */
const VideoAttributesSchema = z.strictObject({
  startMuted: z.boolean().optional(),
  startWithTranscript: z.boolean().optional(),
  startWithCaptions: z.boolean().optional(),
  /** Whether the main video played at any point. */
  started: z.boolean().optional(),
  /** The media URL, without its query string or fragment. */
  src: z.string().max(MAX_VIDEO_SRC_LENGTH).transform(stripQueryAndFragment).optional(),
  /** The length of the video in seconds. */
  duration: z
    .number()
    .min(0)
    .max(24 * 60 * 60)
    .optional(),
  /** Where the viewer stopped, as a fraction of the duration, or `'end'`. */
  endAt: z.union([z.literal('end'), z.number().min(0).max(1)]).optional(),
  ended: z.boolean().optional(),
  endMuted: z.boolean().optional(),
  endWithTranscript: z.boolean().optional(),
  endWithCaptions: z.boolean().optional(),
  error: z.boolean().optional(),
  /** The jump steps, each followed by a comma, e.g. `1,-1,1,`. */
  jump: z
    .string()
    .max(MAX_VIDEO_LIST_LENGTH)
    .regex(/^(-?\d+(\.\d+)?,)+$/)
    .optional(),
  /** Whether the visitor moved the seek slider. */
  seeked: z.boolean().optional(),
  /** Whether the visitor opened fullscreen. */
  fullscreen: z.boolean().optional(),
  /** The transcript toggles, each followed by a comma, e.g. `true,false,`. */
  toggleTranscript: z
    .string()
    .max(MAX_VIDEO_LIST_LENGTH)
    .regex(/^((true|false),)+$/)
    .optional()
});

/** Attributes for an event that carries none. */
const NO_ATTRIBUTES = z.strictObject({});

/**
 * The whole vocabulary: one strict member per event name, told apart by `name`.
 */
export const EventSchema = z.discriminatedUnion('name', [
  z.strictObject({
    name: z.literal('pageview'),
    ago: AgeSchema,
    attributes: z.strictObject({
      params: PageviewParamsSchema,
      /** The visible time spent on the view, in milliseconds. */
      duration: z.number().int().min(0)
    })
  }),
  /** An administrator approved or discarded the drafts a language model wrote for one list of a question in one language. It carries no id, language or text. */
  z.strictObject({
    name: z.literal('adminAiDrafts_reviewed'),
    ...COMMON,
    attributes: z.strictObject({
      decision: z.enum(['approve', 'discard']),
      kind: z.enum(AI_WRITTEN_LISTS)
    })
  }),
  /** An administrator's save, move, removal or reset on the branding page landed: in which group. */
  z.strictObject({
    name: z.literal('adminBranding_saved'),
    ...COMMON,
    attributes: z.strictObject({
      group: z.enum(['colors', 'font', 'images', 'pages', 'partnerLogos']),
      action: z.enum(['save', 'move', 'remove', 'reset'])
    })
  }),
  /** An administrator made registration codes: how many. */
  z.strictObject({
    name: z.literal('adminContestants_codesCreated'),
    ...COMMON,
    attributes: z.strictObject({ entityType: ContestantTypeSchema, created: PeopleCountSchema })
  }),
  /** An administrator mailed or copied a password reset or sign-in link for one contestant. */
  z.strictObject({
    name: z.literal('adminContestants_linkMade'),
    ...COMMON,
    attributes: z.strictObject({
      entityType: ContestantTypeSchema,
      mail: z.enum(CONTESTANT_LINK_MAILS),
      action: z.enum(['send', 'copy'])
    })
  }),
  /** An administrator made a preview link of the closed apps: for how many days it works. */
  z.strictObject({
    name: z.literal('adminPreviewLink_made'),
    ...COMMON,
    attributes: z.strictObject({ days: z.union([z.literal(1), z.literal(7), z.literal(30)]) })
  }),
  /** An administrator added test parties and candidates: how many of each. */
  z.strictObject({
    name: z.literal('adminTestContestants_added'),
    ...COMMON,
    attributes: z.strictObject({ organizations: RowCountSchema, candidates: RowCountSchema })
  }),
  /** An administrator withdrew a preview link. */
  z.strictObject({ name: z.literal('adminPreviewLink_withdrawn'), ...COMMON, attributes: NO_ATTRIBUTES }),
  /** An administrator removed every test party and candidate. */
  z.strictObject({ name: z.literal('adminTestContestants_removed'), ...COMMON, attributes: NO_ATTRIBUTES }),
  /** An administrator started a mass mail or an announcement to the invited: to how many recipients. */
  z.strictObject({
    name: z.literal('adminMailing_started'),
    ...COMMON,
    attributes: z.strictObject({
      kind: z.enum(['message', 'announcement']),
      entityType: ContestantTypeSchema,
      recipients: PeopleCountSchema
    })
  }),
  /** An administrator wrote changes from the official list to the nominations: how many. */
  z.strictObject({
    name: z.literal('adminOfficialList_saved'),
    ...COMMON,
    attributes: z.strictObject({ written: RowCountSchema })
  }),
  /** An administrator's change to questions or categories on the question pages landed: what was done, and to how many. `move` is to another category, and `reorder` is within the order. A save counts the other questions that got its choices. It carries no id, name or text. */
  z.strictObject({
    name: z.literal('adminQuestions_changed'),
    ...COMMON,
    attributes: z.strictObject({
      kind: z.enum(['question', 'category']),
      action: z.enum(['create', 'save', 'publish', 'unpublish', 'move', 'reorder', 'duplicate', 'delete']),
      count: RowCountSchema
    })
  }),
  /** An administrator downloaded the project's questions, in one of the export formats. */
  z.strictObject({
    name: z.literal('adminQuestions_exported'),
    ...COMMON,
    attributes: z.strictObject({ format: ExportFormatSchema })
  }),
  /** An administrator's question import landed: how many categories and questions it created and how many it updated. */
  z.strictObject({
    name: z.literal('adminQuestions_imported'),
    ...COMMON,
    attributes: z.strictObject({ created: RowCountSchema, updated: RowCountSchema })
  }),
  /** An administrator's create, save or deletion of one row of a described collection landed: in which collection. */
  z.strictObject({
    name: z.literal('adminRow_saved'),
    ...COMMON,
    attributes: z.strictObject({
      collection: z.enum([
        'elections',
        'constituency_groups',
        'constituencies',
        'organizations',
        'candidates',
        'factions',
        'alliances'
      ]),
      action: z.enum(['create', 'save', 'delete'])
    })
  }),
  /** An administrator downloaded an export from the shared Export button. */
  z.strictObject({
    name: z.literal('adminRows_exported'),
    ...COMMON,
    attributes: z.strictObject({ transfer: TransferSchema, format: ExportFormatSchema })
  }),
  /** An administrator's import from the shared Import button landed: how many rows it created and how many it updated. */
  z.strictObject({
    name: z.literal('adminRows_imported'),
    ...COMMON,
    attributes: z.strictObject({ transfer: TransferSchema, created: RowCountSchema, updated: RowCountSchema })
  }),
  /** An administrator moved smaller constituencies to another larger one: how many. It names none of them. */
  z.strictObject({
    name: z.literal('adminConstituencies_moved'),
    ...COMMON,
    attributes: z.strictObject({ moved: RowCountSchema })
  }),
  /** An administrator saved the last step of the setup (the arrangement of the constituencies) while it was not yet saved: with how many elections, and how the constituencies are arranged. A later change of a saved setup sends nothing. */
  z.strictObject({
    name: z.literal('adminProject_setUp'),
    ...COMMON,
    attributes: z.strictObject({
      elections: RowCountSchema,
      arrangement: z.enum(['single', 'shared', 'separate', 'nested'])
    })
  }),
  /** An administrator marked a step of getting started as completed by hand, or took the mark away (`done` false). */
  z.strictObject({
    name: z.literal('adminProject_stepMarked'),
    ...COMMON,
    attributes: z.strictObject({ step: z.enum(['look', 'try']), done: z.boolean() })
  }),
  /** An administrator pressed Allow or Don't allow on another program's request to act for them, or removed a program. `access` says, for Allow alone, whether the program may only read or also change content. It carries no name or id of the program or of a project. */
  z.strictObject({
    name: z.literal('adminProgram_answered'),
    ...COMMON,
    attributes: z.strictObject({
      action: z.enum(['allow', 'deny', 'remove']),
      access: z.enum(['read', 'change']).optional()
    })
  }),
  /** An administrator set up the second factor of their own account, or turned it off. It carries no id of the account or of the factor. */
  z.strictObject({
    name: z.literal('adminSecondFactor_changed'),
    ...COMMON,
    attributes: z.strictObject({ action: z.enum(['setUp', 'remove']) })
  }),
  /** An administrator deleted their own account in their settings. It carries nothing of the account. */
  z.strictObject({ name: z.literal('adminAccount_deleted'), ...COMMON, attributes: NO_ATTRIBUTES }),
  /** An administrator's save of one group of the project's settings landed. */
  z.strictObject({
    name: z.literal('adminSettings_saved'),
    ...COMMON,
    attributes: z.strictObject({
      group: z.enum([
        'project',
        'languages',
        'contact',
        'privacy',
        'access',
        'questions',
        'answer-saving',
        'matching',
        'results',
        'voter-tools',
        'entity-details',
        'pages',
        'header',
        'notifications',
        'survey',
        'analytics'
      ])
    })
  }),
  /** An administrator's rewording of a text, or removal of texts the apps no longer have, landed. */
  z.strictObject({
    name: z.literal('adminTexts_saved'),
    ...COMMON,
    attributes: z.strictObject({ action: z.enum(['save', 'remove']) })
  }),
  z.strictObject({
    name: z.literal('answer'),
    ...COMMON,
    attributes: z.strictObject({ questionId: IdSchema, value: AnswerValueSchema })
  }),
  z.strictObject({
    name: z.literal('answer_delete'),
    ...COMMON,
    attributes: z.strictObject({ questionId: IdSchema })
  }),
  z.strictObject({ name: z.literal('answer_resetAll'), ...COMMON, attributes: NO_ATTRIBUTES }),
  /** The voter gave a question a weight other than the default. */
  z.strictObject({
    name: z.literal('answer_setWeight'),
    ...COMMON,
    attributes: z.strictObject({ questionId: IdSchema, weight: z.number().positive() })
  }),
  /** The voter put a question's weight back to the default, or deleted the answer of a question that had a weight. */
  z.strictObject({
    name: z.literal('answer_resetWeight'),
    ...COMMON,
    attributes: z.strictObject({ questionId: IdSchema })
  }),
  /** The voter pinned a question to the top of the opinions, or unpinned it. */
  z.strictObject({
    name: z.literal('question_pin'),
    ...COMMON,
    attributes: z.strictObject({ questionId: IdSchema, pinned: z.boolean() })
  }),
  /** The voter bookmarked an entity, or removed its bookmark. It does not say which entity. */
  z.strictObject({
    name: z.literal('entity_bookmark'),
    ...COMMON,
    attributes: z.strictObject({ entityType: EntityTypeSchema, bookmarked: z.boolean() })
  }),
  /** The voter took their list of bookmarks along: by which means, and of how many entities. It names none of them, and no address, app or recipient. A copy that failed is not reported. */
  z.strictObject({
    name: z.literal('bookmarks_export'),
    ...COMMON,
    attributes: z.strictObject({
      method: z.enum(['copy', 'email']),
      numBookmarks: z.number().int().positive()
    })
  }),
  /** The voter removed bookmarks other than by the bookmark button of an entity, or cleared them with their answers. It says how many, and names none of them. */
  z.strictObject({
    name: z.literal('bookmarks_clear'),
    ...COMMON,
    attributes: z.strictObject({ numBookmarks: z.number().int().positive() })
  }),
  /** A dialog told a returning voter that their earlier answers are in use, and they went to the results or the questions, or chose to clear the answers. */
  z.strictObject({
    name: z.literal('returningVoter_chosen'),
    ...COMMON,
    attributes: z.strictObject({ choice: z.enum(['results', 'questions', 'clear']) })
  }),
  /** The voter was asked where to keep their answers, on the page before the questions or in the popup. */
  z.strictObject({
    name: z.literal('answerSaving_shown'),
    ...COMMON,
    attributes: z.strictObject({ from: z.enum(['beforeQuestions', 'popup']) })
  }),
  /** The voter chose, on the page before the questions, in the popup or in the menu, where their answers are kept. */
  z.strictObject({
    name: z.literal('answerSaving_chosen'),
    ...COMMON,
    attributes: z.strictObject({
      choice: z.enum(['device', 'session']),
      from: z.enum(['beforeQuestions', 'popup', 'menu'])
    })
  }),
  /** A contestant deleted their own account on the settings page. It carries nothing of the account. */
  z.strictObject({ name: z.literal('contestantAccount_deleted'), ...COMMON, attributes: NO_ATTRIBUTES }),
  /** A contestant's answer stored, on the questions list or on the question's own page. It carries no answer value. */
  z.strictObject({
    name: z.literal('contestantAnswer_saved'),
    ...COMMON,
    attributes: z.strictObject({ from: z.enum(['list', 'question']) })
  }),
  /** A contestant set up the second factor of their own account at the gate. It carries no id of the account or of the factor. */
  z.strictObject({ name: z.literal('contestantSecondFactor_setUp'), ...COMMON, attributes: NO_ATTRIBUTES }),
  z.strictObject({ name: z.literal('dataConsent_granted'), ...COMMON, attributes: NO_ATTRIBUTES }),
  /** A press of "Send again" that asked for another sign-in or confirmation email. */
  z.strictObject({ name: z.literal('emailSent_resend'), ...COMMON, attributes: NO_ATTRIBUTES }),
  z.strictObject({
    name: z.literal('entityCard_expandSubcards'),
    ...COMMON,
    attributes: z.strictObject({ length: z.number().int().min(0).max(1000) })
  }),
  z.strictObject({
    name: z.literal('entityDetails_changeTab'),
    ...COMMON,
    attributes: z.strictObject({ section: IdSchema })
  }),
  z.strictObject({
    name: z.literal('feedback_error'),
    ...COMMON,
    attributes: z.strictObject({ rating: z.number().int().min(1).max(5).optional() })
  }),
  z.strictObject({
    name: z.literal('feedback_sent'),
    ...COMMON,
    attributes: z.strictObject({ rating: z.number().int().min(1).max(5).optional() })
  }),
  z.strictObject({
    name: z.literal('filters_active'),
    ...COMMON,
    attributes: z.strictObject({ count: z.number().int().min(1).max(100) })
  }),
  z.strictObject({ name: z.literal('filters_reset'), ...COMMON, attributes: NO_ATTRIBUTES }),
  /** The answer to the modal that warns before a logout: whether the logout went ahead, by its Log out or the count's end, or the user stayed. */
  z.strictObject({
    name: z.literal('logout_warned'),
    ...COMMON,
    attributes: z.strictObject({ proceeded: z.boolean() })
  }),
  /** A page shown in place of the app: for maintenance, because the app is closed, or because the project has had all the visits it may have. */
  z.strictObject({
    name: z.literal('maintenance_shown'),
    ...COMMON,
    attributes: z.strictObject({ reason: z.enum(['maintenance', 'closed', 'full']) })
  }),
  z.strictObject({ name: z.literal('menu_open'), ...COMMON, attributes: NO_ATTRIBUTES }),
  /** A contestant's request to change the entity's names, landed for the administrators to decide. It carries no name. */
  z.strictObject({ name: z.literal('nameChange_requested'), ...COMMON, attributes: NO_ATTRIBUTES }),
  /** A decided notice the contestant dismissed: of a name change request or of a parent nomination. */
  z.strictObject({
    name: z.literal('notice_dismissed'),
    ...COMMON,
    attributes: z.strictObject({ kind: z.enum(['name', 'parent']) })
  }),
  /** A portrait or logo was edited with the image tools: what is done to it so far. It carries no image, name or id. */
  z.strictObject({
    name: z.literal('image_edited'),
    ...COMMON,
    attributes: z.strictObject({ turned: z.boolean(), cropped: z.boolean(), backgroundRemoved: z.boolean() })
  }),
  z.strictObject({
    name: z.literal('question_next'),
    ...COMMON,
    attributes: z.strictObject({ questionIndex: QuestionIndexSchema.optional() })
  }),
  z.strictObject({
    name: z.literal('question_previous'),
    ...COMMON,
    attributes: z.strictObject({ questionIndex: QuestionIndexSchema.optional() })
  }),
  z.strictObject({
    name: z.literal('question_skip'),
    ...COMMON,
    attributes: z.strictObject({ questionIndex: QuestionIndexSchema.optional() })
  }),
  z.strictObject({
    name: z.literal('question_startFrom'),
    ...COMMON,
    attributes: z.strictObject({ questionId: IdSchema })
  }),
  z.strictObject({ name: z.literal('questionInfo_collapse'), ...COMMON, attributes: NO_ATTRIBUTES }),
  z.strictObject({ name: z.literal('questionInfo_expand'), ...COMMON, attributes: NO_ATTRIBUTES }),
  z.strictObject({
    name: z.literal('questionExtendedInfo_collapseSection'),
    ...COMMON,
    attributes: z.strictObject({ title: SectionTitleSchema })
  }),
  z.strictObject({
    name: z.literal('questionExtendedInfo_expandSection'),
    ...COMMON,
    attributes: z.strictObject({ title: SectionTitleSchema })
  }),
  z.strictObject({ name: z.literal('questionExtendedInfo_open'), ...COMMON, attributes: NO_ATTRIBUTES }),
  /** A registration mode the contestant chose among several. */
  z.strictObject({
    name: z.literal('registration_modeChosen'),
    ...COMMON,
    attributes: z.strictObject({ mode: RegistrationModeSchema })
  }),
  /** The voter opened their answers for editing on the results page. */
  z.strictObject({
    name: z.literal('answerEditor_open'),
    ...COMMON,
    attributes: z.strictObject({
      electionId: IdSchema,
      entityType: EntityTypeSchema,
      numAnswers: NumAnswersSchema
    })
  }),
  /** The voter opened the results preview on the question pages, by hand or by itself once enough questions were answered. */
  z.strictObject({
    name: z.literal('resultsPreview_open'),
    ...COMMON,
    attributes: z.strictObject({ trigger: z.enum(['voter', 'auto']) })
  }),
  /** The voter collapsed the results preview. */
  z.strictObject({ name: z.literal('resultsPreview_close'), ...COMMON, attributes: NO_ATTRIBUTES }),
  /** The results preview first showed matches in this page life, with how many questions the voter had answered then. */
  z.strictObject({
    name: z.literal('resultsPreview_shown'),
    ...COMMON,
    attributes: z.strictObject({ answerCount: NumAnswersSchema })
  }),
  /** A match in the results preview opened its details. */
  z.strictObject({
    name: z.literal('resultsPreview_entity'),
    ...COMMON,
    attributes: z.strictObject({
      entityType: EntityTypeSchema,
      /** The match score, a whole percentage. */
      score: z.number().int().min(0).max(100)
    })
  }),
  z.strictObject({
    name: z.literal('results_browse'),
    ...COMMON,
    attributes: z.strictObject({
      electionId: IdSchema.optional(),
      entityType: EntityTypeSchema.optional(),
      numAnswers: NumAnswersSchema
    })
  }),
  z.strictObject({
    name: z.literal('results_browse_entity'),
    ...COMMON,
    attributes: z.strictObject({ entityType: EntityTypeSchema })
  }),
  z.strictObject({
    name: z.literal('results_changeElection'),
    ...COMMON,
    attributes: z.strictObject({ electionId: IdSchema })
  }),
  z.strictObject({
    name: z.literal('results_changeTab'),
    ...COMMON,
    attributes: z.strictObject({ entityType: EntityTypeSchema })
  }),
  z.strictObject({
    name: z.literal('results_ranked'),
    ...COMMON,
    attributes: z.strictObject({
      electionId: IdSchema.optional(),
      entityType: EntityTypeSchema.optional(),
      numAnswers: NumAnswersSchema
    })
  }),
  z.strictObject({
    name: z.literal('results_ranked_entity'),
    ...COMMON,
    attributes: z.strictObject({
      entityType: EntityTypeSchema,
      /** The match score, a whole percentage. */
      score: z.number().int().min(0).max(100)
    })
  }),
  /** The voter shared the front page's link: by which means, and whether the share went through. A copy that failed is not reported, so a copied link is always completed. It carries no address, page, app or recipient. */
  z.strictObject({
    name: z.literal('share'),
    ...COMMON,
    attributes: z.discriminatedUnion('method', [
      z.strictObject({ method: z.literal('sheet'), outcome: z.enum(['completed', 'cancelled']) }),
      z.strictObject({ method: z.literal('clipboard'), outcome: z.literal('completed') })
    ])
  }),
  /** A support request that could not be filed. It carries no category, text, address or reference; a filed request sends no event. */
  z.strictObject({
    name: z.literal('support_error'),
    ...COMMON,
    attributes: z.strictObject({ reason: z.enum(['throttled', 'archived', 'timeout', 'failure']) })
  }),
  z.strictObject({ name: z.literal('survey_opened'), ...COMMON, attributes: NO_ATTRIBUTES }),
  z.strictObject({ name: z.literal('video'), ...COMMON, attributes: VideoAttributesSchema })
]);

/** One event as it travels in a batch, after parsing. */
export type WireEvent = z.output<typeof EventSchema>;

/** A name of the vocabulary. */
export type EventName = WireEvent['name'];

/** The attributes a call site passes for the event `TName`, before parsing. */
export type EventAttributes<TName extends EventName> = Extract<
  z.input<typeof EventSchema>,
  { name: TName }
>['attributes'];

/** Every name of the vocabulary, in the order the union declares them. */
export const EVENT_NAMES: ReadonlyArray<EventName> = Object.freeze(
  EventSchema.options.map((member) => member.shape.name.value)
);

/**
 * The events that reveal a visitor's answer or political leaning.
 *
 * An event in this set is sensitive: it says how the visitor answered, which answer they removed or skipped, how much a question matters to them or that they pinned it, which type of entity they bookmarked, which entity they looked at in the results or opened from the results preview and how well it matched them, or that they narrowed the results by filters. A deployment that collects without consent never links such an event to the visit; the pageview is never in this set. The events of signing up, signing in and logging out (`registration_modeChosen`, `emailSent_resend`, `logout_warned`) say how an account was reached or left and nothing of an opinion, so they are not in it. Nor are the contestant's own edits (`contestantAnswer_saved`, `nameChange_requested`, `notice_dismissed`), which say where an answer was stored or that a request or dismissal happened, and carry no answer, name or reason. Nor are the changes a person makes to their own account (`adminSecondFactor_changed`, `adminAccount_deleted`, `contestantAccount_deleted`, `contestantSecondFactor_setUp`), which say that a second factor was set up or turned off or that an account was deleted, and carry no id of the account or of the factor. Nor are the administrator's question export and import (`adminQuestions_exported`, `adminQuestions_imported`), which carry a file format or two counts and no question text, answer or user id. Nor is the administrator's change to questions or categories (`adminQuestions_changed`), which carries a kind, an action and a count and no id, name or text. Nor is the edit of a portrait or logo (`image_edited`), which says which image tools were used and carries no image, name or id. Nor is the administrator's branding change (`adminBranding_saved`), which carries a group and an action and no colour, font, file, address or text. Nor is the review of a language model's drafts (`adminAiDrafts_reviewed`), which carries the decision and the kind of text and no question, language or wording. Nor are the administrator's other events: a row, settings or text edit (`adminRow_saved`, `adminSettings_saved`, `adminTexts_saved`) carries the collection, settings group or kind of action; a move of constituencies (`adminConstituencies_moved`) how many were moved; the setup of a project (`adminProject_setUp`) a count of elections and how the constituencies are arranged; the mark of a step of getting started (`adminProject_stepMarked`) which step and whether it was marked; the answer to a program (`adminProgram_answered`) which answer it was and whether the program may change content; an export or import (`adminRows_exported`, `adminRows_imported`) what the file holds and its format or two counts; and the work with contestants (`adminContestants_codesCreated`, `adminContestants_linkMade`, `adminMailing_started`, `adminOfficialList_saved`) an entity type, a kind or a count; and trying the apps (`adminPreviewLink_made`, `adminPreviewLink_withdrawn`, `adminTestContestants_added`, `adminTestContestants_removed`) for how many days a preview link works, how many test parties and candidates were added, or only that a link was withdrawn or the test contestants were removed. None carries an id, name, address, code, link, value or wording. Nor is `share`, which says how the front page's link was shared, never a result page's, and carries no address, app or recipient. Nor is `bookmarks_export`, which says by which means a list of bookmarks was taken along and how long it is, and nothing of what is on it. Nor is `bookmarks_clear`, which says how many bookmarks were removed at once, and no entity or type. Nor is `returningVoter_chosen`, which says where a returning voter went from the dialog about their earlier answers. Nor is the support form's `support_error`, which says only why a request could not be filed and carries no category, text, address or reference.
 */
export const SENSITIVE_EVENTS: ReadonlySet<EventName> = new Set<EventName>([
  'answer',
  'answer_delete',
  'answer_setWeight',
  'answer_resetWeight',
  'question_pin',
  'question_skip',
  'entity_bookmark',
  'results_ranked_entity',
  'results_browse_entity',
  'resultsPreview_entity',
  'filters_active'
]);

/**
 * True when the event reveals a visitor's answer or political leaning.
 *
 * @param name - An event name of the vocabulary.
 * @returns Whether `name` is in `SENSITIVE_EVENTS`.
 */
export function isSensitiveEvent(name: EventName): boolean {
  return SENSITIVE_EVENTS.has(name);
}

/**
 * The name of the event the server builds from a client error report, for a provider that tracks errors.
 *
 * It is not a member of {@link EventSchema}: the browser never sends it, so the relay refuses it like any unknown name.
 */
export const EXCEPTION_EVENT = '$exception';

/** One stack frame of an `$exception` event, in PostHog's raw frame form. */
const ExceptionFrameSchema = z.strictObject({
  platform: z.literal('web:javascript'),
  /** The function name, `?` for an anonymous frame. */
  function: z.string(),
  /** The script's path from the origin's root. */
  filename: z.string(),
  lineno: z.number().int().min(0),
  colno: z.number().int().min(0),
  in_app: z.literal(true)
});

/** The one exception an `$exception` event carries. */
const ExceptionSchema = z.strictObject({
  /** The error's class name. */
  type: z.string(),
  /** The error's scrubbed message, empty when none was kept. */
  value: z.string(),
  mechanism: z.strictObject({ handled: z.literal(false), synthetic: z.literal(false) }),
  stacktrace: z.strictObject({ type: z.literal('raw'), frames: z.array(ExceptionFrameSchema) }).optional()
});

/**
 * The attributes of the `$exception` event: the scrubbed exception, the kind, the page route id, the status of a navigation error and the server's and the browser's build ids.
 */
export const ExceptionEventAttributesSchema = z.strictObject({
  $exception_list: z.array(ExceptionSchema).length(1),
  $exception_level: z.literal('error'),
  kind: z.enum(CLIENT_ERROR_KINDS),
  routeId: z.string(),
  status: z.number().int().min(500).max(599).optional(),
  /** The server's build id. */
  build: z.string(),
  /** The browser's build id, or `null` when it did not have the form of one. */
  clientBuild: z.string().nullable()
});

/** One stack frame of the `$exception` event. */
export type ExceptionFrame = z.output<typeof ExceptionFrameSchema>;

/** The attributes of the `$exception` event. */
export type ExceptionEventAttributes = z.output<typeof ExceptionEventAttributesSchema>;
