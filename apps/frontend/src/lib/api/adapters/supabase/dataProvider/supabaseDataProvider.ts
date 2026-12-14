import {
  bySortOrderThenId,
  deriveTheme,
  discardedSettingsPaths,
  dynamicSettings,
  fetchAllRows,
  getCustomDataBounds,
  getLocalized,
  isPlainObject,
  log,
  staticSettings,
  StoredSettingsSchema,
  ThemeContrastError
} from '@openvaa/app-shared';
import { ENTITY_TYPE } from '@openvaa/data';
import { UniversalAdapter } from '#lib/api/base/universalAdapter.ts';
import { parseAnswers } from '#lib/api/utils/parseAnswers.ts';
import { contrastBackgroundsOf, ensureColors } from '#lib/utils/color/ensureColors.ts';
import { constants } from '#lib/utils/constants.ts';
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
import { parseStoredFont, parseStoredImage, parseStoredImageWithAlt } from '../utils/storageUrl';
import { toDataObject } from '../utils/toDataObject';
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

/**
 * Place the seven values `get_public_app_settings` answers at their storage paths, as a value for `StoredSettingsSchema` to validate.
 *
 * Only `access.contestantApp`, `access.contestantEditing`, `contestantApp.servedEntityTypes` and the four members of `analytics` (`trackEvents`, `enabled`, `consentMode`, `visitIdMode`) are copied, whatever else the answer carries. A `null` member is left out: the function answers `null` where nothing is stored, and the schema's members are optional, not nullable.
 * @param answer - The function's answer, narrowed to an object.
 * @returns The unvalidated stored settings, holding at most those seven members.
 */
