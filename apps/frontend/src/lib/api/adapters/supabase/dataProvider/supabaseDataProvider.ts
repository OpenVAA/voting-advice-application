import {
  bySortOrderThenId,
  CONTESTANT_EDITING,
  deriveTheme,
  discardedSettingsPaths,
  dynamicSettings,
  fetchAllRows,
  getCustomDataBounds,
  getLocalized,
  isPlainObject,
  log,
  StoredSettingsSchema,
  ThemeContrastError
} from '@openvaa/app-shared';
import { ENTITY_TYPE } from '@openvaa/data';
import { z } from 'zod';
import { UniversalAdapter } from '#lib/api/base/universalAdapter.ts';
import { parseAnswers } from '#lib/api/utils/parseAnswers.ts';
import { projectTextOf } from '#lib/i18n/projectText.ts';
import { contrastBackgroundsOf, ensureColors } from '#lib/utils/color/ensureColors.ts';
import { constants } from '#lib/utils/constants.ts';
import { SUPABASE_PAGE_SIZE } from '../pageSize';
import { supabaseAdapterMixin } from '../supabaseAdapter';
import { convertFilterValue } from '../utils/convertFilterValue';
import { holdAnalyticsSwitch } from '../utils/holdAnalyticsSwitch';
import { localizeCustomDataLists } from '../utils/localizeCustomDataLists';
import { localizeRangeLabels } from '../utils/localizeRangeLabels';
import {
  SETTINGS_PARSE_FAILURE_MESSAGE,
  THEME_CONTRAST_FAILURE_MESSAGE,
  THEME_DERIVATION_FAILURE_MESSAGE
} from '../utils/parseFailureMessages';
import { answersOf, imageOf, parseAnswersColumn, parseImageColumn } from '../utils/parseJsonbColumn';
import { parseWithPartialPreserve, reportParseFailure } from '../utils/parseOutcome';
import { parseStoredContentPages } from '../utils/parseStoredContentPages';
import { parseStoredCustomization } from '../utils/parseStoredCustomization';
import { parseStoredPartnerLogos } from '../utils/parseStoredPartnerLogos';
import { PUBLIC_CUSTOMIZATION_KEYS } from '../utils/publicCustomizationKeys';
import { parseRpcAnswer } from '../utils/rpcAnswer';
import {
  parseStoredFont,
  parseStoredImage,
  parseStoredImageWithAlt,
  parseStoredLocalizedImage
} from '../utils/storageUrl';
import { toDataObject } from '../utils/toDataObject';
import { withinFeatures } from '../utils/withinFeatures';
import type { LocalizedChoice, StoredImage, StoredSettings, ThemeInput } from '@openvaa/app-shared';
import type {
  AnyEntityVariantData,
  AnyNominationVariantPublicData,
  AnyQuestionVariantData,
  Colors,
  ConstituencyData,
  ConstituencyGroupData,
  DataObjectData,
  ElectionData,
  Image,
  QuestionCategoryData
} from '@openvaa/data';
import type { DataProvider, DPReturnType } from '#lib/api/base/dataProvider.type.ts';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';
import type {
  GetAppCustomizationOptions,
  GetConstituenciesOptions,
  GetElectionsOptions,
  GetEntitiesOptions,
  GetNominationsOptions,
  GetQuestionsOptions
} from '#lib/api/base/getDataOptions.type.ts';
import type { AppCustomization } from '#lib/contexts/app/index.ts';
import type { StoredProjectLocales } from '#lib/i18n/projectLocales.ts';
import type { ContrastBackgrounds } from '#lib/utils/color/ensureColors.ts';
import type { TranslationKey } from '#types/index.ts';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';
import type { ParseIssue } from '../utils/parseOutcome.type';
import type {
  GetQuestionsPayload,
  InternalFlatNomination,
  QuestionCategoryRow,
  QuestionRow
} from './supabaseDataProvider.type';

/** How long a voter waits for the visit to be counted, in milliseconds. */
const VOTER_SESSION_TIMEOUT_MS = 3000;

/** The answer of `project_locale_settings` for a project that has a row. */
const ProjectLocaleSettingsSchema = z.object({
  defaultLocale: z.string().nullable(),
  locales: z.array(z.string()).nullable()
});

/**
 * Place the eight values `get_public_app_settings` answers at their storage paths, as a value for `StoredSettingsSchema` to validate.
 *
 * Only `access.contestantApp`, `access.contestantEditing`, `contestantApp.servedEntityTypes`, `footer.showCredit` and the four members of `analytics` (`trackEvents`, `enabled`, `consentMode`, `visitIdMode`) are copied, whatever else the answer carries. A `null` member is left out: the function answers `null` where nothing is stored, and the schema's members are optional, not nullable.
 * @param answer - The function's answer, narrowed to an object.
 * @returns The unvalidated stored settings, holding at most those eight members.
 */
function storedPublicSettings(answer: Record<string, unknown>): Record<string, unknown> {
  const access = isPlainObject(answer.access) ? answer.access : {};
  const contestantApp = isPlainObject(answer.contestantApp) ? answer.contestantApp : {};
  const footer = isPlainObject(answer.footer) ? answer.footer : {};
  const analytics = isPlainObject(answer.analytics) ? answer.analytics : {};

  const gates: Record<string, unknown> = {};
  if (access.contestantApp != null) gates.contestantApp = access.contestantApp;
  if (access.contestantEditing != null) gates.contestantEditing = access.contestantEditing;

  const settings: Record<string, unknown> = {};
  if (Object.keys(gates).length > 0) settings.access = gates;
  if (contestantApp.servedEntityTypes != null)
    settings.contestantApp = { servedEntityTypes: contestantApp.servedEntityTypes };
  if (footer.showCredit != null) settings.footer = { showCredit: footer.showCredit };
  const analyticsMembers: Record<string, unknown> = {};
  for (const key of ['trackEvents', 'enabled', 'consentMode', 'visitIdMode'] as const) {
    if (analytics[key] != null) analyticsMembers[key] = analytics[key];
  }
  if (Object.keys(analyticsMembers).length > 0) settings.analytics = analyticsMembers;
  return settings;
}

/**
 * The `resolveImage` an entity's answers are parsed with: an image answer is stored as its storage path and read as an `Image` with the path's public URL, and one without a path as missing.
 * @param supabaseUrl - The Supabase project URL the public URL is built on.
 * @returns A resolver for `parseAnswers`.
 */
function answerImageResolver(supabaseUrl: string): (stored: StoredImage) => Image | undefined {
  return (stored) => parseStoredImage(stored, supabaseUrl);
}

/**
 * Copy the branding members of the `get_public_app_settings` answer, as a value for `StoredCustomizationSchema` to validate.
 *
 * Only the {@link PUBLIC_CUSTOMIZATION_KEYS} are copied, whatever else the answer's `customization` carries. A `null` member is left out: the function answers `null` where nothing is stored, and the schema's members are optional.
 * @param answer - The function's answer, narrowed to an object.
 * @returns The unvalidated stored customization, holding at most those members.
 */
