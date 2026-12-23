import { z } from 'zod';
import { LocalizedStringSchema } from './localizedString.schema';
import { CONSENT_MODES, VISIT_ID_MODES } from '../../settings/analyticsSettings';
import {
  canonicalMembersOf,
  CONTESTANT_EDITING_VALUES,
  REGISTRATION_MODES
} from '../../settings/contestantAppSettings';
import {
  ORGANIZATION_MATCHING_METHODS,
  RESULTS_SECTIONS,
  SURVEY_PLACEMENTS
} from '../../settings/dynamicSettings.type';
import { MailSenderNameSchema } from '../../settings/mailSettings';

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
 *    The claim is load-bearing rather than decorative, so it is stated as a rule the schema is checked against: a required INNER member that is missing fails its whole top-level member, because the provider parses with `parseWithPartialPreserve`, which drops the top-level member a failed parse at any depth lies under and keeps the other members. One rejected value inside `contestantApp.servedEntityTypes`, for example, drops the whole stored `contestantApp` root, and the shipped default applies to all of it. `contestantApp.questions` is the exception: an invalid one parses as absent, so it never resets the served entity types beside it. Two members stay required. `survey.linkTemplate` is required because a survey without a link has nowhere to send the voter: a stored `survey` without one fails at `survey`, and partial preserve drops only that member. `CardContentSchema`'s `question` is not a settings field but the identifier of that union arm — optional there would make the arm match `{}`.
 *
 *    A member being optional does NOT mean an unknown member is tolerated; see the strictness note below. Optionality is about members this schema KNOWS and a writer may omit.
 * 2. **`notifications.*.title` and `.content` stay locale objects.** See {@link StoredNotificationSchema}.
 *
 * ## Strict at EVERY level
 *
 * Strictness is a PER-OBJECT setting in zod and does not descend. This column nests objects three deep, as at `settings` -> `notifications` -> `contestantApp`, and four deep at `settings` -> `contestantApp` -> `servedEntityTypes` -> `candidate` and where a `results.cardContents` list holds a question object, so a top-level-only strict schema would parse an unknown key at any inner level with SUCCESS and silently strip it. Every object in this schema is therefore its own `z.strictObject`. `storedSettings.schema.test.ts` holds an unknown-key rejection case for the top level and for `notifications`, `notifications.contestantApp`, `analytics`, `mail`, `admin`, `contestantApp`, `contestantApp.servedEntityTypes` and `contestantApp.servedEntityTypes.candidate`. The one deliberate exception is `ext`, a downstream's own object of arbitrary JSON, whose inner keys are open; an unknown key beside it at the top level is still refused.
 */
export const StoredSettingsSchema = z.strictObject({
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
      showHelp: z.boolean().optional()
    })
    .optional(),
  headerStyle: z
    .strictObject({
      dark: z.strictObject({ bgColor: z.string().optional(), overImgBgColor: z.string().optional() }).optional(),
      light: z.strictObject({ bgColor: z.string().optional(), overImgBgColor: z.string().optional() }).optional(),
      imgSize: z.string().optional(),
      imgPosition: z.string().optional()
    })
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
      organizationMatching: z.enum(ORGANIZATION_MATCHING_METHODS).optional()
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
      showResultsLink: z.boolean().optional()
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
      startFromConstituencyGroup: z.string().optional()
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
   * `ext` is the member a downstream deployment owns: any JSON object, whose inner keys are the downstream's own and are not checked. Upstream never reads or writes it. It is as public as the rest of the row (voters read it), so it never holds a secret. The write route is the one `DynamicSettings.ext` names. A value that is not an object fails at the path `ext`, and partial preserve drops `ext` alone.
   */
  ext: z.record(z.string(), z.json()).optional()
});

/**
 * The stored shape of the `app_settings.settings` JSONB column. NOT a substitute for `DynamicSettings`, which is the application-side contract.
 */
export type StoredSettings = z.infer<typeof StoredSettingsSchema>;
