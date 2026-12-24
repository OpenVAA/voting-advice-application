import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';
import {
  canonicalMembersOf,
  CONTESTANT_EDITING_VALUES,
  REGISTRATION_MODES
} from '../../settings/contestantAppSettings';
import {
  DISTANCE_METRIC_NAMES,
  ORGANIZATION_MATCHING_METHODS,
  RESULTS_SECTIONS,
  SURVEY_PLACEMENTS
} from '../../settings/dynamicSettings.type';
import { FEW_NOMINATIONS_PLACEMENTS } from '../../settings/fewNominationsWarning';
import { HEADER_BACKGROUNDS } from '../../settings/headerSettings';
import { QuestionWeightsSettingSchema } from '../../settings/questionWeights';
import { RESULTS_PREVIEW_ENTITY_TYPES } from '../../settings/resultsPreview';
import { TEST_CONDITION_NAME_PATTERN } from '../../settings/testConditions';
import { VIDEO_START_MODES } from '../../settings/videoSettings';

/**
 * The stored form of `NotificationData`.
 *
 * `title` and `content` are LOCALE OBJECTS here. The declared `NotificationData` in `../../settings/dynamicSettings.type` types them as `LocalizedString` too, so the schema and the type agree on the STORED side; the divergence is on the OUTPUT side, where `SupabaseDataProvider._getAppSettings` replaces both with a plain string resolved for the active locale before returning. A reader who mistakes the provider's return value for `Partial<DynamicSettings>` will get these two fields wrong in the other direction.
 *
 * `title` and `content` are OPTIONAL here while `NotificationData` declares them required, and that is the schema's third deliberate divergence from the application type rather than an oversight. A notification that is switched OFF is stored as `{ "show": false }` and carries no copy at all — the shape 23 of the `@openvaa/dev-seed` perm templates write through `MINIMAL_BASE_APP_SETTINGS`, and the shape any operator produces by disabling a notification without also authoring text for it. Requiring the two fields would make that ordinary value fail the parse, and because `SupabaseDataProvider._getAppSettings` degrades a failed parse to `{}` rather than throwing, ONE absent notification title would silently discard EVERY OTHER SETTING in the column — `questions.questionsIntro.show`, `matching.minimumAnswers` and the rest — leaving the app running on shipped defaults with no user-visible signal. Measured, not reasoned: with the fields required, `perm-1e1cg1co` lands on the category-selection page instead of the first question, and the degradation record names the four paths. That record is logged at the `error` level, because a JSONB column that does not match its schema is a data defect a production operator has to act on; the `warn` tier is deliberately empty tree-wide. `getLocalized` already accepts `null | undefined` and returns `null`, so the provider's localisation pass needs no guard beyond the one it has.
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
  .refine((served) => Object.keys(served).length > 0, { message: 'At least one entity type must be served' });

/**
 * The stored shape of the `app_settings.settings` JSONB column.
 *
 * ## Stored, not application
 *
 * The APPLICATION type is `DynamicSettings` (`../../settings/dynamicSettings.type`), which stays hand-written because it is the published contract; this schema describes the STORED variant of it and is deliberately NOT the source of that type. The two differ in exactly two ways:
 *
 * 1. **Every field is optional here.** The column is `NOT NULL DEFAULT '{}'::jsonb` (`apps/supabase/supabase/schema/106-app-settings.sql`), and `SupabaseDataProvider._getAppSettings` reads the row with `maybeSingle`, so `{}` MUST parse. The provider merges the parsed value over the shipped `dynamicSettings` defaults, which is where the required members come from.
 *
 *    The claim is load-bearing rather than decorative, so it is stated as a rule the schema is checked against: a required INNER member that is missing fails its whole top-level member, because the provider parses with `parseWithPartialPreserve`, which drops the top-level member a failed parse at any depth lies under and keeps the other members. One rejected value inside `contestantApp.servedEntityTypes`, for example, drops the whole stored `contestantApp` root, and the shipped default applies to all of it. `contestantApp.questions`, `matching.questionWeights`, `matching.distanceMetric`, `questions.resultsPreview`, `elections.fewNominationsWarning` and `testConditions` are the exceptions: an invalid one parses as absent, so it never resets the served entity types, the other `matching` members such as `matching.minimumAnswers`, the other `questions` members, or the other `elections` members, beside it. An absent `matching.questionWeights` offers no weights, an absent `matching.distanceMetric` matches with the shipped Manhattan metric, an absent `questions.resultsPreview` takes the shipped `enabled: false`, and an absent `elections.fewNominationsWarning` sets no threshold and so shows no warning. `testConditions` is caught per condition as well: a variant is validated by the same strict schema without the `testConditions` member, so a variant with an unknown key, a failing inner member or a `testConditions` of its own drops only that condition, while a name outside `TEST_CONDITION_NAME_PATTERN` or a map that is not an object drops the whole map; absent, the deployment has no conditions. Its `contents` are plain strings for the same reason as `CardContentSchema`'s. Two members stay required. `survey.linkTemplate` is required because a survey without a link has nowhere to send the voter: a stored `survey` without one fails at `survey`, and partial preserve drops only that member. `CardContentSchema`'s `question` is not a settings field but the identifier of that union arm — optional there would make the arm match `{}`.
 *
 *    A member being optional does NOT mean an unknown member is tolerated; see the strictness note below. Optionality is about members this schema KNOWS and a writer may omit.
 * 2. **`notifications.*.title` and `.content` stay locale objects.** See {@link StoredNotificationSchema}.
 *
 * ## Strict at EVERY level
 *
 * Strictness is a PER-OBJECT setting in zod and does not descend. This column nests objects three deep, as at `settings` -> `notifications` -> `contestantApp`, and four deep at `settings` -> `contestantApp` -> `servedEntityTypes` -> `candidate` and where a `results.cardContents` list holds a question object, so a top-level-only strict schema would parse an unknown key at any inner level with SUCCESS and silently strip it. Every object in this schema is therefore its own `z.strictObject`. `storedSettings.schema.test.ts` holds an unknown-key rejection case for the top level and for `notifications`, `notifications.contestantApp`, `analytics`, `contestantApp`, `contestantApp.servedEntityTypes`, `contestantApp.servedEntityTypes.candidate`, `video`, `frontPage`, `about`, `info` and `intro`.
 */
