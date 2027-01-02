import { FEW_NOMINATIONS_ENTITY_TYPES } from '@openvaa/app-shared';
import { keyOf } from './settingsFields';
import { questionOf, servedTypesOf } from './settingsForm';
import type { ResultsSection, ServedEntityType } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';
import type { SettingField, SettingsGroup } from './settingsFields';
import type { CardContentsValue, RegistrationValue, SettingValues } from './settingsForm';

/**
 * What is said about settings before they are saved: values that contradict each other or the project's data, and what a change leads to.
 */

/** What the settings are compared with. */
export type SettingsFacts = {
  /** How many opinion questions voters can be asked. */
  opinionQuestions: number;
  /** Whether voters can find entities of each type in the results. */
  nominated: Record<ResultsSection, boolean>;
  /** The entity types that some election nominates by its nomination shape; every one while there is no election. */
  nominable: ReadonlyArray<ServedEntityType>;
  /** The project's constituency groups, elections and questions, by id. */
  constituencyGroups: Readonly<Record<string, unknown>>;
  elections: Readonly<Record<string, unknown>>;
  questions: Readonly<Record<string, unknown>>;
};

/** One contradiction, told at the field that fixes it. */
export type SettingWarning = {
  field: string;
  message: TranslationKey;
  params?: Record<string, number>;
};

/**
 * The contradictions among the app settings, and with the project's data. None of them keeps a setting from being saved.
 * @param values - The values in effect of every app setting, by key.
 * @param facts - See {@link SettingsFacts}.
 */
export function settingWarnings(values: SettingValues, facts: SettingsFacts): Array<SettingWarning> {
  const warnings: Array<SettingWarning> = [];
  function warn(field: string, message: TranslationKey, params?: Record<string, number>): void {
    if (!warnings.some((warning) => warning.field === field)) warnings.push({ field, message, params });
  }

  const minimum = values['matching.minimumAnswers'];
  if (typeof minimum === 'number' && minimum > facts.opinionQuestions)
    warn('matching.minimumAnswers', 'adminApp.settings.warnings.minimumAnswers', { count: facts.opinionQuestions });

  const sections = (values['results.sections'] ?? []) as Array<ResultsSection>;
  for (const [type, message] of Object.entries(EMPTY_SECTION) as Array<[ResultsSection, TranslationKey]>)
    if (sections.includes(type) && !facts.nominated[type]) warn('results.sections', message);

  for (const type of ['candidate', 'organization', 'alliance']) {
    const contents = (values[`results.cardContents.${type}`] ?? []) as CardContentsValue;
    if (contents.some((item) => questionOf(item) !== undefined && !Object.hasOwn(facts.questions, questionOf(item)!)))
      warn(`results.cardContents.${type}`, 'adminApp.settings.warnings.cardQuestion');
  }

  const group = values['elections.startFromConstituencyGroup'];
  if (group && !Object.hasOwn(facts.constituencyGroups, String(group)))
    warn('elections.startFromConstituencyGroup', 'adminApp.settings.warnings.constituencyGroup');
  const election = values['questions.resultsPreview.electionId'];
  if (election && !Object.hasOwn(facts.elections, String(election)))
    warn('questions.resultsPreview.electionId', 'adminApp.settings.warnings.election');

  const fewLimits = FEW_NOMINATIONS_ENTITY_TYPES.map(
    (type) => values[`elections.fewNominationsWarning.thresholds.${type}`]
  );
  if (fewLimits.some(Boolean) && !(values['elections.fewNominationsWarning.showIn'] as Array<string> | null)?.length)
    warn('elections.fewNominationsWarning.showIn', 'adminApp.settings.warnings.fewNowhere');

  const registration = values['contestantApp.servedEntityTypes'] as RegistrationValue | null;
  const modes = servedTypesOf(registration).flatMap((type) => registration![type]!.registrationModes);
  if (values['access.contestantApp'] === true && modes.length === 0)
    warn('contestantApp.servedEntityTypes', 'adminApp.settings.warnings.noRegistration');
  for (const type of notNominable(registration, values['access.contestantApp'] === true, facts.nominable))
    warn('contestantApp.servedEntityTypes', SERVED_WITHOUT_ELECTION[type]);

  const placements = (values['survey.showIn'] ?? []) as Array<string>;
  if (values['survey.linkTemplate'] && placements.length === 0)
    warn('survey.showIn', 'adminApp.settings.warnings.surveyNowhere');
  if (placements.includes('resultsPopup') && values['results.showSurveyPopup'] === 0)
    warn('results.showSurveyPopup', 'adminApp.settings.warnings.surveyPopupOff');

  if (values['analytics.enabled'] === false && values['analytics.trackEvents'] === true)
    warn('analytics.trackEvents', 'adminApp.settings.warnings.trackingOff');
  return warnings;
}

/**
 * The entity types that use the Contestant App although no election nominates them. In a closed app, one that cannot register is left out.
 * @param registration - Who uses the Contestant App.
 * @param open - Whether the Contestant App is open.
 * @param nominable - See {@link SettingsFacts}.
 */
