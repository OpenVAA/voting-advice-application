import {
  ANSWER_EXPIRY_STARTS,
  ANSWER_SAVING_PROMPT_MODES,
  CONSENT_MODES,
  CONTESTANT_EDITING_VALUES,
  CONTESTANT_SECOND_FACTOR_VALUES,
  DISTANCE_METRIC_NAMES,
  dynamicSettings,
  FEW_NOMINATIONS_ENTITY_TYPES,
  FEW_NOMINATIONS_PLACEMENTS,
  getPath,
  ORGANIZATION_MATCHING_METHODS,
  PLAN_FEATURE_VALUES,
  PLAN_FEATURES,
  staticSettings,
  SURVEY_PLACEMENTS,
  VIDEO_START_MODES,
  VISIT_ID_MODES
} from '@openvaa/app-shared';
import type {
  EntityDetailsContent,
  GrantPermission,
  HeaderBackground,
  ParentEntityDetailsContent,
  PlanFeature,
  QuestionWeightPresetName,
  RESULTS_SECTIONS,
  ResultsPreviewContent
} from '@openvaa/app-shared';
import type { EventAttributes } from '#lib/analytics/events.schema.ts';
import type { TranslationKey } from '#types/index.ts';

/**
 * The settings the Admin App edits, in the groups its pages show them in. A field of the app settings names a path of the stored `app_settings.settings`; a field of the project names a column of `projects`. `settingsFields.test.ts` fails when a member of the stored settings has neither a field nor a reason in {@link SETTINGS_WITHOUT_FIELD}.
 */

/** What a setting holds, which decides its control and its check. */
export type SettingType =
  | 'boolean'
  /** On, off, or as the app decides when nothing is stored. The options are named `true` and `false`. */
  | 'autoBoolean'
  | 'number'
  | 'text'
  /** An http or https address. */
  | 'url'
  | 'email'
  /** A calendar day, `YYYY-MM-DD`. */
  | 'date'
  | 'senderName'
  | 'choice'
  | 'choiceList'
  | 'localized'
  /** The id of a constituency group. */
  | 'constituencyGroup'
  /** The id of an election. */
  | 'election'
  /** The contents of an entity card: some of the options, and questions with how their answer is shown. */
  | 'cardContents'
  /** The entity types the Contestant App serves, each with its registration modes. */
  | 'registration'
  /** The languages a project offers; none stored offers every one. */
  | 'locales'
  /** One of the languages the project offers. */
  | 'defaultLocale';

/** One setting. */
export type SettingField = {
  /** Where the setting is stored. */
  path: ReadonlyArray<string>;
  type: SettingType;
  label: TranslationKey;
  hint?: TranslationKey;
  /** The words of each value of a choice, a list or card contents, in the order the app takes them. */
  options?: Readonly<Record<string, TranslationKey>>;
  /** What a choice without a value means. A choice that has no such words always has a value. */
  unset?: TranslationKey;
  /** The least a number may be. */
  min?: number;
  required?: boolean;
  multiline?: boolean;
  maxLength?: number;
};

/** One page of settings. */
export type SettingsGroup = {
  id: EventAttributes<'adminSettings_saved'>['group'];
  /** Whether the fields are members of the stored app settings or columns of the project. */
  store: 'app' | 'project';
  permission: GrantPermission;
  title: TranslationKey;
  intro: TranslationKey;
  fields: ReadonlyArray<SettingField>;
};

/** The words of the kinds of entity. */
const ENTITY_WORDS = {
  candidate: 'adminApp.settings.options.candidates',
  organization: 'adminApp.settings.options.organizations',
  alliance: 'adminApp.settings.options.alliances'
} as const satisfies Record<(typeof RESULTS_SECTIONS)[number], TranslationKey>;

const CANDIDATE_TABS = {
  info: 'adminApp.settings.options.info',
  opinions: 'adminApp.settings.options.opinions'
} as const satisfies Record<EntityDetailsContent, TranslationKey>;

const ORGANIZATION_TABS = {
  info: 'adminApp.settings.options.info',
  children: 'adminApp.settings.options.members.organization',
  opinions: 'adminApp.settings.options.opinions'
} as const satisfies Record<EntityDetailsContent | ParentEntityDetailsContent, TranslationKey>;