function storedPublicCustomization(answer: Record<string, unknown>): Record<string, unknown> {
  const customization = isPlainObject(answer.customization) ? answer.customization : {};
  const picked: Record<string, unknown> = {};
  for (const key of PUBLIC_CUSTOMIZATION_KEYS) {
    if (customization[key] != null) picked[key] = customization[key];
  }
  return picked;
}

/**
 * Derive a stored theme, or report why it cannot be and return `undefined`, so that the build-time theme applies.
 *
 * Never throws, whatever `deriveTheme` throws: a stored theme must not break the page. A contrast failure is reported with the failing pairs' names; any other error with its name only. Neither record carries a colour value or the error's message, which may quote one.
 * @param input - The schema-validated stored theme.
 * @returns The derived theme, or `undefined` when it cannot be derived.
 */
function deriveStoredTheme(input: ThemeInput): DPDataType['appCustomization']['theme'] {
  try {
    return deriveTheme(input);
  } catch (error) {
    if (error instanceof ThemeContrastError) {
      log.error(THEME_CONTRAST_FAILURE_MESSAGE, {
        column: 'app_settings.customization',
        pairs: error.failures.map(({ scheme, foreground, background }) => `${scheme}:${foreground}/${background}`)
      });
    } else {
      log.error(THEME_DERIVATION_FAILURE_MESSAGE, {
        column: 'app_settings.customization',
        error: error instanceof Error ? error.name : typeof error
      });
    }
    return undefined;
  }
}

/**
 * Report the stored analytics members `getPublicAnalyticsSettings` refused, under the event name every settings refusal is reported under, with their paths and never their values.
 * @param issues - The issues the read answered.
 */
export function reportPublicAnalyticsRefusal(issues: Array<ParseIssue>): void {
  reportParseFailure(SETTINGS_PARSE_FAILURE_MESSAGE, { column: 'app_settings.settings' }, issues, false);
}

/**
 * Supabase implementation of the DataProvider.
 * Implements read methods that query Supabase PostgREST and transform the raw database rows into the domain types expected by DataRoot.
 *
 * Each public `getFoo` method calls its protected `_getFoo` reader and hands on the colours of elections, entities and question categories only after `ensureColors` has parsed them and adjusted them for contrast.
 */
export class SupabaseDataProvider extends supabaseAdapterMixin(UniversalAdapter) implements DataProvider {
  /** The backgrounds of the project's theme, once `getAppCustomization` has read one; colours are adjusted for the build-time theme until then. */
  #contrastBackgrounds?: ContrastBackgrounds;
  /** The features the project may use, read once for the settings and the customization. */
  #allowedFeatures?: Promise<ReadonlyArray<string> | null>;

  /**
   * @param config - This request's own client, its `fetch` and the locales it extracts JSONB in.
   *
   * Declared explicitly rather than inherited: the mixin's construct signature erases its parameter types, so without this signature an adapter built from any argument at all would typecheck.
   */
  constructor(config: SupabaseAdapterConfig) {
    super(config);
  }

  /////////////////////////////////////////////////////////////////////
  // PUBLIC DATA GETTERS
  /////////////////////////////////////////////////////////////////////

  getAppSettings(): DPReturnType<'appSettings'> {
    return this._getAppSettings();
  }

  getAppCustomization(options?: GetAppCustomizationOptions): DPReturnType<'appCustomization'> {
    return this._getAppCustomization(options).then((customization) => {
      this.#contrastBackgrounds = contrastBackgroundsOf(customization.theme);
      return customization;
    });
  }

  getElectionData(options?: GetElectionsOptions): DPReturnType<'elections'> {
    return this._getElectionData(options).then((data) => this.ensureColors(data));
  }

  getConstituencyData(options?: GetConstituenciesOptions): DPReturnType<'constituencies'> {
    return this._getConstituencyData(options);
  }

  getNominationData(options?: GetNominationsOptions): DPReturnType<'nominations'> {
    return this._getNominationData(options).then(({ entities, nominations }) => ({
      entities: this.ensureColors(entities),
      nominations
    }));
  }

  getNominationCounts(): DPReturnType<'nominationCounts'> {
    return this._getNominationCounts();
  }

  getEntityData(options?: GetEntitiesOptions): DPReturnType<'entities'> {
    return this._getEntityData(options).then((data) => this.ensureColors(data));
  }

  getQuestionData(options?: GetQuestionsOptions): DPReturnType<'questions'> {
    return this._getQuestionData(options).then(({ categories, ...rest }) => ({
      categories: this.ensureColors(categories),
      ...rest
    }));
  }

