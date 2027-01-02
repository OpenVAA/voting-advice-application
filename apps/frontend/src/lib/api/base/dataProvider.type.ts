import type { StoredSettings } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { EntityType } from '@openvaa/data';
import type { StoredProjectLocales } from '#lib/i18n/projectLocales.ts';
import type { DPDataType } from './dataTypes';
import type {
  GetAppCustomizationOptions,
  GetConstituenciesOptions,
  GetElectionsOptions,
  GetEntitiesOptions,
  GetNominationsOptions,
  GetQuestionsOptions
} from './getDataOptions.type';
import type { ParseIssue } from './parseIssue.type';

/**
 * The `DataProvider` interface defines the core app API calls for getting settings and data.
 */
export interface DataProvider {
  /**
   * Get the application settings, which are combined with local settings to get the effective settings.
   * @returns A `Promise` resolving to `DynamicSettings`.
   * @throws Error on failure.
   */
  getAppSettings: () => DPReturnType<'appSettings'>;

  /**
   * Get application customization options, including overriden translations.
   * @returns A Promise with `AppSettings` or `undefined` if the data source is not available.
   * @returns A `Promise` resolving to `AppCustomization`.
   * @throws Error on failure.
   */
  getAppCustomization: (options?: GetAppCustomizationOptions) => DPReturnType<'appCustomization'>;

  /**
   * Get `ElectionData` for providing to the `DataRoot`.
   * @param options - Possible options for filtering the data.
   * @returns A `Promise` resolving to the data.
   * @throws Error on failure.
   */
  getElectionData: (options?: GetElectionsOptions) => DPReturnType<'elections'>;

  /**
   * Get `ConstituencyGroupData` and `ConstituencyData` for providing to the `DataRoot`.
   * @param options - Possible options for filtering the data. The possible `id` filter is only applied to the `Constituency Groups`. NB. `Constituency`s are not necessarily filtered because, we cannot easily check if they belong to a group due to possible `parent` relationships.
   * @returns A `Promise` resolving to the data.
   * @throws Error on failure.
   */
  getConstituencyData: (options?: GetConstituenciesOptions) => DPReturnType<'constituencies'>;

  /**
   * Get `AnyNominationVariantPublicData` and linked `AnyEntityVariantData` for providing to the `DataRoot`.
   * @param options - Possible options for filtering the data.
   * @returns A `Promise` resolving to the data.
   * @throws Error on failure.
   */
  getNominationData: (options?: GetNominationsOptions) => DPReturnType<'nominations'>;

  /**
   * Count the confirmed, published nominations per election, constituency, entity type and election round. The counts carry no identities. They serve the selection pages, which run before the nominations themselves are loaded.
   * @returns A `Promise` resolving to one count for each combination that has at least one nomination.
   * @throws Error on failure.
   */
  getNominationCounts: () => DPReturnType<'nominationCounts'>;

  /**
   * Get where a candidate or party is nominated: the election and constituency of each of its confirmed nominations.
   * @returns A `Promise` resolving to the places, empty when it is nominated nowhere.
   * @throws Error on failure.
   */
  getNominationPlaces: (options: { entityType: EntityType; entityId: Id }) => DPReturnType<'nominationPlaces'>;

  /**
   * Get the ids of the rows that short ids of an address name.
   * @param shortIds - Short ids in their stored form.
   * @returns A `Promise` resolving to an object of each short id and its id, without the ones that name no row the caller may read.
   * @throws Error on failure.
   */
  getIdsOfShortIds: (shortIds: ReadonlyArray<string>) => Promise<Record<string, Id>>;

  /**
   * Get `AnyEntityVariantData` for providing to the `DataRoot`.
   * @param options - Possible options for filtering the data. NB. If the `id` filter is defined, the `entityType` filter must also be defined.
   * @returns A `Promise` resolving to the data.
   * @throws Error on failure.
   */
  getEntityData: (options?: GetEntitiesOptions) => DPReturnType<'entities'>;

  /**
   * Get `QuestionCategoryData` and `AnyQuestionVariantData` for providing to the `DataRoot`.
   * @param options - Possible options for filtering the data.
   * @returns A `Promise` resolving to the data.
   * @throws Error on failure.
   */
  getQuestionData: (options?: GetQuestionsOptions) => DPReturnType<'questions'>;

  /**
   * The project's own locale settings as stored, or `null` when there is no such project.
   * @throws Error on failure.
   */
  getProjectLocaleSettings: () => Promise<StoredProjectLocales | null>;

  /**
   * The analytics settings the project stores, readable without a session. A member the project does not store is absent, and a refused member leaves the settings `{}`, so the deployment's values apply, except that a stored switch that is not on still answers `enabled: false`.
   *
   * A refusal is not reported here: the server's memo reads each project once a minute for the life of the process, so it reports the returned `issues` itself, once for each change.
   * @returns The settings, and the issues of what was refused, empty when nothing was.
   * @throws Error on failure.
   */
  getPublicAnalyticsSettings: () => Promise<{
    settings: NonNullable<StoredSettings['analytics']>;
    issues: Array<ParseIssue>;
  }>;
}

/**
 * The type of the return value of the data getter methods.
 */
export type DPReturnType<TCollection extends keyof DPDataType> = Promise<DPDataType[TCollection]>;