function storedPublicSettings(answer: Record<string, unknown>): Record<string, unknown> {
  const access = isPlainObject(answer.access) ? answer.access : {};
  const contestantApp = isPlainObject(answer.contestantApp) ? answer.contestantApp : {};
  const analytics = isPlainObject(answer.analytics) ? answer.analytics : {};

  const gates: Record<string, unknown> = {};
  if (access.contestantApp != null) gates.contestantApp = access.contestantApp;
  if (access.contestantEditing != null) gates.contestantEditing = access.contestantEditing;

  const settings: Record<string, unknown> = {};
  if (Object.keys(gates).length > 0) settings.access = gates;
  if (contestantApp.servedEntityTypes != null)
    settings.contestantApp = { servedEntityTypes: contestantApp.servedEntityTypes };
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
 * The customization members `get_public_app_settings` answers for a closed project: the branding, the posters and the share image a caller who can read no settings row of it still sees.
 */
const PUBLIC_CUSTOMIZATION_KEYS = [
  'theme',
  'font',
  'favicon',
  'publisherLogo',
  'publisherName',
  'poster',
  'contestantPoster',
  'adminPoster',
  'shareImage'
] as const;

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
 * Supabase implementation of the DataProvider.
 * Implements read methods that query Supabase PostgREST and transform the raw database rows into the domain types expected by DataRoot.
 *
 * Each public `getFoo` method calls its protected `_getFoo` reader and hands on the colours of elections, entities and question categories only after `ensureColors` has parsed them and adjusted them for contrast.
 */
export class SupabaseDataProvider extends supabaseAdapterMixin(UniversalAdapter) implements DataProvider {
  /** The backgrounds of the project's theme, once `getAppCustomization` has read one; colours are adjusted for the build-time theme until then. */
  #contrastBackgrounds?: ContrastBackgrounds;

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
   * The project's default locale, from `projects.default_locale`, or `null` when the database holds no value for the project.
   * A method of the Supabase provider alone, not of the `DataProvider` interface: the value is one locale code read by the server's memo, not a data collection.
   * @throws When the RPC fails.
   */
  async getProjectDefaultLocale(): Promise<string | null> {
    const { data, error } = await this.supabase.rpc('project_default_locale', { p_project_id: this.projectId });
    if (error) throw new Error(`getProjectDefaultLocale: ${error.message}`);
    return typeof data === 'string' ? data : null;
  }

  /**
   * The analytics settings the named project stores, as `get_public_app_settings` answers them and validated by `StoredSettingsSchema` with the same parse a closed project's settings get. A member the project does not store is absent, and a refused member leaves the settings `{}`, so the deployment's values apply, except that a stored switch that is not on still answers `enabled: false` (see {@link holdAnalyticsSwitch}).
   * A method of the Supabase provider alone, read by the server's analytics memo. It reads the project the caller names rather than this provider's own, because the memo is keyed by the project each request was stamped with.
   *
   * A refusal is not reported here: the memo reads each project once a minute for the life of the process, so it reports the returned `issues` itself, once for each change.
   * @param projectId - The project to read.
   * @returns The settings, and the issues of what the parse refused, empty when nothing was.
   * @throws When the RPC fails or answers something that is not an object.
   */
  async getPublicAnalyticsSettings(
    projectId: string
  ): Promise<{ settings: NonNullable<StoredSettings['analytics']>; issues: Array<ParseIssue> }> {
    const { data, error } = await this.supabase.rpc('get_public_app_settings', { p_project_id: projectId });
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
   * The row is read with `maybeSingle`, so zero rows is a value rather than an error. A readable row is parsed and returned. Zero rows asks `project_open_for_voters` for this provider's project: `true` returns `{}`, and `false` returns the closed-project answer described below, whose `projectClosed: true` `(voters)/+layout.svelte` renders as MaintenancePage. An RPC error or a non-boolean answer throws. The RPC decides rather than the missing row because nothing creates a settings row for a project, so an open project may have none.
   *
   * Preview is decided by RLS, not by a role check. `authenticated_select_app_settings` returns the row to any grant holder of the project, so a signed-in admin or candidate gets the real voter app; anon, or a signed-in user with no grant, reads zero rows and gets the maintenance page.
   *
   * A closed project, for a caller who can read no settings row of it (anon, or a signed-in user with no grant there): the answer is `projectClosed: true` and the `access`, `analytics` and `contestantApp` roots, each built over the shipped defaults. Seven stored values are honoured, read through `get_public_app_settings` and validated by `StoredSettingsSchema` like a readable row: `access.contestantApp`, how far contestants may edit in `access.contestantEditing`, the served entity types with their registration modes in `contestantApp.servedEntityTypes`, and in `analytics` the tracking switch `trackEvents`, the project's switch `enabled` and its `consentMode` and `visitIdMode`. The two switches keep their shipped defaults from `dynamicSettings.analytics` when nothing valid is stored, and an absent mode leaves the deployment's to apply. An invalid analytics member leaves the whole `analytics` root at the shipped defaults, except that a stored switch that is not on still answers `enabled: false` (see {@link holdAnalyticsSwitch}). An invalid `servedEntityTypes` leaves the whole `contestantApp` root at the shipped defaults, is reported once with its path, and does not touch `access`. An RPC error or an answer that is not an object throws.
   *
   * Limitation: nothing else that is stored is honoured for that caller. `access.underMaintenance`, `contestantApp.questions` and every other stored setting stay at their shipped defaults on the sign-in pages of a closed project.
   *
   * The `settings` column is validated with `parseWithPartialPreserve`, so the members the schema accepts survive a malformed sibling, and a value with nothing to preserve answers `{}`. A stored analytics switch that is not on answers `enabled: false` even when the parse refused the `analytics` root it is in. The parse outcome stays inside this method: the voter loaders (for example `(voters)/elections/+page.ts`) merge the result with no status guard, so an outcome object would put `status` and `issues` into the settings.
   *
   * Notification titles and contents are localized before return.
   *
   * The admin contact is the project's explicit published contact, which `project_admin_contact` answers for this provider's project; it is read in parallel with the row on every branch. When the function answers one, `admin` is `{ email }`, that address alone and nothing else of the answer, placed over everything else, so it replaces the static `admin.email` in the settings merge. When the project has none, no `admin` member is added and the static address stays in force (a readable row's own explicit `admin.email` is kept as stored). A project admin's address is never placed here: the function answers only the explicit contact. A failed contact read, or an answer that is not an object with a string `email` that `StoredSettingsSchema`'s address schema accepts, is reported once, without the address, and leaves `admin` unset; it affects no other setting.
   */
  protected async _getAppSettings(options?: GetDataOptionsBase): Promise<DPDataType['appSettings']> {
    // Started before the row read and never rejects, so a failure costs only the contact.
    const contactRead: Promise<{ email: string } | undefined> = Promise.resolve(
      this.supabase.rpc('project_admin_contact', { p_project_id: this.projectId })
    ).then(
      ({ data: contact, error: contactError }) => {
        if (contactError) {
          log.error('getAppSettings: the project contact could not be read', { reason: contactError.message });
          return undefined;
        }
        if (contact === null) return undefined;
        // The same address schema the settings row's own `admin.email` passes, so an answer the row's parse would refuse is not placed over it.
        if (
          isPlainObject(contact) &&
          typeof contact.email === 'string' &&
          StoredSettingsSchema.shape.admin.safeParse({ email: contact.email }).success
        ) {
          return { email: contact.email };
        }
        log.error('getAppSettings: project_admin_contact answered something that is not a contact');
        return undefined;
      },
      (reason: unknown) => {
        log.error('getAppSettings: the project contact could not be read', {
          reason: reason instanceof Error ? reason.message : String(reason)
        });
        return undefined;
      }
    );
    /**
     * Place the project's public contact on a settings answer, when there is one.
     * @param answer - The settings answer of this read.
     * @returns The same answer, with `admin` replaced by the contact when the project has one.
     */
    async function withContact<TAnswer extends object>(answer: TAnswer): Promise<TAnswer> {
      const contact = await contactRead;
      return contact ? { ...answer, admin: contact } : answer;
    }

    const { data, error } = await this.scopedFrom('app_settings').select('settings').maybeSingle();

    if (error) throw new Error(`getAppSettings: ${error.message}`);

    if (!data) {
      const { data: open, error: rpcError } = await this.supabase.rpc('project_open_for_voters', {
        p_project_id: this.projectId
      });
      if (rpcError) throw new Error(`getAppSettings: ${rpcError.message}`);
      if (open === true) return withContact({});
      if (open === false) {
        const { data: publicSettings, error: settingsError } = await this.supabase.rpc('get_public_app_settings', {
          p_project_id: this.projectId
        });
        if (settingsError) throw new Error(`getAppSettings: ${settingsError.message}`);
        if (!isPlainObject(publicSettings)) {
          throw new Error('getAppSettings: get_public_app_settings returned a non-object');
        }

        // The same parse a readable row gets, so repeated modes collapse, they take their canonical order and an invalid value is rejected and reported in one place.
        const answered = storedPublicSettings(publicSettings);
        const closedOutcome = parseWithPartialPreserve<StoredSettings>(
          StoredSettingsSchema,
          answered,
          { column: 'app_settings.settings' },
          SETTINGS_PARSE_FAILURE_MESSAGE
        );
        const declared: StoredSettings = closedOutcome.value ?? {};
        const shipped = dynamicSettings.contestantApp;

        return withContact({
          projectClosed: true,
          // The whole `access` object over the shipped defaults, so that every gate is stated in this answer itself.
          access: { ...dynamicSettings.access, ...declared.access },
          // The whole root over the shipped defaults for the same reason as `access`, with the two switches and the two modes the function answers.
          analytics: { ...dynamicSettings.analytics, ...holdAnalyticsSwitch(answered.analytics, declared.analytics) },
          // The whole root for the same reason as `access`. `questions` is the shipped one: the stored one is not read for this caller. A stored `servedEntityTypes` replaces the shipped one as a whole.
          contestantApp: {
            ...shipped,
            servedEntityTypes: declared.contestantApp?.servedEntityTypes ?? shipped.servedEntityTypes
          }
        });
      }
      throw new Error('getAppSettings: project_open_for_voters returned a non-boolean');
    }

    // reason: `Partial<DynamicSettings>` is a shallow partial while the column is a deep partial merged over the shipped defaults. Aligning the declared type would change a published app-wide contract, so the cast bridges the difference.
    return this.#parseSettings(data.settings) as DPDataType['appSettings'];
  }

  /**
   * Ask whether the project is open and, when it is closed, read the public subset of its settings row, for a caller who can read no such row.
   * @param caller - The name of the calling method, for the error messages.
   * @returns The `get_public_app_settings` answer, or `undefined` when the project is open.
   * @throws When an RPC fails, the openness is not a boolean or the answer is not an object.
   */
  async #closedProjectAnswer(caller: string): Promise<Record<string, unknown> | undefined> {
    const { data: open, error: rpcError } = await this.supabase.rpc('project_open_for_voters', {
      p_project_id: this.projectId
    });
    if (rpcError) throw new Error(`${caller}: ${rpcError.message}`);
    if (open === true) return undefined;
    if (open !== false) throw new Error(`${caller}: project_open_for_voters returned a non-boolean`);

    const { data: answer, error: settingsError } = await this.supabase.rpc('get_public_app_settings', {
      p_project_id: this.projectId
    });
    if (settingsError) throw new Error(`${caller}: ${settingsError.message}`);
    if (!isPlainObject(answer)) throw new Error(`${caller}: get_public_app_settings returned a non-object`);
    return answer;
  }

  /**
   * Validate stored settings, keeping the members the schema accepts. A failed parse is reported by `parseWithPartialPreserve`, and invalid values that a successful parse dropped are reported here, both with their paths.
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

    // An absent column and a malformed value with nothing preserved both continue as the empty stored value. The helper has already reported the malformed case.
    const stored: StoredSettings = outcome.value ?? {};
    const settings: Record<string, unknown> = { ...stored };
    const analytics = holdAnalyticsSwitch(
      isPlainObject(data.settings) ? data.settings.analytics : undefined,
      stored.analytics
    );
    if (analytics) settings.analytics = analytics;
    const locale = options?.locale ?? this.locale;

    // Localize notification titles and contents.
    // `notifications` is optional in the schema, so this guard is still needed after the parse.
    if (settings.notifications && typeof settings.notifications === 'object') {
      const notifications: Record<string, unknown> = { ...stored.notifications };
      for (const key of ['contestantApp', 'voterApp'] as const) {
        const notif = stored.notifications?.[key];
        if (notif && typeof notif === 'object') {
          notifications[key] = {
            ...notif,
            title: getLocalized(notif.title, locale, this.defaultLocale),
            content: getLocalized(notif.content, locale, this.defaultLocale)
          };
        }
      }
      settings.notifications = notifications;
    }

    // reason: the declared type is wrong in two ways. `Partial<DynamicSettings>` is a shallow partial while the column is a deep partial merged over the shipped defaults, and the localisation above turns `notifications.*.title` and `.content` into plain strings where `NotificationData` declares `LocalizedString`. Aligning it would change a published app-wide contract, so the cast bridges the difference.
    return withContact(settings as DPDataType['appSettings']);
  }

  /**
   * Fetch application customization from the `app_settings.customization` JSONB column.
   *
   * The row is read with `maybeSingle`. A readable row is resolved by {@link resolveCustomization}. Zero rows asks `project_open_for_voters`, as {@link _getAppSettings} does: `true` returns `{}`; `false` reads the subset `get_public_app_settings` answers (the {@link PUBLIC_CUSTOMIZATION_KEYS}, nothing else) and resolves it the same way, so a caller who can read no settings row of a closed project, such as anon on its contestant and admin entry screens, still sees its branding and posters, and its link preview its share image. An RPC error, an answer that is not an object or a non-boolean openness throws. That path asks `project_open_for_voters` a second time per request, beside `_getAppSettings`; it serves only the entry screens of a closed project, so the call is not shared.
   */
  protected async _getAppCustomization(options?: GetAppCustomizationOptions): Promise<DPDataType['appCustomization']> {
    const { data, error } = await this.scopedFrom('app_settings').select('customization').maybeSingle();

    if (error) throw new Error(`getAppCustomization: ${error.message}`);

    if (!data) {
      const answer = await this.#closedProjectAnswer('getAppCustomization');
      if (!answer) return {};
      return this.resolveCustomization(storedPublicCustomization(answer), options);
    }

    return this.resolveCustomization(data.customization, options);
  }

  /**
   * Validate a stored customization and derive its application shape.
   *
   * The value is validated by {@link parseStoredCustomization}, which drops only the members the schema rejects. String fields, translation overrides and FAQ entries are then localized, storage image and font paths become absolute URLs (the content page heroes' through their per-locale files), and the theme is derived in both schemes. A theme that fails its contrast check, or that `deriveTheme` cannot derive for any other reason, is dropped alone and reported once, so the build-time theme applies and every other member still loads.
   * @param raw - The unvalidated stored customization.
   * @param options - The locale to localize into.
   * @returns The application customization.
   */
  protected resolveCustomization(raw: unknown, options?: GetAppCustomizationOptions): DPDataType['appCustomization'] {
    // The raw value is passed unchanged, so a `null` column parses as absent and emits no failure record.
    const stored = parseStoredCustomization(raw);
    const locale = options?.locale ?? this.locale;
    const context = { supabaseUrl: constants.PUBLIC_SUPABASE_URL, locale, defaultLocale: this.defaultLocale };

    const result: AppCustomization = {};

    // Localize string fields
    if (stored.publisherName) {
      result.publisherName = getLocalized(stored.publisherName, locale, this.defaultLocale) ?? undefined;
    }

    // Convert image storage paths to URLs and localize the posters' and partner logos' alt. The images are already validated members of the parsed value, so each parser receives its declared type with no cast.
    result.publisherLogo = parseStoredImage(stored.publisherLogo, context.supabaseUrl);
    result.poster = parseStoredImageWithAlt(stored.poster, context);
    result.contestantPoster = parseStoredImageWithAlt(stored.contestantPoster, context);
    result.adminPoster = parseStoredImageWithAlt(stored.adminPoster, context);
    result.shareImage = parseStoredImageWithAlt(stored.shareImage, context);
    result.partnerLogos = parseStoredPartnerLogos(stored.partnerLogos, context);
    result.pages = parseStoredContentPages(stored.pages, context);
    result.favicon = parseStoredImage(stored.favicon, context.supabaseUrl);
    result.font = parseStoredFont(stored.font, context.supabaseUrl);
    if (stored.theme) result.theme = deriveStoredTheme(stored.theme);

    // Localize translation overrides (each value is a LocalizedString)
    if (stored.translationOverrides) {
      const localized: Record<string, string> = {};
      for (const [key, val] of Object.entries(stored.translationOverrides)) {
        const resolved = getLocalized(val, locale, this.defaultLocale);
        if (resolved != null) localized[key] = resolved;
      }
      // reason: `TranslationKey` is a generated frontend union while the stored keys are arbitrary strings, so this narrowing cannot be decided here and no schema can validate it.
      result.translationOverrides = localized as Record<TranslationKey, string>;
    }

    // Localize FAQ entries
    if (stored.contestantAppFAQ) {
      result.contestantAppFAQ = stored.contestantAppFAQ.map((faq) => ({
        question: getLocalized(faq.question, locale, this.defaultLocale) ?? '',
        answer: getLocalized(faq.answer, locale, this.defaultLocale) ?? ''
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
      { pageSize: staticSettings.dataAdapter.pageSize, label: 'getElectionData' }
    );

    const locale = options?.locale ?? this.locale;
    const supabaseUrl = constants.PUBLIC_SUPABASE_URL;

    return data.map((row) => {
      const obj = toDataObject(row as Record<string, unknown>, locale, this.defaultLocale);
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
      { pageSize: staticSettings.dataAdapter.pageSize, label: 'getNominationCounts' }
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
    const locale = options?.locale ?? this.locale;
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
      { pageSize: staticSettings.dataAdapter.pageSize, label: 'getConstituencyData (groups)' }
    );

    const groups = groupData.map((row) => {
      const obj = toDataObject(row as Record<string, unknown>, locale, this.defaultLocale);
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
      { pageSize: staticSettings.dataAdapter.pageSize, label: 'getConstituencyData (constituencies)' }
    );

    const constituencies = constData.map((row) => {
      const obj = toDataObject(row as Record<string, unknown>, locale, this.defaultLocale);
      // Keywords: localize then split by comma+optional whitespace.
      // reason: `constituencies.keywords` is a bare locale object with no stored schema, so it is asserted rather than validated.
      const rawKeywords = row.keywords as Record<string, string> | null;
      const localizedKeywords = getLocalized(rawKeywords, locale, this.defaultLocale);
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
    const locale = options?.locale ?? this.locale;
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
          { pageSize: staticSettings.dataAdapter.pageSize, label: 'getNominationData' }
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
      const nomObj = toDataObject(nomRow, locale, this.defaultLocale);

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
        const entityObj = toDataObject(entityRow, locale, this.defaultLocale);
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
            locale,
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

    // Reverse-fill the parent → children id arrays. The nomination constructors populate these only for nested input (e.g. `org.data.candidates = [...]`), while the flat schema sets only the child → parent edge (`parent_nomination_id`). Without the fill, `OrganizationNomination.candidateNominationIds` is undefined, `hasCandidates` is false, and the default `hideIfMissingAnswers.candidate` setting hides every organization. Every edge type is filled: candidates of organizations and factions, factions of organizations, and organizations of alliances.
    const childIdsByParentAndType = new Map<string, Map<string, Array<string>>>();
    for (const child of nominations as Array<InternalFlatNomination>) {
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
    for (const parent of nominations as Array<InternalFlatNomination>) {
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
      nominations,
      entities: Array.from(entityMap.values())
    };
  }

  /**
   * Fetch entity data (candidates and/or organizations) from their respective tables.
   * Sets the `type` field based on entity table, processes answers through parseAnswers, and converts storage image paths to absolute URLs.
   */
  protected async _getEntityData(options?: GetEntitiesOptions): Promise<DPDataType['entities']> {
    const locale = options?.locale ?? this.locale;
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
        { pageSize: staticSettings.dataAdapter.pageSize, label: `getEntityData (${table})` }
      );

      for (const row of data) {
        const obj = toDataObject(row as Record<string, unknown>, locale, this.defaultLocale);
        results.push({
          ...obj,
          type: entityType,
          image: imageOf(parseImageColumn(row.image, supabaseUrl, { column: `${table}.image`, id: row.id })),
          answers: parseAnswers(
            answersOf(parseAnswersColumn(row.answers, { column: `${table}.answers`, id: row.id })) ?? null,
            locale,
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
    const locale = options?.locale ?? this.locale;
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
      const obj = toDataObject(row, locale, this.defaultLocale);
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
        const obj = toDataObject(row, locale, this.defaultLocale);
        // Localize choice labels for choice-type questions.
        // reason: `choices` has no stored schema, so the published `LocalizedChoice` shape is asserted; the `Array.isArray` guard is the runtime check.
        let choices = row.choices as Array<LocalizedChoice> | null;
        if (choices && Array.isArray(choices)) {
          choices = choices.map((choice) => ({
            ...choice,
            label:
              typeof choice.label === 'object' && choice.label !== null
                ? (getLocalized(choice.label, locale, this.defaultLocale) ?? '')
                : choice.label
          }));
        }

        // `allow_open` maps to a top-level `allowOpen`, but frontend consumers (the candidate question editor, EntityOpinions) read `customData.allowOpen`, so the column is bridged into customData. An explicit `custom_data.allowOpen` value takes precedence over the column.
        // The annotation keeps the passthrough keys (min, max, minSelections and others) indexable as `unknown`; the inferred spread type would be only `{ allowOpen: boolean }`.
        // The generated arguments, info sections and terms are stored as a list for each locale; the list of the requested locale is resolved here, and so are a ranking question's range labels.
        const localizedLists = localizeCustomDataLists(
          (obj.customData as Record<string, unknown> | undefined) ?? {},
          locale,
          this.defaultLocale
        );
        const customData: { allowOpen: boolean } & Record<string, unknown> = {
          allowOpen: (row.allow_open as boolean | null) ?? true,
          ...(row.type === 'preferenceOrder'
            ? localizeRangeLabels(localizedLists, locale, this.defaultLocale)
            : localizedLists)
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