  /**
   * Call `ensureColors` for all the objects in the array to ensure their contrast values, on the project theme's backgrounds when `getAppCustomization` has read one.
   * @param objects - The objects whose colours to check.
   * @returns The objects, each one that has a colour copied with the checked colour.
   */
  ensureColors<TData extends DataObjectData>(objects: Array<TData>): Array<TData> {
    return objects.map((o) => (o.color ? { ...o, color: ensureColors(o.color, this.#contrastBackgrounds) } : o));
  }

  /////////////////////////////////////////////////////////////////////
  // READERS
  /////////////////////////////////////////////////////////////////////

  /**
   * The project's locale columns, `projects.default_locale` and `projects.locales`, as stored, or `null` when the database holds no row for the project.
   * A method of the Supabase provider alone, not of the `DataProvider` interface: the value is two settings read by the server's locale memo, not a data collection.
   * @throws When the RPC fails or answers something of another shape.
   */
  async getProjectLocaleSettings(): Promise<StoredProjectLocales | null> {
    const { data, error } = await this.supabase.rpc('project_locale_settings', { p_project_id: this.projectId });
    if (error) throw new Error(`getProjectLocaleSettings: ${error.message}`);
    if (data == null) return null;
    return parseRpcAnswer(ProjectLocaleSettingsSchema, data, 'project_locale_settings');
  }

  /**
   * The analytics settings this provider's project stores, as `get_public_app_settings` answers them and validated by `StoredSettingsSchema` with the same parse a closed project's settings get. A member the project does not store is absent, and a refused member leaves the settings `{}`, so the deployment's values apply, except that a stored switch that is not on still answers `enabled: false` (see {@link holdAnalyticsSwitch}).
   * A method of the Supabase provider alone, read by the server's analytics memo.
   *
   * A refusal is not reported here: the memo reads each project once a minute for the life of the process, so it reports the returned `issues` itself, once for each change.
   * @returns The settings, and the issues of what the parse refused, empty when nothing was.
   * @throws When the RPC fails or answers something that is not an object.
   */
  async getPublicAnalyticsSettings(): Promise<{
    settings: NonNullable<StoredSettings['analytics']>;
    issues: Array<ParseIssue>;
  }> {
    const { data, error } = await this.supabase.rpc('get_public_app_settings', { p_project_id: this.projectId });
    if (error) throw new Error(`getPublicAnalyticsSettings: ${error.message}`);
    if (!isPlainObject(data)) {
      throw new Error('getPublicAnalyticsSettings: get_public_app_settings returned a non-object');
    }
    const analytics = storedPublicSettings(data).analytics;
    const { value, issues = [] } = parseWithPartialPreserve<StoredSettings>(
      StoredSettingsSchema,
      { analytics },
      { column: 'app_settings.settings' },
      SETTINGS_PARSE_FAILURE_MESSAGE,
      { report: false }
    );
    return { settings: holdAnalyticsSwitch(analytics, value?.analytics) ?? {}, issues };
  }

  /**
   * Fetch application settings from the `app_settings` table.
   *
   * The row is read with `maybeSingle`, so zero rows is a value rather than an error. A readable row is parsed and returned. Zero rows asks `project_open_for_voters` for this provider's project: `true` returns `{}`, and `false` returns the closed-project answer described below, whose `projectClosed: true` `(voters)/+layout.svelte` renders as MaintenancePage. An RPC error or a non-boolean answer throws. The RPC decides rather than the missing row because only `project_create` writes a settings row, so an open project made another way may have none.
   *
   * Preview is decided by RLS, not by a role check. `authenticated_select_app_settings` returns the row to any grant holder of the project, so a signed-in admin or candidate gets the real voter app; anon, or a signed-in user with no grant, reads zero rows and gets the maintenance page.
   *
   * A closed project, for a caller who can read no settings row of it (anon, or a signed-in user with no grant there): the answer is `projectClosed: true` and the `access`, `analytics`, `footer` and `contestantApp` roots, each built over the shipped defaults. Eight stored values are honoured, read through `get_public_app_settings` and validated by `StoredSettingsSchema` like a readable row: `access.contestantApp`, how far contestants may edit in `access.contestantEditing`, the served entity types with their registration modes in `contestantApp.servedEntityTypes`, whether the footer names OpenVAA in `footer.showCredit`, and in `analytics` the tracking switch `trackEvents`, the project's switch `enabled` and its `consentMode` and `visitIdMode`. The two switches keep their shipped defaults from `dynamicSettings.analytics` when nothing valid is stored, and an absent mode leaves the deployment's to apply. An invalid analytics member leaves the whole `analytics` root at the shipped defaults, except that a stored switch that is not on still answers `enabled: false` (see {@link holdAnalyticsSwitch}). An invalid `servedEntityTypes` leaves the whole `contestantApp` root at the shipped defaults, is reported once with its path, and does not touch `access`. An RPC error or an answer that is not an object throws.
   *
   * Limitation: nothing else that is stored is honoured for that caller. `access.underMaintenance`, `contestantApp.questions` and every other stored setting stay at their shipped defaults on the sign-in pages of a closed project.
   *
   * The `settings` column is validated with `parseWithPartialPreserve`, so the members the schema accepts survive a malformed sibling, and a value with nothing to preserve answers `{}`. An invalid value that parses as absent on its own is dropped alone and reported with its path. A stored analytics switch that is not on answers `enabled: false` even when the parse refused the `analytics` root it is in. The parse outcome stays inside this class: the voter loaders (for example `(voters)/elections/+page.ts`) merge the result with no status guard, so an outcome object would put `status` and `issues` into the settings.
   *
   * Notification titles and contents are returned as stored, as locale objects: the component that shows a notification picks the locale.
   *
   * The admin contact is the project's explicit published contact. A readable row holds it as its own `admin.email`, kept as stored, and an open project with no row has none. Only a closed project's answer asks `project_admin_contact`, in parallel with `get_public_app_settings`, and `admin` is then `{ email }`, that address alone. With no contact no `admin` member is added, so the static `admin.email` stays in force. A project admin's address is never placed here: the function answers only the explicit contact. A failed contact read, or an answer that is not an object with a string `email` that `StoredSettingsSchema`'s address schema accepts, is reported once, without the address, and leaves `admin` unset; it affects no other setting.
   *
   * A stored setting that asks for a feature the project may not use is left out of either answer by {@link withinFeatures}, and stays stored.
   *
   * `access.contestantEditing` is the one the database applies, not only the one stored: `effective_contestant_editing` is asked in parallel with the row, and when it answers `locked`, which it does for every project whose lifecycle status is not `active`, a readable row's answer and a closed project's both say `locked`, their other `access` members kept. A failed read is logged and leaves the stored value.
   */
  protected async _getAppSettings(): Promise<DPDataType['appSettings']> {
    const [{ data, error }, editingLocked, allowedFeatures] = await Promise.all([
      this.scopedFrom('app_settings').select('settings').maybeSingle(),
      this.#readContestantEditingLocked(),
      this.#readAllowedFeatures()
    ]);
    // Laid over the stored `access` members of either answer below.
    const appliedLock = editingLocked ? { contestantEditing: CONTESTANT_EDITING.Locked } : undefined;

    if (error) throw new Error(`getAppSettings: ${error.message}`);

    if (!data) {
      if (!(await this.#isClosedForVoters('getAppSettings'))) return {};
      const [answer, contact] = await Promise.all([
        this.#readPublicSettings('getAppSettings'),
        this.#readPublicContact()
      ]);

      // The same parse a readable row gets, so repeated modes collapse, they take their canonical order and an invalid value is rejected and reported in one place.
      const declared = withinFeatures('settings', this.#parseSettings(storedPublicSettings(answer)), allowedFeatures);
      const shipped = dynamicSettings.contestantApp;

      return {
        projectClosed: true,
        // The whole `access` object over the shipped defaults, so that every gate is stated in this answer itself.
        access: { ...dynamicSettings.access, ...declared.access, ...appliedLock },
        // The whole root over the shipped defaults for the same reason as `access`, with the two switches and the two modes the function answers.
        analytics: { ...dynamicSettings.analytics, ...declared.analytics },
        footer: { ...dynamicSettings.footer, ...declared.footer },
        // The whole root for the same reason as `access`. `questions` is the shipped one: the stored one is not read for this caller. A stored `servedEntityTypes` replaces the shipped one as a whole.
        contestantApp: {
          ...shipped,
          servedEntityTypes: declared.contestantApp?.servedEntityTypes ?? shipped.servedEntityTypes
        },
        ...(contact ? { admin: contact } : {})
      };
    }

    const settings = withinFeatures('settings', this.#parseSettings(data.settings), allowedFeatures);
    if (appliedLock) settings.access = { ...settings.access, ...appliedLock };

    // reason: `Partial<DynamicSettings>` is a shallow partial while the column is a deep partial merged over the shipped defaults. Aligning the declared type would change a published app-wide contract, so the cast bridges the difference.
    return settings as DPDataType['appSettings'];
  }

  /**
   * Ask `project_open_for_voters` whether this provider's project is closed for voters, for a caller who can read no settings row of it.
   * @param caller - The name of the calling method, for the error messages.
   * @returns `true` when the project is closed, `false` when it is open.
   * @throws When the RPC fails or the answer is not a boolean.
   */
  async #isClosedForVoters(caller: string): Promise<boolean> {
    const { data: open, error } = await this.supabase.rpc('project_open_for_voters', { p_project_id: this.projectId });
    if (error) throw new Error(`${caller}: ${error.message}`);
    if (typeof open !== 'boolean') throw new Error(`${caller}: project_open_for_voters returned a non-boolean`);
    return !open;
  }

  /**
   * Read the public subset of the project's settings row through `get_public_app_settings`.
   * @param caller - The name of the calling method, for the error messages.
   * @returns The function's answer, not yet validated.
   * @throws When the RPC fails or the answer is not an object.
   */
  async #readPublicSettings(caller: string): Promise<Record<string, unknown>> {
    const { data: answer, error } = await this.supabase.rpc('get_public_app_settings', {
      p_project_id: this.projectId
    });
    if (error) throw new Error(`${caller}: ${error.message}`);
    if (!isPlainObject(answer)) throw new Error(`${caller}: get_public_app_settings returned a non-object`);
    return answer;
  }

  /**
   * Validate stored settings, keeping the members the schema accepts, with the analytics switch held off when the stored one is not on (see {@link holdAnalyticsSwitch}). A failed parse is reported by `parseWithPartialPreserve`, and invalid values that a successful parse dropped are reported here, both with their paths.
   * @param raw - The unvalidated stored settings.
   * @returns The stored settings, `{}` when they are absent or nothing could be kept.
   */
  #parseSettings(raw: unknown): StoredSettings {
    const source = { column: 'app_settings.settings' };
    const outcome = parseWithPartialPreserve<StoredSettings>(
      StoredSettingsSchema,
      raw,
      source,
      SETTINGS_PARSE_FAILURE_MESSAGE
    );
    if (outcome.status === 'ok') {
      const discarded = discardedSettingsPaths(raw, outcome.value);
      if (discarded.length > 0)
        reportParseFailure(
          SETTINGS_PARSE_FAILURE_MESSAGE,
          source,
          discarded.map((path) => ({ path })),
          true
        );
    }
    const settings: StoredSettings = outcome.value ?? {};
    const analytics = holdAnalyticsSwitch(isPlainObject(raw) ? raw.analytics : undefined, settings.analytics);
    return analytics ? { ...settings, analytics } : settings;
  }

  /**
   * Read through `effective_contestant_editing` whether the database refuses this provider's project every contestant edit.
   *
   * Never rejects: a failed read is logged once, so it costs only the lock the stored settings do not state.
   * @returns `true` when the database answers `locked`, `false` for any other answer and for a failed read.
   */
  async #readContestantEditingLocked(): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.rpc('effective_contestant_editing', {
        p_project_id: this.projectId
      });
      if (error) throw new Error(error.message);
      return data === CONTESTANT_EDITING.Locked;
    } catch (e) {
      log.error('getAppSettings: the applied contestant editing could not be read', {
        reason: e instanceof Error ? e.message : String(e)
      });
      return false;
    }
  }

  /**
   * Read through `project_allowed_features` which features this provider's project may use.
   *
   * Never rejects: a failed read is logged once and answers that every feature may be used, so it costs voters nothing. The database refuses the use of an identity provider by itself.
   * @returns The features, or `null` when every one may be used.
   */
  #readAllowedFeatures(): Promise<ReadonlyArray<string> | null> {
    return (this.#allowedFeatures ??= (async () => {
      try {
        const { data, error } = await this.supabase.rpc('project_allowed_features', { p_project_id: this.projectId });
        if (error) throw new Error(error.message);
        return Array.isArray(data) ? data : null;
      } catch (e) {
        log.error('The features the project may use could not be read', {
          reason: e instanceof Error ? e.message : String(e)
        });
        return null;
      }
    })());
  }

  /**
   * Count a visit to the project's questions and results through `start_voter_session`, and ask whether it may go on.
   *
   * Never rejects: a failed call, or one that takes longer than {@link VOTER_SESSION_TIMEOUT_MS}, is logged and lets the visit in.
   * @returns `false` when the project has had all the visits it may have.
   */
  async startVoterSession(): Promise<boolean> {
    try {
      const { data, error } = await this.supabase
        .rpc('start_voter_session', { p_project_id: this.projectId })
        .abortSignal(AbortSignal.timeout(VOTER_SESSION_TIMEOUT_MS));
      if (error) throw new Error(error.message);
      return data !== false;
    } catch (e) {
      log.error('The visit could not be counted', { reason: e instanceof Error ? e.message : String(e) });
      return true;
    }
  }

  /**
   * Read the published contact of this provider's project through `project_admin_contact`, for a caller who cannot read the settings row.
   *
   * Never rejects: a failed read, or an answer that is not a contact, is logged once without the address, so it costs only the contact.
   * @returns The contact's address alone, or `undefined` when the project publishes none or it could not be read.
   */
  async #readPublicContact(): Promise<{ email: string } | undefined> {
    let contact: unknown;
    try {
      const { data, error } = await this.supabase.rpc('project_admin_contact', { p_project_id: this.projectId });
      if (error) throw new Error(error.message);
      contact = data;
    } catch (e) {
      log.error('getAppSettings: the project contact could not be read', {
        reason: e instanceof Error ? e.message : String(e)
      });
      return undefined;
    }
    if (contact === null) return undefined;
    // The same address schema a readable row's own `admin.email` passes.
    if (
      isPlainObject(contact) &&
      typeof contact.email === 'string' &&
      StoredSettingsSchema.shape.admin.safeParse({ email: contact.email }).success
    ) {
      return { email: contact.email };
    }
    log.error('getAppSettings: project_admin_contact answered something that is not a contact');
    return undefined;
  }

  /**
   * Fetch application customization from the `app_settings.customization` JSONB column.
   *
   * The row is read with `maybeSingle`. A readable row is resolved by {@link resolveCustomization}. Zero rows asks `project_open_for_voters`, as {@link _getAppSettings} does: `true` returns `{}`; `false` reads the subset `get_public_app_settings` answers (the {@link PUBLIC_CUSTOMIZATION_KEYS}, nothing else) and resolves it the same way, so a caller who can read no settings row of a closed project, such as anon on its contestant and admin entry screens, still sees its branding and posters, and its link preview its share image. An RPC error, an answer that is not an object or a non-boolean openness throws. That path asks `project_open_for_voters` a second time per request, beside `_getAppSettings`; it serves only the entry screens of a closed project, so the call is not shared.
   *
   * A member the project may not use is left out by {@link withinFeatures}, and stays stored.
   */
  protected async _getAppCustomization(options?: GetAppCustomizationOptions): Promise<DPDataType['appCustomization']> {
    const [{ data, error }, allowedFeatures] = await Promise.all([
      this.scopedFrom('app_settings').select('customization').maybeSingle(),
      this.#readAllowedFeatures()
    ]);

    if (error) throw new Error(`getAppCustomization: ${error.message}`);

    if (!data) {
      if (!(await this.#isClosedForVoters('getAppCustomization'))) return {};
      const answer = await this.#readPublicSettings('getAppCustomization');
      return this.resolveCustomization(
        withinFeatures('customization', storedPublicCustomization(answer), allowedFeatures),
        options
      );
    }

    return this.resolveCustomization(withinFeatures('customization', data.customization, allowedFeatures), options);
  }

  /**
   * Validate a stored customization and derive its application shape.
   *
   * The value is validated by {@link parseStoredCustomization}, which drops only the members the schema rejects. String fields and FAQ entries are then localized, translation overrides are resolved by {@link projectTextOf}, storage image and font paths become absolute URLs (the content page heroes' through their per-locale files), and the theme is derived in both schemes. A theme that fails its contrast check, or that `deriveTheme` cannot derive for any other reason, is dropped alone and reported once, so the build-time theme applies and every other member still loads.
   * @param raw - The unvalidated stored customization.
   * @param options - The locale to localize into.
   * @returns The application customization.
   */
  protected resolveCustomization(raw: unknown, options?: GetAppCustomizationOptions): DPDataType['appCustomization'] {
    // The raw value is passed unchanged, so a `null` column parses as absent and emits no failure record.
    const stored = parseStoredCustomization(raw);
    const localeOptions = this.localeOptions(options?.locale);
    const context = { supabaseUrl: constants.PUBLIC_SUPABASE_URL, ...localeOptions };

    const result: AppCustomization = {};

    // Localize string fields
    if (stored.publisherName) {
      result.publisherName = getLocalized(stored.publisherName, localeOptions) ?? undefined;
    }

    // Convert image storage paths to URLs and localize the posters' and partner logos' alt. The images are already validated members of the parsed value, so each parser receives its declared type with no cast.
    result.publisherLogo = parseStoredLocalizedImage(stored.publisherLogo, context);
    result.poster = parseStoredImageWithAlt(stored.poster, context);
    result.contestantPoster = parseStoredImageWithAlt(stored.contestantPoster, context);
    result.adminPoster = parseStoredImageWithAlt(stored.adminPoster, context);
    result.shareImage = parseStoredImageWithAlt(stored.shareImage, context);
    result.partnerLogos = parseStoredPartnerLogos(stored.partnerLogos, context);
    result.pages = parseStoredContentPages(stored.pages, context);
    result.favicon = parseStoredImage(stored.favicon, context.supabaseUrl);
    result.font = parseStoredFont(stored.font, context.supabaseUrl);
    if (stored.theme) result.theme = deriveStoredTheme(stored.theme);

    if (stored.translationOverrides) {
      const localized: Record<string, string> = {};
      const otherLocales: Record<string, string> = {};
      for (const [key, own] of Object.entries(stored.translationOverrides)) {
        const shown = projectTextOf(key, own, localeOptions);
        if (!shown) continue;
        localized[key] = shown.text;
        if (shown.locale !== localeOptions.locale) otherLocales[key] = shown.locale;
      }
      // reason: `TranslationKey` is a generated frontend union while the stored keys are arbitrary strings, so this narrowing cannot be decided here and no schema can validate it.
      result.translationOverrides = localized as Record<TranslationKey, string>;
      result.translationOverrideLocales = otherLocales;
    }

    // Localize FAQ entries
    if (stored.contestantAppFAQ) {
      result.contestantAppFAQ = stored.contestantAppFAQ.map((faq) => ({
        question: getLocalized(faq.question, localeOptions) ?? '',
        answer: getLocalized(faq.answer, localeOptions) ?? ''
      }));
    }

    return result;
  }

  /**
   * Fetch elections with their constituency group join data.
   * Maps DB columns to ElectionData properties (date, round, nominationShape, subtype).
   */
  protected async _getElectionData(options?: GetElectionsOptions): Promise<DPDataType['elections']> {
    const data = await fetchAllRows(
      (from, to) => {
        let query = this.scopedFrom('elections')
          .select('*, election_constituency_groups(constituency_group_id)')
          .order('sort_order')
          .order('id');
        if (options?.id) {
          query = Array.isArray(options.id) ? query.in('id', options.id) : query.eq('id', options.id);
        }
        return query.range(from, to);
      },
      { pageSize: SUPABASE_PAGE_SIZE, label: 'getElectionData' }
    );

    const localeOptions = this.localeOptions(options?.locale);
    const supabaseUrl = constants.PUBLIC_SUPABASE_URL;

    return data.map((row) => {
      const obj = toDataObject(row as Record<string, unknown>, localeOptions);
      return {
        ...obj,
        date: row.election_date ? String(row.election_date) : undefined,
        round: row.current_round ?? undefined,
        subtype: row.subtype ?? undefined,
        image: imageOf(parseImageColumn(row.image, supabaseUrl, { column: 'elections.image', id: row.id })),
        constituencyGroupIds: (
          (row.election_constituency_groups as Array<{ constituency_group_id: string }>) ?? []
        ).map((jt) => jt.constituency_group_id)
      } as ElectionData;
    });
  }

  /**
   * Count the confirmed nominations per election, constituency, entity type and election round from four non-identifying columns.
   *
   * The `confirmed` filter leaves out unconfirmed nominations for every caller, as `get_nominations` does with `p_include_unconfirmed` false. A caller holding `project.read_entities` still counts confirmed nominations whose entity is unconfirmed, so their counts match the results that caller is shown, not those of a voter.
   */
  protected async _getNominationCounts(): Promise<DPDataType['nominationCounts']> {
    const rows = await fetchAllRows(
      (from, to) =>
        this.scopedFrom('nominations')
          .select('election_id, constituency_id, entity_type, election_round')
          .eq('confirmed', true)
          .order('id')
          .range(from, to),
      { pageSize: SUPABASE_PAGE_SIZE, label: 'getNominationCounts' }
    );

    const counts = new Map<string, DPDataType['nominationCounts'][number]>();
    for (const row of rows) {
      const electionRound = row.election_round ?? 1;
      const key = JSON.stringify([row.election_id, row.constituency_id, row.entity_type, electionRound]);
      const existing = counts.get(key);
      if (existing) existing.count++;
      else
        counts.set(key, {
          electionId: row.election_id,
          constituencyId: row.constituency_id,
          entityType: row.entity_type,
          electionRound,
          count: 1
        });
    }
    return [...counts.values()];
  }

  /**
   * Fetch constituency groups (with their member constituency IDs) and all constituencies.
   * Keywords are localized and split by comma into string arrays.
   */
  protected async _getConstituencyData(options?: GetConstituenciesOptions): Promise<DPDataType['constituencies']> {
    const localeOptions = this.localeOptions(options?.locale);
    const supabaseUrl = constants.PUBLIC_SUPABASE_URL;

    // 1. Fetch constituency groups with their constituency join rows
    const groupData = await fetchAllRows(
      (from, to) => {
        let groupQuery = this.scopedFrom('constituency_groups')
          .select('*, constituency_group_constituencies(constituency_id)')
          .order('sort_order')
          .order('id');
        if (options?.id) {
          groupQuery = Array.isArray(options.id) ? groupQuery.in('id', options.id) : groupQuery.eq('id', options.id);
        }
        return groupQuery.range(from, to);
      },
      { pageSize: SUPABASE_PAGE_SIZE, label: 'getConstituencyData (groups)' }
    );

    const groups = groupData.map((row) => {
      const obj = toDataObject(row as Record<string, unknown>, localeOptions);
      return {
        ...obj,
        image: imageOf(parseImageColumn(row.image, supabaseUrl, { column: 'constituency_groups.image', id: row.id })),
        constituencyIds: ((row.constituency_group_constituencies as Array<{ constituency_id: string }>) ?? []).map(
          (jt) => jt.constituency_id
        )
      } as ConstituencyGroupData;
    });

    // 2. Fetch all constituencies (not filtered by id -- may belong to groups via parent chains)
    const constData = await fetchAllRows(
      (from, to) => this.scopedFrom('constituencies').select('*').order('sort_order').order('id').range(from, to),
      { pageSize: SUPABASE_PAGE_SIZE, label: 'getConstituencyData (constituencies)' }
    );

    const constituencies = constData.map((row) => {
      const obj = toDataObject(row as Record<string, unknown>, localeOptions);
      // Keywords: localize then split by comma+optional whitespace.
      // reason: `constituencies.keywords` is a bare locale object with no stored schema, so it is asserted rather than validated.
      const rawKeywords = row.keywords as Record<string, string> | null;
      const localizedKeywords = getLocalized(rawKeywords, localeOptions);
      const keywords = localizedKeywords ? localizedKeywords.split(/,\s*/).filter(Boolean) : undefined;
      return {
        ...obj,
        image: imageOf(parseImageColumn(row.image, supabaseUrl, { column: 'constituencies.image', id: row.id })),
        keywords
      } as ConstituencyData;
    });

    return { groups, constituencies };
  }

  /**
   * Fetch nominations via the `get_nominations` RPC which joins nominations with all 4 entity tables. Deduplicates entities client-side using a Map keyed by entity_id.
   * Candidate entities include `firstName` and `lastName` but no `organizationId`: a candidate's organization is stated only by the `parent_nomination_id` edge, which the reverse fill in this method walks.
   */
  protected async _getNominationData(options?: GetNominationsOptions): Promise<DPDataType['nominations']> {
    const localeOptions = this.localeOptions(options?.locale);
    const supabaseUrl = constants.PUBLIC_SUPABASE_URL;
    const resolveImage = answerImageResolver(supabaseUrl);

    // The `get_nominations` RPC accepts a single uuid per election and constituency.
    // When the caller passes arrays (the multi-election voter flow in `(voters)/(located)/+layout.ts` threads the URL's `electionId` and `constituencyId` arrays through), fan out into one call per (election, constituency) pair and concatenate the results. Reading only the first id would drop the other elections' nominations and break the multi-election partial-coverage dialog. The two-election topologies under `tests/tests/specs/perm/` (`perm-2e-shared`, `perm-2e-asymmetric`) cover this.
    const electionIds = convertFilterValue(options?.electionId);
    const constituencyIds = convertFilterValue(options?.constituencyId);

    const includeUnconfirmed = options?.includeUnconfirmed ?? false;
    // The election round is a scalar rather than a `FilterValue`, so it adds no level to the fan-out and is passed through unchanged.
    const electionRound = options?.electionRound;
    // Each call of the fan-out is paged on its own. No `.order()` is added: the RPC already orders by `sort_order NULLS LAST, id`, a unique key, so its page boundaries are stable. The helper throws on the first failing page with the `getNominationData` prefix, which `Promise.all` propagates.
    const calls = electionIds.flatMap((eid) =>
      constituencyIds.map((cid) =>
        fetchAllRows(
          (from, to) =>
            this.supabase
              .rpc('get_nominations', {
                // `p_project_id` is required and has no SQL default, so every call passes it, including the unfiltered one.
                p_project_id: this.projectId,
                // The RPC types both filters as `string | undefined`, so null becomes undefined: omitting the key applies the SQL `DEFAULT NULL`, the same as passing null.
                p_election_id: eid ?? undefined,
                p_constituency_id: cid ?? undefined,
                p_include_unconfirmed: includeUnconfirmed,
                p_election_round: electionRound
              })
              .range(from, to),
          { pageSize: SUPABASE_PAGE_SIZE, label: 'getNominationData' }
        )
      )
    );
    const results = await Promise.all(calls);
    const data = results.flat();

    // Deduplicate entities by `entity_id`. Nominations have unique (election_id, constituency_id) keys, so the fan-out cannot duplicate them; the Set guards against it anyway.
    const entityMap = new Map<string, AnyEntityVariantData>();
    const nominations: Array<AnyNominationVariantPublicData> = [];
    const seenNominationIds = new Set<string>();

    // Build nomination_id → entity_type map for parent-type derivation.
    // `nominations` stores `parent_nomination_id` but not the parent's entity type, so it is looked up from the parent. The `Nomination` constructor in `@openvaa/data` throws when `parentNominationId` is set without `parentNominationType`, so both must be set. `get_nominations` returns parents and children in the same fan-out, so the lookup is in memory.
    const nominationTypeById = new Map<string, string>();
    for (const row of data) {
      nominationTypeById.set(row.id, row.entity_type);
    }

    for (const row of data) {
      if (seenNominationIds.has(row.id)) continue;
      seenNominationIds.add(row.id);
      // Build nomination object from nomination-level columns
      const parentNominationId = row.parent_nomination_id;
      const parentNominationType =
        parentNominationId != null ? (nominationTypeById.get(parentNominationId) ?? null) : null;
      const nomRow = {
        id: row.id,
        name: row.name,
        short_name: row.short_name,
        info: row.info,
        color: row.color,
        image: row.image,
        sort_order: row.sort_order,
        subtype: row.subtype,
        custom_data: row.custom_data,
        election_id: row.election_id,
        constituency_id: row.constituency_id,
        election_round: row.election_round,
        election_symbol: row.election_symbol,
        parent_nomination_id: parentNominationId ?? null
      };
      const nomObj = toDataObject(nomRow, localeOptions);

      // Enforce the `Nomination` invariant that `parentNominationId` and `parentNominationType` are both set or both absent.
      // `mapRow` has no column for `parentNominationType`, so it is set here from the in-memory lookup. A parent outside this fan-out's result (for example a cross-constituency parent the RPC filtered out) cannot be resolved, so its id is dropped and the constructor does not throw.
      const nominationOut: Record<string, unknown> = {
        ...nomObj,
        entityType: row.entity_type,
        entityId: row.entity_id,
        image: imageOf(parseImageColumn(row.image, supabaseUrl, { column: 'nominations.image', id: row.id }))
      };
      if (parentNominationId != null && parentNominationType != null) {
        nominationOut.parentNominationType = parentNominationType;
      } else {
        // Either no parent (default) or unresolvable parent — clear the id to keep the invariant intact.
        nominationOut.parentNominationId = null;
      }
      nominations.push(nominationOut as AnyNominationVariantPublicData);

      // Extract and deduplicate entity
      const entityId = row.entity_id;
      if (entityId && !entityMap.has(entityId)) {
        const entityRow = {
          id: entityId,
          name: row.entity_name,
          short_name: row.entity_short_name,
          info: row.entity_info,
          color: row.entity_color,
          image: row.entity_image,
          sort_order: row.entity_sort_order,
          subtype: row.entity_subtype,
          custom_data: row.entity_custom_data
        };
        const entityObj = toDataObject(entityRow, localeOptions);
        const entityType = row.entity_type;

        // The shared DataObject fields, typed explicitly, plus the JSONB runtime guards for image and answers. Building a variant-specific object below lets the discriminated `AnyEntityVariantData` union resolve structurally, with no cast.
        const base = {
          id: entityId,
          name: entityObj.name as string | null | undefined,
          shortName: entityObj.shortName as string | null | undefined,
          info: entityObj.info as string | null | undefined,
          color: entityObj.color as Colors | null | undefined,
          order: entityObj.order as number | null | undefined,
          subtype: entityObj.subtype as string | null | undefined,
          customData: entityObj.customData as object | null | undefined,
          image: imageOf(
            parseImageColumn(row.entity_image, supabaseUrl, {
              column: 'get_nominations.entity_image',
              id: entityId
            })
          ),
          answers: parseAnswers(
            answersOf(
              parseAnswersColumn(row.entity_answers, { column: 'get_nominations.entity_answers', id: entityId })
            ) ?? null,
            localeOptions.locale,
            { resolveImage }
          )
        };

        let entity: AnyEntityVariantData;
        if (entityType === ENTITY_TYPE.Candidate) {
          // `entity_first_name` and `entity_last_name` come through a LEFT JOIN, so their type is nullable. On a candidate row they are set: `nominations.entity_type` is generated from the one entity FK that is set, and `get_nominations` filters out rows whose entity is not visible. TypeScript cannot see that, so a missing name falls back to the data model's default `''` rather than rendering "null".
          entity = {
            ...base,
            type: ENTITY_TYPE.Candidate,
            firstName: row.entity_first_name ?? '',
            lastName: row.entity_last_name ?? ''
          };
        } else if (entityType === ENTITY_TYPE.Organization) {
          entity = { ...base, type: ENTITY_TYPE.Organization, name: base.name ?? '' };
        } else if (entityType === ENTITY_TYPE.Faction) {
          entity = { ...base, type: ENTITY_TYPE.Faction };
        } else {
          entity = { ...base, type: ENTITY_TYPE.Alliance };
        }

        entityMap.set(entityId, entity);
      }
    }

    const placed = withoutUnplaceable(nominations as Array<InternalFlatNomination>);

    // Reverse-fill the parent → children id arrays. The nomination constructors populate these only for nested input (e.g. `org.data.candidates = [...]`), while the flat schema sets only the child → parent edge (`parent_nomination_id`). Without the fill, `OrganizationNomination.candidateNominationIds` is undefined, `hasCandidates` is false, and the default `hideIfMissingAnswers.candidate` setting hides every organization. Every edge type is filled: candidates of organizations and factions, factions of organizations, and organizations of alliances.
    const childIdsByParentAndType = new Map<string, Map<string, Array<string>>>();
    for (const child of placed) {
      if (!child.parentNominationId) continue;
      let typeMap = childIdsByParentAndType.get(child.parentNominationId);
      if (!typeMap) {
        typeMap = new Map();
        childIdsByParentAndType.set(child.parentNominationId, typeMap);
      }
      let ids = typeMap.get(child.entityType);
      if (!ids) {
        ids = [];
        typeMap.set(child.entityType, ids);
      }
      ids.push(child.id);
    }
    for (const parent of placed) {
      const typeMap = childIdsByParentAndType.get(parent.id);
      if (!typeMap) continue;
      const candIds = typeMap.get(ENTITY_TYPE.Candidate);
      const factionIds = typeMap.get(ENTITY_TYPE.Faction);
      const orgIds = typeMap.get(ENTITY_TYPE.Organization);
      if (candIds && (parent.entityType === ENTITY_TYPE.Organization || parent.entityType === ENTITY_TYPE.Faction)) {
        parent.candidateNominationIds = candIds;
      }
      if (factionIds && parent.entityType === ENTITY_TYPE.Organization) {
        parent.factionNominationIds = factionIds;
      }
      if (orgIds && parent.entityType === ENTITY_TYPE.Alliance) {
        parent.organizationNominationIds = orgIds;
      }
    }

    return {
      nominations: placed as Array<AnyNominationVariantPublicData>,
      entities: Array.from(entityMap.values())
    };
  }

  /**
   * Fetch entity data (candidates and/or organizations) from their respective tables.
   * Sets the `type` field based on entity table, processes answers through parseAnswers, and converts storage image paths to absolute URLs.
   */
  protected async _getEntityData(options?: GetEntitiesOptions): Promise<DPDataType['entities']> {
    const localeOptions = this.localeOptions(options?.locale);
    const supabaseUrl = constants.PUBLIC_SUPABASE_URL;
    const resolveImage = answerImageResolver(supabaseUrl);

    // Determine which entity tables to query based on entityType filter
    const types: Array<{ table: 'candidates' | 'organizations'; entityType: string }> = [];
    if (!options?.entityType || options.entityType === ENTITY_TYPE.Candidate) {
      types.push({ table: 'candidates', entityType: ENTITY_TYPE.Candidate });
    }
    if (!options?.entityType || options.entityType === ENTITY_TYPE.Organization) {
      types.push({ table: 'organizations', entityType: ENTITY_TYPE.Organization });
    }

    const results: Array<AnyEntityVariantData> = [];

    for (const { table, entityType } of types) {
      const data = await fetchAllRows(
        (from, to) => {
          let query = this.scopedFrom(table).select('*').order('sort_order').order('id');
          if (options?.id) {
            query = Array.isArray(options.id) ? query.in('id', options.id) : query.eq('id', options.id);
          }
          return query.range(from, to);
        },
        { pageSize: SUPABASE_PAGE_SIZE, label: `getEntityData (${table})` }
      );

      for (const row of data) {
        const obj = toDataObject(row as Record<string, unknown>, localeOptions);
        results.push({
          ...obj,
          type: entityType,
          image: imageOf(parseImageColumn(row.image, supabaseUrl, { column: `${table}.image`, id: row.id })),
          answers: parseAnswers(
            answersOf(parseAnswersColumn(row.answers, { column: `${table}.answers`, id: row.id })) ?? null,
            localeOptions.locale,
            { resolveImage }
          )
        } as AnyEntityVariantData);
      }
    }

    return results;
  }

  /**
   * Fetch question categories and questions via the `get_questions` RPC, which returns both result sets in one jsonb payload already filtered by election, constituency and election round in SQL. Localizes choice labels for choice-type questions and maps `category_type` to `type` on categories.
   */
  protected async _getQuestionData(options?: GetQuestionsOptions): Promise<DPDataType['questions']> {
    const localeOptions = this.localeOptions(options?.locale);
    const supabaseUrl = constants.PUBLIC_SUPABASE_URL;

    // The `get_questions` RPC accepts a single uuid per election and constituency, so arrays from the caller fan out into one call per (election, constituency) pair and the payloads are merged. Arrays do reach this read: `contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.server.ts` derives `electionId` from the candidate's own nominations, which span two elections for a candidate nominated in both, and `(voters)/(located)/+layout.ts` threads the URL's multi-valued `electionId` through. Reading only the first id would drop the other election's scoped questions.
    const electionIds = convertFilterValue(options?.electionId);
    const constituencyIds = convertFilterValue(options?.constituencyId);
    // The election round is a scalar rather than a `FilterValue`, so it adds no level to the fan-out and is passed through unchanged.
    const electionRound = options?.electionRound;

    // Not paged: `get_questions` returns one aggregated jsonb row per call, so a row cap cannot truncate it.
    const results = await Promise.all(
      electionIds.flatMap((eid) =>
        constituencyIds.map((cid) =>
          this.supabase.rpc('get_questions', {
            // `p_project_id` is required and has no SQL default, so every call passes it, including the unfiltered one.
            p_project_id: this.projectId,
            // The RPC types both filters as `string | undefined`, so null becomes undefined: omitting the key applies the SQL `DEFAULT NULL`, the same as passing null.
            p_election_id: eid ?? undefined,
            p_constituency_id: cid ?? undefined,
            p_election_round: electionRound
          })
        )
      )
    );
    const firstError = results.find((r) => r.error)?.error;
    if (firstError) throw new Error(`getQuestionData: ${firstError.message}`);

    // Union the payloads keyed by row id, so a row returned by several calls appears once. This gives OR semantics over the id arrays.
    const categoryRows = new Map<string, QuestionCategoryRow>();
    const questionRows = new Map<string, QuestionRow>();
    for (const { data } of results) {
      // reason: the RPC is declared `RETURNS jsonb`, so its generated type is the opaque `Json`; this single narrowing is the adapter's trust boundary for the payload.
      const payload = data as GetQuestionsPayload | null;
      for (const row of payload?.categories ?? []) categoryRows.set(row.id, row);
      for (const row of payload?.questions ?? []) questionRows.set(row.id, row);
    }

    const categories = [...categoryRows.values()].sort(bySortOrderThenId).map((row) => {
      const obj = toDataObject(row, localeOptions);
      return {
        ...obj,
        // QuestionCategoryData uses 'type' not 'categoryType'
        type: row.category_type,
        image: imageOf(parseImageColumn(row.image, supabaseUrl, { column: 'question_categories.image', id: row.id }))
      } as QuestionCategoryData;
    });

    // The RPC filters categories and questions independently on their own columns, so an unscoped question under a scoped category outlives its category. `Question.category` resolves through `DataRoot.getQuestionCategory`, which throws `DataNotFoundError` when the category is absent, so such an orphan is dropped here.
    const questions = [...questionRows.values()]
      .filter((row) => categoryRows.has(row.category_id))
      .sort(bySortOrderThenId)
      .map((row) => {
        const obj = toDataObject(row, localeOptions);
        // Localize choice labels for choice-type questions.
        // reason: `choices` has no stored schema, so the published `LocalizedChoice` shape is asserted; the `Array.isArray` guard is the runtime check.
        let choices = row.choices as Array<LocalizedChoice> | null;
        if (choices && Array.isArray(choices)) {
          choices = choices.map((choice) => ({
            ...choice,
            label:
              typeof choice.label === 'object' && choice.label !== null
                ? (getLocalized(choice.label, localeOptions) ?? '')
                : choice.label
          }));
        }

        // `allow_open` maps to a top-level `allowOpen`, but frontend consumers (the candidate question editor, EntityOpinions) read `customData.allowOpen`, so the column is bridged into customData. An explicit `custom_data.allowOpen` value takes precedence over the column.
        // The annotation keeps the passthrough keys (min, max, minSelections and others) indexable as `unknown`; the inferred spread type would be only `{ allowOpen: boolean }`.
        // The generated arguments, info sections and terms are stored as a list for each locale; the list of the requested locale is resolved here, and so are a ranking question's range labels.
        const localizedLists = localizeCustomDataLists(
          (obj.customData as Record<string, unknown> | undefined) ?? {},
          localeOptions
        );
        const customData: { allowOpen: boolean } & Record<string, unknown> = {
          allowOpen: (row.allow_open as boolean | null) ?? true,
          ...(row.type === 'preferenceOrder' ? localizeRangeLabels(localizedLists, localeOptions) : localizedLists)
        };

        // The bounds have no column: a number question's value range is authored in `custom_data.{ min, max }`, and the fewest and most choices a multiple-choice answer selects or ranks in `custom_data.{ minSelections, maxSelections }`. The `NumberQuestion` getters read the range, which gates `isMatchable`, and the `MultipleChoiceQuestion` getters read the selection bounds. They are lifted to top-level fields for number and multiple-choice rows only, and only when they are numbers, so the zero-range check never fires on an absent key and a ranking question with neither bound requires a complete ranking.
        let bounds: { min?: number; max?: number } | { minSelections?: number; maxSelections?: number } = {};
        if (row.type === 'number') {
          bounds = getCustomDataBounds(customData);
        } else if (row.type === 'preferenceOrder' || row.type === 'multipleChoiceCategorical') {
          const { min, max } = getCustomDataBounds(customData, { min: 'minSelections', max: 'maxSelections' });
          bounds = {
            ...(min === undefined ? {} : { minSelections: min }),
            ...(max === undefined ? {} : { maxSelections: max })
          };
        }

        // The discriminant (`type`) and the identity fields (`id`, `name`, `categoryId`) are named explicitly from the typed row and the localized `obj`, rather than left to the opaque `...obj` spread, so the object overlaps the discriminated `AnyQuestionVariantData` union. `type` is the question_type enum, and a missing localized `name` falls back to the data model's default `''`.
        return {
          ...obj,
          id: obj.id as string,
          type: row.type,
          name: (obj.name as string | null) ?? '',
          categoryId: obj.categoryId as string,
          choices,
          customData,
          ...bounds,
          image: imageOf(parseImageColumn(row.image, supabaseUrl, { column: 'questions.image', id: row.id }))
        } as AnyQuestionVariantData;
      });

    return { categories, questions };
  }
}

/**
 * Leave out the nominations the data model cannot hold, which would make it refuse all of them: a faction's whose parent is not in the result or which has no candidate, and an alliance's which has no organization. They are what an administrator gets by confirming a faction or an alliance before the nominations around it. A nomination under one left out keeps its place and loses its parent.
 * @param nominations - Every nomination of the result, its parent cleared when the result does not hold it.
 * @returns The nominations to provide, in the same order.
 */
function withoutUnplaceable(nominations: ReadonlyArray<InternalFlatNomination>): Array<InternalFlatNomination> {
  const childTypes = new Set(
    nominations.map(({ parentNominationId, entityType }) => `${parentNominationId}:${entityType}`)
  );
  function isPlaceable({ id, entityType, parentNominationId }: InternalFlatNomination): boolean {
    if (entityType === ENTITY_TYPE.Faction)
      return !!parentNominationId && childTypes.has(`${id}:${ENTITY_TYPE.Candidate}`);
    if (entityType === ENTITY_TYPE.Alliance) return childTypes.has(`${id}:${ENTITY_TYPE.Organization}`);
    return true;
  }
  const leftOut = new Set(nominations.filter((nomination) => !isPlaceable(nomination)).map(({ id }) => id));
  return nominations
    .filter(({ id }) => !leftOut.has(id))
    .map((nomination) =>
      nomination.parentNominationId && leftOut.has(nomination.parentNominationId)
        ? { ...nomination, parentNominationId: null, parentNominationType: undefined }
        : nomination
    );
}