const ALLIANCE_TABS = {
  ...ORGANIZATION_TABS,
  children: 'adminApp.settings.options.members.alliance'
} as const satisfies Record<EntityDetailsContent | ParentEntityDetailsContent, TranslationKey>;

const CANDIDATE_CARD = { submatches: 'adminApp.settings.options.submatches' } as const satisfies Record<
  string,
  TranslationKey
>;

const ORGANIZATION_CARD = {
  ...CANDIDATE_CARD,
  children: 'adminApp.settings.options.members.organization'
} as const satisfies Record<string, TranslationKey>;

const ALLIANCE_CARD = {
  ...CANDIDATE_CARD,
  children: 'adminApp.settings.options.members.alliance'
} as const satisfies Record<string, TranslationKey>;

/** The icons a notification can have, out of those the app draws. */
const NOTIFICATION_ICONS = {
  info: 'adminApp.settings.options.icons.info',
  warning: 'adminApp.settings.options.icons.warning',
  election: 'adminApp.settings.options.icons.election',
  calendar: 'adminApp.settings.options.icons.calendar'
} as const satisfies Record<string, TranslationKey>;

/** The message groups that hold the words of a vocabulary's values. */
type OptionGroup<TKey = TranslationKey> = TKey extends `adminApp.settings.options.${infer TGroup}.${string}`
  ? TGroup
  : never;

/** The words of every value of a vocabulary, under one message group. */
function wordsOf<TValue extends string>(
  values: ReadonlyArray<TValue>,
  group: OptionGroup
): Record<TValue, TranslationKey> {
  return Object.fromEntries(
    values.map((value) => [value, `adminApp.settings.options.${group}.${value}` as TranslationKey])
  ) as Record<TValue, TranslationKey>;
}

/** The path of a setting that has a label of its own. */
type FieldPath = TranslationKey extends infer TKey
  ? TKey extends `adminApp.settings.fields.${infer TPath}`
    ? TPath
    : never
  : never;

/** An app setting whose label is named by its path. */
function appField(path: FieldPath, type: SettingType, rest: Partial<SettingField> = {}): SettingField {
  return {
    path: path.split('.'),
    type,
    label: `adminApp.settings.fields.${path}`,
    ...rest
  };
}

/**
 * The features without which some of a group's stored settings have no effect.
 * @param group - The group.
 */
export function featuresOfGroup({ store, fields }: SettingsGroup): Array<PlanFeature> {
  if (store !== 'app') return [];
  return PLAN_FEATURES.filter((feature) =>
    PLAN_FEATURE_VALUES[feature].some(
      (value) =>
        value.column === 'settings' && fields.some(({ path }) => path.every((member, i) => member === value.path[i]))
    )
  );
}

/** What every group of app settings has in common. */
const APP_GROUP = { store: 'app', permission: 'project.edit_app_settings' } as const;

/** The fields of one app's notification. */
function notificationFields(app: 'voterApp' | 'contestantApp'): Array<SettingField> {
  return [
    appField(`notifications.${app}.show`, 'boolean'),
    appField(`notifications.${app}.title`, 'localized', { maxLength: 200 }),
    appField(`notifications.${app}.content`, 'localized', {
      hint: 'adminApp.settings.fields.notifications.contentHint',
      multiline: true,
      maxLength: 5000
    }),
    appField(`notifications.${app}.icon`, 'choice', {
      options: NOTIFICATION_ICONS,
      unset: 'adminApp.settings.options.icons.important'
    })
  ];
}

/** The base shades of the theme the header can have, told by how they stand out from the page. */
const HEADER_BACKGROUND_WORDS = {
  'base-100': 'adminApp.settings.options.background.page',
  'base-200': 'adminApp.settings.options.background.stronger',
  'base-300': 'adminApp.settings.options.background.strongest'
} as const satisfies Record<HeaderBackground, TranslationKey>;

/** The question weights an administrator can choose. A stored list of its own is written outside the Admin App. */
const QUESTION_WEIGHT_WORDS = {
  none: 'adminApp.settings.options.weights.none',
  'half-normal-double': 'adminApp.settings.options.weights.halfNormalDouble',
  'normal-double': 'adminApp.settings.options.weights.normalDouble'
} as const satisfies Record<'none' | QuestionWeightPresetName, TranslationKey>;