const StoredSettingsBaseSchema = z.strictObject({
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
      background: z.enum(HEADER_BACKGROUNDS).optional().catch(undefined)
    })
    .optional(),
  video: z
    .strictObject({
      waitingLoop: z.boolean().optional(),
      startMode: z.enum(VIDEO_START_MODES).optional().catch(undefined)
    })
    .optional(),
  frontPage: z
    .strictObject({
      showSteps: z.boolean().optional(),
      skipIntro: z.boolean().optional()
    })
    .optional(),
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
      questionWeights: QuestionWeightsSettingSchema.optional().catch(undefined),
      distanceMetric: z.enum(DISTANCE_METRIC_NAMES).optional().catch(undefined)
    })
    .optional(),
  questions: z
    .strictObject({
      categoryIntros: z.strictObject({ allowSkip: z.boolean().optional(), show: z.boolean().optional() }).optional(),
      interactiveInfo: z.strictObject({ enabled: z.boolean().optional() }).optional(),
      questionsIntro: z
        .strictObject({ allowCategorySelection: z.boolean().optional(), show: z.boolean().optional() })
        .optional(),
      showCategoryTags: z.boolean().optional(),
      showResultsLink: z.boolean().optional(),
      autoAdvance: z.boolean().optional(),
      resultsPreview: z
        .strictObject({
          enabled: z.boolean().optional(),
          entityType: z.enum(RESULTS_PREVIEW_ENTITY_TYPES).optional(),
          numResults: z.number().int().min(1).optional(),
          minimumAnswers: z.number().int().min(0).optional(),
          contents: z.array(z.string()).optional(),
          initiallyOpen: z.boolean().optional()
        })
        .optional()
        .catch(undefined),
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
      fewNominationsWarning: z
        .strictObject({
          thresholds: z
            .strictObject({
              candidate: z.number().int().min(1).optional(),
              organization: z.number().int().min(1).optional()
            })
            .optional(),
          showIn: z.array(z.enum(FEW_NOMINATIONS_PLACEMENTS)).optional()
        })
        .optional()
        .catch(undefined)
    })
    .optional(),
  access: z
    .strictObject({
      contestantApp: z.boolean().optional(),
      underMaintenance: z.boolean().optional(),
      contestantEditing: z.enum(CONTESTANT_EDITING_VALUES).optional()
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
      questions: z
        .strictObject({ hideVideo: z.boolean().optional(), hideHero: z.boolean().optional() })
        .optional()
        .catch(undefined),
      servedEntityTypes: ServedEntityTypesSchema.optional()
    })
    .optional(),
  /**
   * `analytics` is a dynamic setting stored in this column. Its one member, `trackEvents`, says whether usage events other than the identifier-free page-view count are collected; `trackingService.svelte.ts` reads it in its gate and `TermsOfUse.svelte` in its usage-data section. The analytics provider is server configuration and has no member here, so a stored row that names one fails this strict object at the path `analytics`, and the provider's partial-preserve parse drops the whole `analytics` member and keeps the sibling settings.
   */
  analytics: z
    .strictObject({
      trackEvents: z.boolean().optional()
    })
    .optional()
});

/**
 * A test condition name: the token the usage relay admits in a batch envelope.
 */
const TestConditionNameSchema = z.string().regex(TEST_CONDITION_NAME_PATTERN);

/**
 * The stored `testConditions` map. Each variant is parsed by {@link StoredSettingsBaseSchema}, so it cannot name `testConditions`; a failing variant becomes `undefined` and is dropped from the map.
 */
const StoredTestConditionsSchema = z
  .record(TestConditionNameSchema, StoredSettingsBaseSchema.optional().catch(undefined))
  .transform((conditions) => {
    const kept: Record<string, z.output<typeof StoredSettingsBaseSchema>> = {};
    for (const [name, variant] of Object.entries(conditions)) if (variant !== undefined) kept[name] = variant;
    return kept;
  });

/**
 * The stored shape of the `app_settings.settings` JSONB column: every member of {@link StoredSettingsBaseSchema} and the deployment's `testConditions`. See the base schema's docblock for the rules.
 */
export const StoredSettingsSchema = StoredSettingsBaseSchema.extend({
  /**
   * Named setting variants a research deployment selects with `?testCondition=<name>`. An invalid variant drops only itself; an invalid name or a map that is not an object drops the whole map.
   */
  testConditions: StoredTestConditionsSchema.optional().catch(undefined)
});

/**
 * The stored shape of the `app_settings.settings` JSONB column. NOT a substitute for `DynamicSettings`, which is the application-side contract.
 */
export type StoredSettings = z.infer<typeof StoredSettingsSchema>;
