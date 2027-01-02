import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';
import { CONSENT_MODES, VISIT_ID_MODES } from '../../settings/analyticsSettings';
import { ANSWER_EXPIRY_STARTS, ANSWER_SAVING_PROMPT_MODES } from '../../settings/answerSavingSettings';
import {
  canonicalMembersOf,
  CONTESTANT_EDITING_VALUES,
  CONTESTANT_SECOND_FACTOR_VALUES,
  REGISTRATION_MODES
} from '../../settings/contestantAppSettings';
import {
  DISTANCE_METRIC_NAMES,
  ORGANIZATION_MATCHING_METHODS,
  RESULTS_SECTIONS,
  SURVEY_PLACEMENTS
} from '../../settings/dynamicSettings.type';
import { FEW_NOMINATIONS_ENTITY_TYPES, FEW_NOMINATIONS_PLACEMENTS } from '../../settings/fewNominationsWarning';
import { HEADER_BACKGROUNDS } from '../../settings/headerSettings';
import { MailSenderNameSchema } from '../../settings/mailSettings';
import { QuestionWeightsSettingSchema } from '../../settings/questionWeights';
import { RESULTS_PREVIEW_ENTITY_TYPES } from '../../settings/resultsPreview';
import { TEST_CONDITION_NAME_PATTERN } from '../../settings/testConditions';
import { VIDEO_START_MODES } from '../../settings/videoSettings';
import { isPlainObject } from '../utils/isPlainObject';

/**
 * The stored form of `NotificationData`.
 *
 * `title` and `content` are LOCALE OBJECTS here, as `NotificationData` in `../../settings/dynamicSettings.type` types them, and `SupabaseDataProvider._getAppSettings` returns them as stored. The component that shows a notification picks the text for the active locale when it renders.
 *
 * `title` and `content` are OPTIONAL here while `NotificationData` declares them required, and that is a deliberate divergence from the application type rather than an oversight. A notification that is switched OFF is stored as `{ "show": false }` and carries no copy at all — the shape 23 of the `@openvaa/dev-seed` perm templates write through `MINIMAL_BASE_APP_SETTINGS`, and the shape any operator produces by disabling a notification without also authoring text for it. Requiring the two fields would make that ordinary value fail the parse, and because `SupabaseDataProvider._getAppSettings` degrades a failed parse to `{}` rather than throwing, ONE absent notification title would silently discard EVERY OTHER SETTING in the column — `questions.questionsIntro.show`, `matching.minimumAnswers` and the rest — leaving the app running on shipped defaults with no user-visible signal. Measured, not reasoned: with the fields required, `perm-1e1cg1co` lands on the category-selection page instead of the first question, and the degradation record names the four paths. That record is logged at the `error` level, because a JSONB column that does not match its schema is a data defect a production operator has to act on; the `warn` tier is deliberately empty tree-wide. The component's `translate` accepts a missing text and gives an empty string.
 */
const StoredNotificationSchema = z.strictObject({
  show: z.boolean().optional(),
  title: LocalizedStringSchema.optional(),
  content: LocalizedStringSchema.optional(),
  icon: z.string().optional()
});

/**
 * The value of `entityDetails.contents` for a given entity type, and of `results.cardContents`, are open unions whose members the settings TYPE enumerates. They are kept as plain strings plus the `QuestionInCardContent` object here rather than as `z.enum`s, because a settings blob written against a newer app version must not be rejected wholesale by an older reader — the reader's own switch already ignores a content key it does not implement.
 */
const CardContentSchema = z.union([
  z.string(),
  z.strictObject({
    question: z.string(),
    hideLabel: z.boolean().optional(),
    format: z.string().optional()
  })
]);

/**
 * The stored form of one served entity type's entry under `contestantApp.servedEntityTypes`: the registration modes allowed for that type, possibly none. The parsed list holds each named mode once, in the order of `REGISTRATION_MODES`, so two lists that name the same modes parse to equal values. A value outside the vocabulary fails the parse; it is never dropped from the list.
 */
const ServedEntityTypeSchema = z.strictObject({
  registrationModes: z
    .array(z.enum(REGISTRATION_MODES))
    .transform((modes) => canonicalMembersOf(REGISTRATION_MODES, modes))
});

/**
 * The stored form of `contestantApp.servedEntityTypes`: a map keyed by served entity type, with at least one key. A key outside the vocabulary fails the parse.
 */