const PREVIEW_CONTENTS = { score: 'adminApp.settings.options.score' } as const satisfies Record<
  ResultsPreviewContent,
  TranslationKey
>;

/** The longest name of a controller. */
export const CONTROLLER_NAME_MAX_LENGTH = 200;

/** The groups, in the order they are listed. */
export const SETTINGS_GROUPS: ReadonlyArray<SettingsGroup> = [
  {
    id: 'project',
    store: 'project',
    permission: 'project.edit_project_settings',
    title: 'adminApp.settings.groups.project.title',
    intro: 'adminApp.settings.groups.project.intro',
    fields: [
      { path: ['name'], type: 'text', label: 'adminApp.settings.fields.project.name', required: true, maxLength: 200 },
      {
        path: ['open_for_voters'],
        type: 'boolean',
        label: 'adminApp.settings.fields.project.open',
        hint: 'adminApp.settings.fields.project.openHint'
      }
    ]
  },
  {
    id: 'languages',
    store: 'project',
    permission: 'project.edit_project_settings',
    title: 'adminApp.settings.groups.languages.title',
    intro: 'adminApp.settings.groups.languages.intro',
    fields: [
      { path: ['locales'], type: 'locales', label: 'adminApp.settings.fields.project.locales', required: true },
      {
        path: ['default_locale'],
        type: 'defaultLocale',
        label: 'adminApp.settings.fields.project.defaultLocale',
        hint: 'adminApp.settings.fields.project.defaultLocaleHint',
        required: true
      }
    ]
  },
  {
    id: 'contact',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.contact.title',
    intro: 'adminApp.settings.groups.contact.intro',
    fields: [
      appField('admin.email', 'email', { hint: 'adminApp.settings.fields.admin.emailHint' }),
      appField('mail.senderName', 'senderName', { hint: 'adminApp.settings.fields.mail.senderNameHint' })
    ]
  },
  {
    id: 'privacy',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.privacy.title',
    intro: 'adminApp.settings.groups.privacy.intro',
    fields: [
      appField('privacy.controllerName', 'text', {
        hint: 'adminApp.settings.fields.privacy.controllerNameHint',
        maxLength: CONTROLLER_NAME_MAX_LENGTH
      }),
      appField('privacy.contactEmail', 'email', { hint: 'adminApp.settings.fields.privacy.contactEmailHint' }),
      appField('privacy.dataProtectionOfficer', 'text', { maxLength: 200 }),
      appField('privacy.supervisoryAuthority', 'text', {
        hint: 'adminApp.settings.fields.privacy.supervisoryAuthorityHint',
        maxLength: 200
      }),
      appField('privacy.supervisoryAuthorityUrl', 'url', { maxLength: 2000 }),
      appField('privacy.processors', 'localized', {
        hint: 'adminApp.settings.fields.privacy.processorsHint',
        multiline: true,
        maxLength: 5000
      }),
      appField('privacy.aiProcessing', 'boolean', { hint: 'adminApp.settings.fields.privacy.aiProcessingHint' }),
      appField('privacy.deleteContestantDataOn', 'date', {
        hint: 'adminApp.settings.fields.privacy.deleteContestantDataOnHint'
      })
    ]
  },
  {
    id: 'access',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.access.title',
    intro: 'adminApp.settings.groups.access.intro',
    fields: [
      appField('access.underMaintenance', 'boolean', { hint: 'adminApp.settings.fields.access.underMaintenanceHint' }),
      appField('access.contestantApp', 'boolean', { hint: 'adminApp.settings.fields.access.contestantAppHint' }),
      appField('access.contestantEditing', 'choice', { options: wordsOf(CONTESTANT_EDITING_VALUES, 'editing') }),
      appField('access.contestantSecondFactor', 'choice', {
        // `optional` is not offered: the Contestant App has no screen where a user without a factor sets one up by choice.
        options: wordsOf(
          CONTESTANT_SECOND_FACTOR_VALUES.filter((value) => value !== 'optional'),
          'secondFactor'
        ),
        hint: 'adminApp.settings.fields.access.contestantSecondFactorHint'
      }),
      appField('contestantApp.servedEntityTypes', 'registration', {
        hint: 'adminApp.settings.fields.contestantApp.servedEntityTypesHint'
      }),
      {
        path: ['contestantApp', 'questions', 'hideVideo'],
        type: 'boolean',
        label: 'adminApp.settings.fields.contestantApp.hideVideo'
      },
      {
        path: ['contestantApp', 'questions', 'hideHero'],
        type: 'boolean',
        label: 'adminApp.settings.fields.contestantApp.hideHero'
      },
      {
        path: ['contestantApp', 'nominations', 'hideElectionSymbol'],
        type: 'boolean',
        label: 'adminApp.settings.fields.contestantApp.hideElectionSymbol',
        hint: 'adminApp.settings.fields.contestantApp.hideElectionSymbolHint'
      }
    ]
  },
  {
    id: 'questions',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.questions.title',
    intro: 'adminApp.settings.groups.questions.intro',
    fields: [
      appField('elections.disallowSelection', 'boolean', {
        hint: 'adminApp.settings.fields.elections.disallowSelectionHint'
      }),
      appField('elections.startFromConstituencyGroup', 'constituencyGroup', {
        hint: 'adminApp.settings.fields.elections.startFromConstituencyGroupHint'
      }),
      appField('elections.showElectionTags', 'boolean'),
      ...FEW_NOMINATIONS_ENTITY_TYPES.map((type): SettingField => ({
        path: ['elections', 'fewNominationsWarning', 'thresholds', type],
        type: 'number',
        min: 1,
        label: `adminApp.settings.fields.elections.fewNominationsWarning.${type}`,
        hint: 'adminApp.settings.fields.elections.fewNominationsWarning.hint'
      })),
      appField('elections.fewNominationsWarning.showIn', 'choiceList', {
        options: wordsOf(FEW_NOMINATIONS_PLACEMENTS, 'fewPlacement')
      }),
      appField('questions.questionsIntro.show', 'boolean'),
      appField('questions.questionsIntro.allowCategorySelection', 'boolean', {
        hint: 'adminApp.settings.fields.questions.questionsIntro.allowCategorySelectionHint'
      }),
      appField('questions.categoryIntros.show', 'boolean'),
      appField('questions.categoryIntros.allowSkip', 'boolean'),
      {
        path: ['questions', 'interactiveInfo', 'enabled'],
        type: 'boolean',
        label: 'adminApp.settings.fields.questions.interactiveInfo'
      },
      appField('questions.showCategoryTags', 'boolean'),
      appField('questions.showResultsLink', 'boolean'),
      appField('questions.showQuestionNumber', 'boolean'),
      appField('questions.showArgumentsInBasicInfo', 'boolean'),
      appField('questions.autoAdvance', 'autoBoolean', {
        options: {
          true: 'adminApp.settings.options.autoAdvance.on',
          false: 'adminApp.settings.options.autoAdvance.off'
        },
        unset: 'adminApp.settings.options.autoAdvance.auto'
      }),
      appField('questions.resultsPreview.enabled', 'boolean', {
        hint: 'adminApp.settings.fields.questions.resultsPreview.enabledHint'
      }),
      appField('questions.resultsPreview.entityType', 'choice', {
        options: { candidate: ENTITY_WORDS.candidate, organization: ENTITY_WORDS.organization }
      }),
      appField('questions.resultsPreview.numResults', 'number', {
        min: 1,
        hint: 'adminApp.settings.fields.questions.resultsPreview.numResultsHint'
      }),
      appField('questions.resultsPreview.minimumAnswers', 'number', {
        min: 0,
        hint: 'adminApp.settings.fields.questions.resultsPreview.minimumAnswersHint'
      }),
      appField('questions.resultsPreview.electionId', 'election', {
        hint: 'adminApp.settings.fields.questions.resultsPreview.electionIdHint'
      }),
      appField('questions.resultsPreview.contents', 'choiceList', { options: PREVIEW_CONTENTS }),
      appField('questions.resultsPreview.initiallyOpen', 'boolean')
    ]
  },
  {
    id: 'answer-saving',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.answerSaving.title',
    intro: 'adminApp.settings.groups.answerSaving.intro',
    fields: [
      appField('answerSaving.prompt', 'choice', { options: wordsOf(ANSWER_SAVING_PROMPT_MODES, 'answerSaving') }),
      appField('answerSaving.saveByDefault', 'boolean', {
        hint: 'adminApp.settings.fields.answerSaving.saveByDefaultHint'
      }),
      appField('answerSaving.expireFrom', 'choice', {
        options: wordsOf(ANSWER_EXPIRY_STARTS, 'answerExpiry'),
        hint: 'adminApp.settings.fields.answerSaving.expireFromHint'
      }),
      appField('answerSaving.expireAfterDays', 'number', {
        hint: 'adminApp.settings.fields.answerSaving.expireAfterDaysHint'
      })
    ]
  },
  {
    id: 'matching',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.matching.title',
    intro: 'adminApp.settings.groups.matching.intro',
    fields: [
      appField('matching.minimumAnswers', 'number', {
        min: 1,
        hint: 'adminApp.settings.fields.matching.minimumAnswersHint'
      }),
      appField('matching.organizationMatching', 'choice', {
        options: wordsOf(ORGANIZATION_MATCHING_METHODS, 'matching')
      }),
      appField('matching.distanceMetric', 'choice', { options: wordsOf(DISTANCE_METRIC_NAMES, 'distance') }),
      appField('matching.questionWeights', 'choice', { options: QUESTION_WEIGHT_WORDS }),
      appField('entities.hideIfMissingAnswers.candidate', 'boolean'),
      appField('entities.hideIfMissingAnswers.organization', 'boolean')
    ]
  },
  {
    id: 'results',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.results.title',
    intro: 'adminApp.settings.groups.results.intro',
    fields: [
      appField('results.sections', 'choiceList', { required: true, options: ENTITY_WORDS }),
      appField('results.cardContents.candidate', 'cardContents', { options: CANDIDATE_CARD }),
      appField('results.cardContents.organization', 'cardContents', { options: ORGANIZATION_CARD }),
      appField('results.cardContents.alliance', 'cardContents', { options: ALLIANCE_CARD }),
      appField('results.showFeedbackPopup', 'number', { min: 0, hint: 'adminApp.settings.fields.results.popupHint' }),
      appField('entities.showAllNominations', 'boolean')
    ]
  },
  {
    id: 'voter-tools',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.voterTools.title',
    intro: 'adminApp.settings.groups.voterTools.intro',
    fields: [
      appField('answerEditing.inResults', 'boolean', { hint: 'adminApp.settings.fields.answerEditing.inResultsHint' }),
      appField('answerEditing.showResultsPreview', 'boolean', {
        hint: 'adminApp.settings.fields.answerEditing.showResultsPreviewHint'
      }),
      appField('answerEditing.inEntityDetails', 'boolean', {
        hint: 'adminApp.settings.fields.answerEditing.inEntityDetailsHint'
      }),
      appField('answerEditing.inComparison', 'boolean', {
        hint: 'adminApp.settings.fields.answerEditing.inComparisonHint'
      }),
      appField('bookmarks.enabled', 'boolean', { hint: 'adminApp.settings.fields.bookmarks.enabledHint' }),
      appField('bookmarks.comparison', 'boolean', { hint: 'adminApp.settings.fields.bookmarks.comparisonHint' }),
      appField('questions.allowPinning', 'boolean', { hint: 'adminApp.settings.fields.questions.allowPinningHint' })
    ]
  },
  {
    id: 'entity-details',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.entityDetails.title',
    intro: 'adminApp.settings.groups.entityDetails.intro',
    fields: [
      appField('entityDetails.contents.candidate', 'choiceList', { required: true, options: CANDIDATE_TABS }),
      appField('entityDetails.contents.organization', 'choiceList', { required: true, options: ORGANIZATION_TABS }),
      appField('entityDetails.contents.alliance', 'choiceList', { required: true, options: ALLIANCE_TABS }),
      appField('entityDetails.showMissingElectionSymbol.candidate', 'boolean'),
      appField('entityDetails.showMissingElectionSymbol.organization', 'boolean'),
      appField('entityDetails.showMissingAnswers.candidate', 'boolean'),
      appField('entityDetails.showMissingAnswers.organization', 'boolean')
    ]
  },
  {
    id: 'pages',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.pages.title',
    intro: 'adminApp.settings.groups.pages.intro',
    fields: [
      appField('frontPage.showSteps', 'boolean'),
      appField('frontPage.skipIntro', 'boolean'),
      appField('intro.showSteps', 'boolean'),
      appField('about.showOrganizationMatching', 'boolean'),
      appField('about.showSource', 'boolean'),
      appField('info.showElectionDate', 'boolean'),
      appField('video.waitingLoop', 'boolean'),
      appField('video.startMode', 'choice', { options: wordsOf(VIDEO_START_MODES, 'startMode') })
    ]
  },
  {
    id: 'header',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.header.title',
    intro: 'adminApp.settings.groups.header.intro',
    fields: [
      appField('header.showFeedback', 'boolean'),
      appField('header.showHelp', 'boolean'),
      appField('header.showShare', 'boolean'),
      appField('header.background', 'choice', { options: HEADER_BACKGROUND_WORDS }),
      appField('footer.showCredit', 'boolean')
    ]
  },
  {
    id: 'notifications',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.notifications.title',
    intro: 'adminApp.settings.groups.notifications.intro',
    fields: [...notificationFields('voterApp'), ...notificationFields('contestantApp')]
  },
  {
    id: 'survey',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.survey.title',
    intro: 'adminApp.settings.groups.survey.intro',
    fields: [
      appField('survey.linkTemplate', 'url', {
        hint: 'adminApp.settings.fields.survey.linkTemplateHint',
        maxLength: 2000
      }),
      appField('survey.showIn', 'choiceList', { options: wordsOf(SURVEY_PLACEMENTS, 'placement') }),
      appField('results.showSurveyPopup', 'number', { min: 0, hint: 'adminApp.settings.fields.results.popupHint' })
    ]
  },
  {
    id: 'analytics',
    ...APP_GROUP,
    title: 'adminApp.settings.groups.analytics.title',
    intro: 'adminApp.settings.groups.analytics.intro',
    fields: [
      appField('analytics.enabled', 'boolean', { hint: 'adminApp.settings.fields.analytics.enabledHint' }),
      appField('analytics.trackEvents', 'boolean', { hint: 'adminApp.settings.fields.analytics.trackEventsHint' }),
      appField('analytics.consentMode', 'choice', {
        hint: 'adminApp.settings.fields.analytics.consentModeHint',
        options: wordsOf(CONSENT_MODES, 'consent'),
        unset: 'adminApp.settings.options.deployment'
      }),
      appField('analytics.visitIdMode', 'choice', {
        options: wordsOf(VISIT_ID_MODES, 'visitId'),
        unset: 'adminApp.settings.options.deployment'
      })
    ]
  }
];

