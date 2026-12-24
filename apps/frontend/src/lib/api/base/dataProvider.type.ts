import type { DPDataType } from './dataTypes';
import type {
  GetAppCustomizationOptions,
  GetConstituenciesOptions,
  GetDataOptionsBase,
  GetElectionsOptions,
  GetEntitiesOptions,
  GetNominationCountsOptions,
  GetNominationsOptions,
  GetQuestionsOptions
} from './getDataOptions.type';

/**
 * The `DataProvider` interface defines the core app API calls for getting settings and data.
 */
export interface DataProvider {
  /**
   * Get the application settings, which are combined with local settings to get the effective settings.
   * @returns A `Promise` resolving to `DynamicSettings`.
   * @throws Error on failure.
   */
  getAppSettings: (options?: GetDataOptionsBase) => DPReturnType<'appSettings'>;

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
   * @param options - Possible options for the read.
   * @returns A `Promise` resolving to one count for each combination that has at least one nomination.
   * @throws Error on failure.
   */
  getNominationCounts: (options?: GetNominationCountsOptions) => DPReturnType<'nominationCounts'>;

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
}

/**
 * The type of the return value of the data getter methods.
 */
export type DPReturnType<TCollection extends keyof DPDataType> = Promise<DPDataType[TCollection]>;