const ServedEntityTypesSchema = z
  .strictObject({
    candidate: ServedEntityTypeSchema.optional(),
    organization: ServedEntityTypeSchema.optional()
  })
  .refine((served) => Object.keys(served).length > 0, { message: 'At least one entity type must be served' })
  .meta({ minProperties: 1 });

/**
 * The stored shape of the `app_settings.settings` JSONB column.
 *
 * ## Stored, not application
 *
 * The APPLICATION type is `DynamicSettings` (`../../settings/dynamicSettings.type`), which stays hand-written because it is the published contract; this schema describes the STORED variant of it and is deliberately NOT the source of that type. The two differ in exactly two ways:
 *
 * 1. **Every field is optional here.** The column is `NOT NULL DEFAULT '{}'::jsonb` (`apps/supabase/supabase/schema/106-app-settings.sql`), and `SupabaseDataProvider._getAppSettings` reads the row with `maybeSingle`, so `{}` MUST parse. The provider merges the parsed value over the shipped `dynamicSettings` defaults, which is where the required members come from.
 *
 *    The claim is load-bearing rather than decorative, so it is stated as a rule the schema is checked against: a failing INNER member fails its whole top-level member, because the provider parses with `parseWithPartialPreserve`, which drops the top-level member a failed parse at any depth lies under and keeps the other members. One rejected value inside `contestantApp.servedEntityTypes`, for example, drops the whole stored `contestantApp` root, and the shipped default applies to all of it. The exceptions are the members declared with `tolerant` and the `testConditions` map, which are caught: an invalid one parses as absent and leaves the members beside it as they are, and {@link discardedSettingsPaths} names it. Each of them states what its absence means.
 *
 *    Two members stay required. `survey.linkTemplate` is required because a survey without a link has nowhere to send the voter: a stored `survey` without one fails at `survey`, and partial preserve drops only that member. `CardContentSchema`'s `question` is not a settings field but the identifier of that union arm — optional there would make the arm match `{}`.
 *
 *    A member being optional does NOT mean an unknown member is tolerated; see the strictness note below. Optionality is about members this schema KNOWS and a writer may omit.
 * 2. **`notifications.*.title` and `.content` may be missing** where `NotificationData` requires them. See {@link StoredNotificationSchema}.
 *
 * ## Strict at EVERY level
 *
 * Strictness is a PER-OBJECT setting in zod and does not descend. This column nests objects three deep, as at `settings` -> `notifications` -> `contestantApp`, and four deep at `settings` -> `contestantApp` -> `servedEntityTypes` -> `candidate` and where a `results.cardContents` list holds a question object, so a top-level-only strict schema would parse an unknown key at any inner level with SUCCESS and silently strip it. Every object in this schema is therefore its own `z.strictObject`. `storedSettings.schema.test.ts` holds an unknown-key rejection case for the top level and for `notifications`, `notifications.contestantApp`, `analytics`, `mail`, `admin`, `contestantApp`, `contestantApp.servedEntityTypes`, `contestantApp.servedEntityTypes.candidate`, `video`, `frontPage`, `about`, `info` and `intro`. The one deliberate exception is `ext`, a downstream's own object of arbitrary JSON, whose inner keys are open; an unknown key beside it at the top level is still refused.
 *
 * This builds every member except `testConditions`, which {@link StoredSettingsSchema} adds.
 * @param invalidTolerant - What an invalid value of a tolerant member does: `absent` parses it as absent, as the stored row needs so that its other settings survive; `fails` fails the parse, as a test condition's variant needs so that a condition never stays active without its change.
 * @returns The strict schema.
 */