/** The members of the stored settings that no page edits, each with why. */
export const SETTINGS_WITHOUT_FIELD: Readonly<Record<string, string>> = {
  ext: 'A downstream deployment alone defines and writes its own settings.',
  headerStyle: 'Older rows may still hold it, and the app ignores it.',
  testConditions:
    'A research deployment writes its variants together with its links; each is a set of settings of its own.'
};

/** A field's name in a form, a reply and an error. */
export function keyOf({ path }: Pick<SettingField, 'path'>): string {
  return path.join('.');
}

/** The group a page's address names. */
export function groupOf(id: string): SettingsGroup | undefined {
  return SETTINGS_GROUPS.find((group) => group.id === id);
}

/**
 * Whether a user holds a group's permission.
 * @param group - The group.
 * @param permissions - The user's permissions on the project; an unread list leaves it to the database.
 */
export function mayEditGroup(
  { permission }: SettingsGroup,
  permissions: ReadonlyArray<GrantPermission> | null | undefined
): boolean {
  return !permissions || permissions.includes(permission);
}

/** Every field of the app settings. */
export const APP_SETTING_FIELDS: ReadonlyArray<SettingField> = SETTINGS_GROUPS.filter(
  ({ store }) => store === 'app'
).flatMap(({ fields }) => fields);

/** The value an app setting has while none is stored; undefined for none. */
export function defaultOf({ path, type }: Pick<SettingField, 'path' | 'type'>): unknown {
  const value = getPath({ ...dynamicSettings, admin: { email: staticSettings.admin.email } }, path) ?? undefined;
  return type === 'boolean' ? value === true : value;
}
