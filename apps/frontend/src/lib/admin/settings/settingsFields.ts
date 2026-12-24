import {
  CONSENT_MODES,
  CONTESTANT_EDITING_VALUES,
  dynamicSettings,
  ORGANIZATION_MATCHING_METHODS,
  staticSettings,
  SURVEY_PLACEMENTS,
  VISIT_ID_MODES
} from '@openvaa/app-shared';
import type { GrantPermission, RESULTS_SECTIONS } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';

/**
 * The settings the Admin App edits, in the groups its pages show them in. A field of the app settings names a path of the stored `app_settings.settings`; a field of the project names a column of `projects`. `settingsFields.test.ts` fails when a member of the stored settings has neither a field nor a reason in {@link SETTINGS_WITHOUT_FIELD}.
 */

/** What a setting holds, which decides its control and its check. */
export type SettingKind =
  | 'boolean'
  | 'number'
  | 'text'
  | 'css'
  /** An http or https address. */
  | 'url'
  | 'email'
  | 'senderName'
  | 'choice'
  | 'list'
  | 'localized'
  /** The id of a constituency group. */
  | 'constituencyGroup'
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
  kind: SettingKind;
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
  id: string;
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
} as const satisfies Record<string, TranslationKey>;

const ORGANIZATION_TABS = {
  info: 'adminApp.settings.options.info',
  children: 'adminApp.settings.options.members.organization',
  opinions: 'adminApp.settings.options.opinions'
} as const satisfies Record<string, TranslationKey>;

const ALLIANCE_TABS = {
  ...ORGANIZATION_TABS,
  children: 'adminApp.settings.options.members.alliance'
} as const satisfies Record<string, TranslationKey>;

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

/** The words of every value of a vocabulary, under one message group. */
function wordsOf<TValue extends string>(
  values: ReadonlyArray<TValue>,
  group: 'editing' | 'matching' | 'placement' | 'consent' | 'visitId'
): Record<TValue, TranslationKey> {
  return Object.fromEntries(
    values.map((value) => [value, `adminApp.settings.options.${group}.${value}` as TranslationKey])
  ) as Record<TValue, TranslationKey>;
}

/** The fields of one app's notification. */
function notificationFields(app: 'voterApp' | 'contestantApp'): Array<SettingField> {
  return [
    {
      path: ['notifications', app, 'show'],
      kind: 'boolean',
      label: `adminApp.settings.fields.notifications.${app}.show`
    },
    {
      path: ['notifications', app, 'title'],
      kind: 'localized',
      label: `adminApp.settings.fields.notifications.${app}.title`,
      maxLength: 200
    },
    {
      path: ['notifications', app, 'content'],
      kind: 'localized',
      label: `adminApp.settings.fields.notifications.${app}.content`,
      hint: 'adminApp.settings.fields.notifications.contentHint',
      multiline: true,
      maxLength: 5000
    },
    {
      path: ['notifications', app, 'icon'],
      kind: 'choice',
      label: `adminApp.settings.fields.notifications.${app}.icon`,
      options: NOTIFICATION_ICONS,
      unset: 'adminApp.settings.options.icons.important'
    }
  ];
}

/** The two background colours of the header in one mode. */
function headerColors(mode: 'light' | 'dark'): Array<SettingField> {
  return [
    {
      path: ['headerStyle', mode, 'bgColor'],
      kind: 'css',
      label: `adminApp.settings.fields.headerStyle.${mode}.bgColor`,
      hint: 'adminApp.settings.fields.headerStyle.colorHint'
    },
    {
      path: ['headerStyle', mode, 'overImgBgColor'],
      kind: 'css',
      label: `adminApp.settings.fields.headerStyle.${mode}.overImgBgColor`
    }
  ];
}