function buildSettingsBaseSchema(invalidTolerant: 'absent' | 'fails') {
  /**
   * Declare an optional member whose invalid value is dropped alone instead of with its top-level member.
   */
  function tolerant<TSchema extends z.ZodType>(member: TSchema) {
    const optional = member.optional();
    return invalidTolerant === 'absent' ? optional.catch(undefined) : optional;
  }

  return z.strictObject({
    survey: z
      .strictObject({
        linkTemplate: z.string().min(1),
        showIn: z.array(z.enum(SURVEY_PLACEMENTS)).optional()
      })
      .optional(),
    entityDetails: z
      .strictObject({
        contents: z
          .strictObject({
            candidate: z.array(z.string()).optional(),
            organization: z.array(z.string()).optional(),
            alliance: z.array(z.string()).optional()
          })
          .optional(),
        showMissingElectionSymbol: z.record(z.string(), z.boolean()).optional(),
        showMissingAnswers: z.record(z.string(), z.boolean()).optional()
      })
      .optional(),
    header: z
      .strictObject({
        showFeedback: z.boolean().optional(),
        showHelp: z.boolean().optional(),
        showShare: z.boolean().optional(),
        /**
         * An invalid background parses as absent, so the header takes the shipped background and the stored header buttons are kept.
         */
        background: tolerant(z.enum(HEADER_BACKGROUNDS))
      })
      .optional(),
    footer: z.strictObject({ showCredit: z.boolean().optional() }).optional(),
    video: z
      .strictObject({
        waitingLoop: z.boolean().optional(),
        /**
         * An invalid start mode parses as absent, so videos start in the shipped mode and the stored `waitingLoop` is kept.
         */
        startMode: tolerant(z.enum(VIDEO_START_MODES))
      })
      .optional(),
    frontPage: z
      .strictObject({
        showSteps: z.boolean().optional(),
        skipIntro: z.boolean().optional()
      })
      .optional(),
    answerSaving: z
      .strictObject({
        prompt: tolerant(z.enum(ANSWER_SAVING_PROMPT_MODES)),
        saveByDefault: z.boolean().optional(),
        expireFrom: tolerant(z.enum(ANSWER_EXPIRY_STARTS)),
        expireAfterDays: z.number().int().nonnegative().optional()
      })
      .optional(),
    answerEditing: z
      .strictObject({
        inResults: z.boolean().optional(),
        showResultsPreview: z.boolean().optional(),
        inEntityDetails: z.boolean().optional(),
        inComparison: z.boolean().optional()
      })
      .optional(),
    bookmarks: z.strictObject({ enabled: z.boolean().optional(), comparison: z.boolean().optional() }).optional(),
    about: z
      .strictObject({
        showOrganizationMatching: z.boolean().optional(),
        showSource: z.boolean().optional()
      })
      .optional(),
    info: z
      .strictObject({
        showElectionDate: z.boolean().optional()
      })
      .optional(),
    intro: z
      .strictObject({
        showSteps: z.boolean().optional()
      })
      .optional(),
    /**
     * A member older rows may still hold. It is accepted and discarded, so that those rows' other settings still load.
     */
    headerStyle: z
      .unknown()
      .transform(() => undefined)
      .optional(),
    entities: z
      .strictObject({
        hideIfMissingAnswers: z
          .strictObject({ candidate: z.boolean().optional(), organization: z.boolean().optional() })
          .optional(),
        showAllNominations: z.boolean().optional()
      })
      .optional(),
    matching: z
      .strictObject({
        minimumAnswers: z.number().optional(),
        organizationMatching: z.enum(ORGANIZATION_MATCHING_METHODS).optional(),
        /**
         * An invalid value parses as absent, so the voter is offered the shipped `none`, no weights, and the other `matching` members, such as `minimumAnswers`, are kept.
         */
        questionWeights: tolerant(QuestionWeightsSettingSchema),
        /**
         * An unknown metric parses as absent, so matching uses the shipped Manhattan metric and the other `matching` members are kept.
         */
        distanceMetric: tolerant(z.enum(DISTANCE_METRIC_NAMES))
      })
      .optional(),
    questions: z
      .strictObject({
        allowPinning: z.boolean().optional(),
        categoryIntros: z.strictObject({ allowSkip: z.boolean().optional(), show: z.boolean().optional() }).optional(),
        interactiveInfo: z.strictObject({ enabled: z.boolean().optional() }).optional(),
        questionsIntro: z
          .strictObject({ allowCategorySelection: z.boolean().optional(), show: z.boolean().optional() })
          .optional(),
        showCategoryTags: z.boolean().optional(),
        showResultsLink: z.boolean().optional(),
        autoAdvance: z.boolean().optional(),
        /**
         * An invalid preview parses as absent, so the shipped `enabled: false` applies and the other `questions` members are kept. Its `contents` are plain strings for the same reason as `CardContentSchema`'s.
         */
        resultsPreview: tolerant(
          z.strictObject({
            enabled: z.boolean().optional(),
            entityType: z.enum(RESULTS_PREVIEW_ENTITY_TYPES).optional(),
            numResults: z.number().int().min(1).optional(),
            minimumAnswers: z.number().int().min(0).optional(),
            electionId: z.string().optional(),
            contents: z.array(z.string()).optional(),
            initiallyOpen: z.boolean().optional()
          })
        ),
        showQuestionNumber: z.boolean().optional(),
        showArgumentsInBasicInfo: z.boolean().optional()
      })
      .optional(),
    results: z
      .strictObject({
        cardContents: z
          .strictObject({
            candidate: z.array(CardContentSchema).optional(),
            organization: z.array(CardContentSchema).optional(),
            alliance: z.array(CardContentSchema).optional()
          })
          .optional(),
        sections: z.array(z.enum(RESULTS_SECTIONS)).min(1).optional(),
        showFeedbackPopup: z.number().optional(),
        showSurveyPopup: z.number().optional()
      })
      .optional(),
    elections: z
      .strictObject({
        disallowSelection: z.boolean().optional(),
        showElectionTags: z.boolean().optional(),
        startFromConstituencyGroup: z.string().optional(),
        /**
         * An invalid warning parses as absent, so no threshold is set and no warning is shown, and the other `elections` members are kept.
         */
        fewNominationsWarning: tolerant(
          z.strictObject({
            thresholds: z.partialRecord(z.enum(FEW_NOMINATIONS_ENTITY_TYPES), z.number().int().min(1)).optional(),
            showIn: z.array(z.enum(FEW_NOMINATIONS_PLACEMENTS)).optional()
          })
        )
      })
      .optional(),
    access: z
      .strictObject({
        contestantApp: z.boolean().optional(),
        underMaintenance: z.boolean().optional(),
        contestantEditing: z.enum(CONTESTANT_EDITING_VALUES).optional(),
        contestantSecondFactor: z.enum(CONTESTANT_SECOND_FACTOR_VALUES).optional()
      })
      .optional(),
    notifications: z
      .strictObject({
        contestantApp: StoredNotificationSchema.nullable().optional(),
        voterApp: StoredNotificationSchema.nullable().optional()
      })
      .optional(),
    contestantApp: z
      .strictObject({
        /**
         * An invalid value parses as absent, so both members take their shipped values and the served entity types beside them are kept.
         */
        questions: tolerant(z.strictObject({ hideVideo: z.boolean().optional(), hideHero: z.boolean().optional() })),
        /**
         * An invalid value parses as absent, so the shipped `hideElectionSymbol: false` applies and the served entity types beside it are kept.
         */
        nominations: tolerant(z.strictObject({ hideElectionSymbol: z.boolean().optional() })),
        servedEntityTypes: ServedEntityTypesSchema.optional()
      })
      .optional(),
    /**
     * `analytics` is a dynamic setting stored in this column, with four members:
     *
     * - `trackEvents` says whether usage events other than the identifier-free page-view count are collected; `trackingService.svelte.ts` reads it in its gate and `TermsOfUse.svelte` in its usage-data section.
     * - `enabled` switches the project's analytics off entirely when `false`; absent, it is on.
     * - `consentMode` and `visitIdMode` are the project's choice of the two modes; absent, the deployment's environment value applies.
     *
     * The analytics provider is server configuration and has no member here, so a stored row that names one fails this strict object at the path `analytics`. A refused member drops the whole `analytics` root under the provider's partial-preserve parse while its sibling settings survive, so the deployment's modes and the shipped tracking switch apply; a stored `enabled` that is neither `true` nor `null` still keeps the project's analytics off.
     */
    analytics: z
      .strictObject({
        trackEvents: z.boolean().optional(),
        enabled: z.boolean().optional(),
        consentMode: z.enum(CONSENT_MODES).optional(),
        visitIdMode: z.enum(VISIT_ID_MODES).optional()
      })
      .optional(),
    /**
     * `mail.senderName` is the display name the project's mail is sent under, checked by `isMailSenderName`. It is stored, answered to the mail functions by `account_access_mail_settings`, and set on the From header of every account mail, bulk mail and support notice of the project, with the deployment's one address; absent, the mail is sent from `SMTP_FROM` as written.
     */
    mail: z
      .strictObject({
        senderName: MailSenderNameSchema.optional()
      })
      .optional(),
    /**
     * `admin.email` is the project's published contact, which takes precedence over the static `admin.email`. Anyone who reads the project's settings can read it. A project admin's opt-in to support notifications never publishes their address, so this object has no member for one.
     */
    admin: z
      .strictObject({
        email: z.email().optional()
      })
      .optional(),
    /**
     * `privacy` holds the publisher's own facts for the privacy pages. The lengths bound what a page prints.
     */
    privacy: z
      .strictObject({
        controllerName: z.string().max(200).optional(),
        contactEmail: z.email().optional(),
        dataProtectionOfficer: z.string().max(200).optional(),
        supervisoryAuthority: z.string().max(200).optional(),
        supervisoryAuthorityUrl: z
          .url({ protocol: /^https?$/ })
          .max(2000)
          .optional(),
        processors: LocalizedStringSchema.optional(),
        aiProcessing: z.boolean().optional(),
        deleteContestantDataOn: z.iso.date().optional()
      })
      .optional(),
    /**
     * `ext` is the member a downstream deployment owns: any JSON object, whose inner keys are the downstream's own and are not checked. Upstream never reads or writes it. It is as public as the rest of the row (voters read it), so it never holds a secret. The write route is the one `DynamicSettings.ext` names. A value that is not an object fails at the path `ext`, and partial preserve drops `ext` alone.
     */
    ext: z.record(z.string(), z.json()).optional()
  });
}