export function notNominable(
  registration: RegistrationValue | null,
  open: boolean,
  nominable: SettingsFacts['nominable']
): Array<ServedEntityType> {
  return servedTypesOf(registration).filter(
    (type) => !nominable.includes(type) && (open || registration![type]!.registrationModes.length > 0)
  );
}

/** What is said of an entity type that uses the Contestant App although no election nominates it. */
const SERVED_WITHOUT_ELECTION: Readonly<Record<ServedEntityType, TranslationKey>> = {
  candidate: 'adminApp.settings.warnings.servedCandidates',
  organization: 'adminApp.settings.warnings.servedOrganizations'
};

/** What is said of a results section whose entities the project has none of. */
const EMPTY_SECTION: Readonly<Record<ResultsSection, TranslationKey>> = {
  candidate: 'adminApp.settings.warnings.noCandidates',
  organization: 'adminApp.settings.warnings.noOrganizations',
  alliance: 'adminApp.settings.warnings.noAlliances'
};

/** One thing a save leads to; `locale` is the language it is about. */
export type SettingEffect = { message: TranslationKey; locale?: string };

type ClosedBy = 'suspension' | 'time';

/** What is said of opening a project that something else keeps closed. */
const OPEN_WHILE_CLOSED: Readonly<Record<ClosedBy, TranslationKey>> = {
  suspension: 'adminApp.settings.effects.openSuspended',
  time: 'adminApp.settings.effects.openTimeOver'
};

/**
 * What a save leads to beyond the setting itself, for the admin to agree to first.
 * @param group - The group being saved.
 * @param before - The values in effect.
 * @param after - The form's values.
 * @param closedBy - What keeps the project closed to voters even when it is opened: a suspension, or the time of its plan having run out.
 * @param today - The current day as the database counts it, `YYYY-MM-DD` in UTC. Default: now.
 */
export function settingEffects(
  group: SettingsGroup,
  before: SettingValues,
  after: SettingValues,
  closedBy?: ClosedBy,
  today: string = new Date().toISOString().slice(0, 10)
): Array<SettingEffect> {
  return group.fields.flatMap((field) =>
    effectsOf(field, before[keyOf(field)], after[keyOf(field)], { closedBy, today })
  );
}

function effectsOf(
  field: SettingField,
  before: unknown,
  after: unknown,
  { closedBy, today }: { closedBy?: ClosedBy; today: string }
): Array<SettingEffect> {
  switch (keyOf(field)) {
    case 'open_for_voters':
      if (before === after) return [];
      if (!after) return [{ message: 'adminApp.settings.effects.close' }];
      return [{ message: closedBy ? OPEN_WHILE_CLOSED[closedBy] : 'adminApp.settings.effects.open' }];
    case 'locales': {
      const [old, now] = [before, after] as Array<Array<string>>;
      return [
        ...old
          .filter((locale) => !now.includes(locale))
          .map((locale): SettingEffect => ({ message: 'adminApp.settings.effects.localeRemoved', locale })),
        ...now
          .filter((locale) => !old.includes(locale))
          .map((locale): SettingEffect => ({ message: 'adminApp.settings.effects.localeAdded', locale }))
      ];
    }
    case 'default_locale':
      return before === after ? [] : [{ message: 'adminApp.settings.effects.defaultLocale', locale: String(after) }];
    case 'access.underMaintenance':
      return before !== true && after === true ? [{ message: 'adminApp.settings.effects.maintenance' }] : [];
    case 'access.contestantApp':
      return before === true && after === false ? [{ message: 'adminApp.settings.effects.contestantAppOff' }] : [];
    case 'access.contestantEditing':
      return before !== after && after === 'locked' ? [{ message: 'adminApp.settings.effects.locked' }] : [];
    case 'contestantApp.servedEntityTypes':
      return losesMode(before as RegistrationValue | null, after as RegistrationValue | null)
        ? [{ message: 'adminApp.settings.effects.registration' }]
        : [];
    case 'analytics.enabled':
      return before === true && after === false ? [{ message: 'adminApp.settings.effects.analyticsOff' }] : [];
    case 'analytics.consentMode':
      return before !== 'free' && after === 'free' ? [{ message: 'adminApp.settings.effects.consentFree' }] : [];
    case 'privacy.deleteContestantDataOn':
      if (before === after || typeof after !== 'string' || after === '') return [];
      return [
        { message: 'adminApp.settings.effects.deleteContestantData' },
        ...(after <= today ? [{ message: 'adminApp.settings.effects.deleteContestantDataNow' } as const] : [])
      ];
    default:
      return [];
  }
}

/** Whether a way of registering that was allowed for some type no longer is. */
function losesMode(before: RegistrationValue | null, after: RegistrationValue | null): boolean {
  return servedTypesOf(before).some(
    (type) =>
      !after?.[type] || before![type]!.registrationModes.some((mode) => !after[type]!.registrationModes.includes(mode))
  );
}