/** The groups, in the order they are listed. */
export const SETTINGS_GROUPS: ReadonlyArray<SettingsGroup> = [
  {
    id: 'project',
    store: 'project',
    permission: 'project.edit_project_settings',
    title: 'adminApp.settings.groups.project.title',
    intro: 'adminApp.settings.groups.project.intro',
    fields: [
      { path: ['name'], kind: 'text', label: 'adminApp.settings.fields.project.name', required: true, maxLength: 200 },
      {
        path: ['open_for_voters'],
        kind: 'boolean',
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
      { path: ['locales'], kind: 'locales', label: 'adminApp.settings.fields.project.locales', required: true },
      {
        path: ['default_locale'],
        kind: 'defaultLocale',
        label: 'adminApp.settings.fields.project.defaultLocale',
        hint: 'adminApp.settings.fields.project.defaultLocaleHint',
        required: true
      }
    ]
  },
  {
    id: 'contact',
    store: 'app',
    permission: 'project.edit_app_settings',
    title: 'adminApp.settings.groups.contact.title',
    intro: 'adminApp.settings.groups.contact.intro',
    fields: [
      {
        path: ['admin', 'email'],
        kind: 'email',
        label: 'adminApp.settings.fields.admin.email',
        hint: 'adminApp.settings.fields.admin.emailHint'
      },
      {
        path: ['mail', 'senderName'],
        kind: 'senderName',
        label: 'adminApp.settings.fields.mail.senderName',
        hint: 'adminApp.settings.fields.mail.senderNameHint'
      }
    ]
  },
  {
    id: 'access',
    store: 'app',
    permission: 'project.edit_app_settings',
    title: 'adminApp.settings.groups.access.title',
    intro: 'adminApp.settings.groups.access.intro',
    fields: [
      {
        path: ['access', 'underMaintenance'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.access.underMaintenance',
        hint: 'adminApp.settings.fields.access.underMaintenanceHint'
      },
      {
        path: ['access', 'contestantApp'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.access.contestantApp',
        hint: 'adminApp.settings.fields.access.contestantAppHint'
      },
      {
        path: ['access', 'contestantEditing'],
        kind: 'choice',
        label: 'adminApp.settings.fields.access.contestantEditing',
        options: wordsOf(CONTESTANT_EDITING_VALUES, 'editing')
      },
      {
        path: ['contestantApp', 'servedEntityTypes'],
        kind: 'registration',
        label: 'adminApp.settings.fields.contestantApp.servedEntityTypes',
        hint: 'adminApp.settings.fields.contestantApp.servedEntityTypesHint'
      },
      {
        path: ['contestantApp', 'questions', 'hideVideo'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.contestantApp.hideVideo'
      },
      {
        path: ['contestantApp', 'questions', 'hideHero'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.contestantApp.hideHero'
      }
    ]
  },
  {
    id: 'questions',
    store: 'app',
    permission: 'project.edit_app_settings',
    title: 'adminApp.settings.groups.questions.title',
    intro: 'adminApp.settings.groups.questions.intro',
    fields: [
      {
        path: ['elections', 'disallowSelection'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.elections.disallowSelection',
        hint: 'adminApp.settings.fields.elections.disallowSelectionHint'
      },
      {
        path: ['elections', 'startFromConstituencyGroup'],
        kind: 'constituencyGroup',
        label: 'adminApp.settings.fields.elections.startFromConstituencyGroup',
        hint: 'adminApp.settings.fields.elections.startFromConstituencyGroupHint'
      },
      {
        path: ['elections', 'showElectionTags'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.elections.showElectionTags'
      },
      {
        path: ['questions', 'questionsIntro', 'show'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.questions.questionsIntro.show'
      },
      {
        path: ['questions', 'questionsIntro', 'allowCategorySelection'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.questions.questionsIntro.allowCategorySelection',
        hint: 'adminApp.settings.fields.questions.questionsIntro.allowCategorySelectionHint'
      },
      {
        path: ['questions', 'categoryIntros', 'show'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.questions.categoryIntros.show'
      },
      {
        path: ['questions', 'categoryIntros', 'allowSkip'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.questions.categoryIntros.allowSkip'
      },
      {
        path: ['questions', 'interactiveInfo', 'enabled'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.questions.interactiveInfo'
      },
      {
        path: ['questions', 'showCategoryTags'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.questions.showCategoryTags'
      },
      {
        path: ['questions', 'showResultsLink'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.questions.showResultsLink'
      }
    ]
  },
  {
    id: 'matching',
    store: 'app',
    permission: 'project.edit_app_settings',
    title: 'adminApp.settings.groups.matching.title',
    intro: 'adminApp.settings.groups.matching.intro',
    fields: [
      {
        path: ['matching', 'minimumAnswers'],
        kind: 'number',
        min: 1,
        label: 'adminApp.settings.fields.matching.minimumAnswers',
        hint: 'adminApp.settings.fields.matching.minimumAnswersHint'
      },
      {
        path: ['matching', 'organizationMatching'],
        kind: 'choice',
        label: 'adminApp.settings.fields.matching.organizationMatching',
        options: wordsOf(ORGANIZATION_MATCHING_METHODS, 'matching')
      },
      {
        path: ['entities', 'hideIfMissingAnswers', 'candidate'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.entities.hideIfMissingAnswers.candidate'
      },
      {
        path: ['entities', 'hideIfMissingAnswers', 'organization'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.entities.hideIfMissingAnswers.organization'
      }
    ]
  },
  {
    id: 'results',
    store: 'app',
    permission: 'project.edit_app_settings',
    title: 'adminApp.settings.groups.results.title',
    intro: 'adminApp.settings.groups.results.intro',
    fields: [
      {
        path: ['results', 'sections'],
        kind: 'list',
        required: true,
        label: 'adminApp.settings.fields.results.sections',
        options: ENTITY_WORDS
      },
      {
        path: ['results', 'cardContents', 'candidate'],
        kind: 'cardContents',
        label: 'adminApp.settings.fields.results.cardContents.candidate',
        options: CANDIDATE_CARD
      },
      {
        path: ['results', 'cardContents', 'organization'],
        kind: 'cardContents',
        label: 'adminApp.settings.fields.results.cardContents.organization',
        options: ORGANIZATION_CARD
      },
      {
        path: ['results', 'cardContents', 'alliance'],
        kind: 'cardContents',
        label: 'adminApp.settings.fields.results.cardContents.alliance',
        options: ALLIANCE_CARD
      },
      {
        path: ['results', 'showFeedbackPopup'],
        kind: 'number',
        min: 0,
        label: 'adminApp.settings.fields.results.showFeedbackPopup',
        hint: 'adminApp.settings.fields.results.popupHint'
      },
      {
        path: ['entities', 'showAllNominations'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.entities.showAllNominations'
      }
    ]
  },
  {
    id: 'entity-details',
    store: 'app',
    permission: 'project.edit_app_settings',
    title: 'adminApp.settings.groups.entityDetails.title',
    intro: 'adminApp.settings.groups.entityDetails.intro',
    fields: [
      {
        path: ['entityDetails', 'contents', 'candidate'],
        kind: 'list',
        required: true,
        label: 'adminApp.settings.fields.entityDetails.contents.candidate',
        options: CANDIDATE_TABS
      },
      {
        path: ['entityDetails', 'contents', 'organization'],
        kind: 'list',
        required: true,
        label: 'adminApp.settings.fields.entityDetails.contents.organization',
        options: ORGANIZATION_TABS
      },
      {
        path: ['entityDetails', 'contents', 'alliance'],
        kind: 'list',
        required: true,
        label: 'adminApp.settings.fields.entityDetails.contents.alliance',
        options: ALLIANCE_TABS
      },
      {
        path: ['entityDetails', 'showMissingElectionSymbol', 'candidate'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.entityDetails.showMissingElectionSymbol.candidate'
      },
      {
        path: ['entityDetails', 'showMissingElectionSymbol', 'organization'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.entityDetails.showMissingElectionSymbol.organization'
      },
      {
        path: ['entityDetails', 'showMissingAnswers', 'candidate'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.entityDetails.showMissingAnswers.candidate'
      },
      {
        path: ['entityDetails', 'showMissingAnswers', 'organization'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.entityDetails.showMissingAnswers.organization'
      }
    ]
  },
  {
    id: 'header',
    store: 'app',
    permission: 'project.edit_app_settings',
    title: 'adminApp.settings.groups.header.title',
    intro: 'adminApp.settings.groups.header.intro',
    fields: [
      { path: ['header', 'showFeedback'], kind: 'boolean', label: 'adminApp.settings.fields.header.showFeedback' },
      { path: ['header', 'showHelp'], kind: 'boolean', label: 'adminApp.settings.fields.header.showHelp' },
      ...headerColors('light'),
      ...headerColors('dark'),
      {
        path: ['headerStyle', 'imgSize'],
        kind: 'css',
        label: 'adminApp.settings.fields.headerStyle.imgSize',
        hint: 'adminApp.settings.fields.headerStyle.imgSizeHint'
      },
      {
        path: ['headerStyle', 'imgPosition'],
        kind: 'css',
        label: 'adminApp.settings.fields.headerStyle.imgPosition',
        hint: 'adminApp.settings.fields.headerStyle.imgPositionHint'
      }
    ]
  },
  {
    id: 'notifications',
    store: 'app',
    permission: 'project.edit_app_settings',
    title: 'adminApp.settings.groups.notifications.title',
    intro: 'adminApp.settings.groups.notifications.intro',
    fields: [...notificationFields('voterApp'), ...notificationFields('contestantApp')]
  },
  {
    id: 'survey',
    store: 'app',
    permission: 'project.edit_app_settings',
    title: 'adminApp.settings.groups.survey.title',
    intro: 'adminApp.settings.groups.survey.intro',
    fields: [
      {
        path: ['survey', 'linkTemplate'],
        kind: 'url',
        label: 'adminApp.settings.fields.survey.linkTemplate',
        hint: 'adminApp.settings.fields.survey.linkTemplateHint',
        maxLength: 2000
      },
      {
        path: ['survey', 'showIn'],
        kind: 'list',
        label: 'adminApp.settings.fields.survey.showIn',
        options: wordsOf(SURVEY_PLACEMENTS, 'placement')
      },
      {
        path: ['results', 'showSurveyPopup'],
        kind: 'number',
        min: 0,
        label: 'adminApp.settings.fields.results.showSurveyPopup',
        hint: 'adminApp.settings.fields.results.popupHint'
      }
    ]
  },
  {
    id: 'analytics',
    store: 'app',
    permission: 'project.edit_app_settings',
    title: 'adminApp.settings.groups.analytics.title',
    intro: 'adminApp.settings.groups.analytics.intro',
    fields: [
      {
        path: ['analytics', 'enabled'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.analytics.enabled',
        hint: 'adminApp.settings.fields.analytics.enabledHint'
      },
      {
        path: ['analytics', 'trackEvents'],
        kind: 'boolean',
        label: 'adminApp.settings.fields.analytics.trackEvents',
        hint: 'adminApp.settings.fields.analytics.trackEventsHint'
      },
      {
        path: ['analytics', 'consentMode'],
        kind: 'choice',
        label: 'adminApp.settings.fields.analytics.consentMode',
        options: wordsOf(CONSENT_MODES, 'consent'),
        unset: 'adminApp.settings.options.deployment'
      },
      {
        path: ['analytics', 'visitIdMode'],
        kind: 'choice',
        label: 'adminApp.settings.fields.analytics.visitIdMode',
        options: wordsOf(VISIT_ID_MODES, 'visitId'),
        unset: 'adminApp.settings.options.deployment'
      }
    ]
  }
];

/** The members of the stored settings that no page edits, each with why. */
export const SETTINGS_WITHOUT_FIELD: Readonly<Record<string, string>> = {
  ext: 'A downstream deployment alone defines and writes its own settings.'
};

/** A field's name in a form, a reply and an error. */
export function keyOf({ path }: Pick<SettingField, 'path'>): string {
  return path.join('.');
}

/** The group a page's address names. */
export function groupOf(id: string): SettingsGroup | undefined {
  return SETTINGS_GROUPS.find((group) => group.id === id);
}

/** Every field of the app settings. */
export const APP_SETTING_FIELDS: ReadonlyArray<SettingField> = SETTINGS_GROUPS.filter(
  ({ store }) => store === 'app'
).flatMap(({ fields }) => fields);

/** The value an app setting has while none is stored; undefined for none. */
export function defaultOf({ path, kind }: Pick<SettingField, 'path' | 'kind'>): unknown {
  const value = memberAt({ ...dynamicSettings, admin: { email: staticSettings.admin.email } }, path) ?? undefined;
  return kind === 'boolean' ? value === true : value;
}

/** The member of an object at a path; undefined when there is none. */
export function memberAt(object: unknown, path: ReadonlyArray<string>): unknown {
  return path.reduce<unknown>(
    (value, key) =>
      value !== null && typeof value === 'object' && Object.hasOwn(value, key)
        ? (value as Record<string, unknown>)[key]
        : undefined,
    object
  );
}