/**
 * A test condition name: the token the usage relay admits in a batch envelope.
 */
const TestConditionNameSchema = z.string().regex(TEST_CONDITION_NAME_PATTERN);

/**
 * The stored form of one test condition's variant. It cannot name `testConditions`, and an invalid value of a tolerant member fails it.
 */
const StoredTestConditionVariantSchema = buildSettingsBaseSchema('fails');

/**
 * The stored `testConditions` map. A variant that fails {@link StoredTestConditionVariantSchema} becomes `undefined` and is dropped from the map.
 */
const StoredTestConditionsSchema = z
  .record(TestConditionNameSchema, StoredTestConditionVariantSchema.optional().catch(undefined))
  .transform((conditions) => {
    const kept: Record<string, z.output<typeof StoredTestConditionVariantSchema>> = {};
    for (const [name, variant] of Object.entries(conditions)) if (variant !== undefined) kept[name] = variant;
    return kept;
  });

/**
 * The stored shape of the `app_settings.settings` JSONB column: every member of {@link buildSettingsBaseSchema} and the deployment's `testConditions`. See that function's docblock for the rules.
 */
export const StoredSettingsSchema = buildSettingsBaseSchema('absent').extend({
  /**
   * Named setting variants a research deployment selects with `?testCondition=<name>`. A variant with an unknown key, an invalid value or a `testConditions` of its own drops only that condition; a name outside `TEST_CONDITION_NAME_PATTERN` or a map that is not an object drops the whole map, and the deployment has no conditions.
   */
  testConditions: StoredTestConditionsSchema.optional().catch(undefined)
});

/**
 * The stored shape of the `app_settings.settings` JSONB column. NOT a substitute for `DynamicSettings`, which is the application-side contract.
 */
export type StoredSettings = z.infer<typeof StoredSettingsSchema>;

/**
 * Name the stored settings a successful parse with {@link StoredSettingsSchema} dropped: the members and test conditions whose invalid value parses as absent. A failed parse reports its own issues and has none of these.
 * @param stored - The value that was parsed.
 * @param parsed - What the parse gave for it.
 * @returns The dotted path of each dropped member, such as `matching.questionWeights`. Lists are not descended into, and the retired `headerStyle`, which every parse discards, is not named.
 */
export function discardedSettingsPaths(stored: unknown, parsed: StoredSettings): Array<string> {
  return discardedPaths(stored, parsed);
}

/**
 * The dotted path of every member that is defined in `stored` and undefined in `parsed`, at any depth of plain objects.
 */
function discardedPaths(stored: unknown, parsed: unknown): Array<string> {
  if (!isPlainObject(stored) || !isPlainObject(parsed)) return [];
  return Object.entries(stored).flatMap(([key, value]) => {
    if (value === undefined || key === 'headerStyle') return [];
    if (parsed[key] === undefined) return [key];
    return discardedPaths(value, parsed[key]).map((path) => `${key}.${path}`);
  });
}
