import { contrastBackgroundsOf, ensureColors } from '#lib/utils/color/ensureColors.ts';
import { UniversalAdapter } from './universalAdapter';
import type { DataObjectData } from '@openvaa/data';
import type { ContrastBackgrounds } from '#lib/utils/color/ensureColors.ts';
import type { DataProvider, DPReturnType } from './dataProvider.type';
import type { DPDataType } from './dataTypes';
import type {
  GetAppCustomizationOptions,
  GetConstituenciesOptions,
  GetDataOptionsBase,
  GetElectionsOptions,
  GetEntitiesOptions,
  GetNominationsOptions,
  GetQuestionsOptions
} from './getDataOptions.type';

/**
 * The abstract base class that all universal `DataProvider`s should extend. It implements error handling and pre-processing of raw data before it is provided to the `DataRoot`, such as color constrast enhancements.
 *
 * The subclasses must implement the protected `_getFoo` methods paired with each public `getFoo` method.
 */
export abstract class UniversalDataProvider extends UniversalAdapter implements DataProvider {
  /** The backgrounds of the project's theme, once `getAppCustomization` has read one; colours are adjusted for the build-time theme until then. */
  #contrastBackgrounds?: ContrastBackgrounds;

  /////////////////////////////////////////////////////////////////////
  // PUBLIC DATA GETTERS
  /////////////////////////////////////////////////////////////////////

  // The options are FORWARDED. This wrapper used to declare no parameter and call `_getAppSettings()` with none, so the Supabase implementation's `options?.locale ?? this.locale` had no first arm and every notification banner in the app was localized against the adapter's construction locale alone. Its six siblings below always forwarded theirs; this one was the outlier, and the `DataProvider` interface has declared the parameter all along (`dataProvider.type.ts`).
  getAppSettings(options?: GetDataOptionsBase): DPReturnType<'appSettings'> {
    return this._getAppSettings(options);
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

  getEntityData(options?: GetEntitiesOptions): DPReturnType<'entities'> {
    return this._getEntityData(options).then((data) => this.ensureColors(data));
  }

  getQuestionData(options?: GetQuestionsOptions): DPReturnType<'questions'> {
    return this._getQuestionData(options).then(({ categories, ...rest }) => ({
      categories: this.ensureColors(categories),
      ...rest
    }));
  }

  /////////////////////////////////////////////////////////////////////
  // UTILITIES
  /////////////////////////////////////////////////////////////////////

  /**
   * Call `ensureColors` for all the objects in the array to ensure their contrast values, on the project theme's backgrounds when `getAppCustomization` has read one.
   * @param objects
   */
  ensureColors<TData extends DataObjectData>(objects: Array<TData>): Array<TData> {
    return objects.map((o) => (o.color ? { ...o, color: ensureColors(o.color, this.#contrastBackgrounds) } : o));
  }

  /////////////////////////////////////////////////////////////////////
  // PROTECTED INTERNAL GETTERS TO BE IMPLEMENTED BY SUBCLASSES
  /////////////////////////////////////////////////////////////////////

  protected abstract _getAppSettings(options?: GetDataOptionsBase): Promise<DPDataType['appSettings']>;
  protected abstract _getAppCustomization(
    options?: GetAppCustomizationOptions
  ): Promise<DPDataType['appCustomization']>;
  protected abstract _getElectionData(options?: GetElectionsOptions): Promise<DPDataType['elections']>;
  protected abstract _getConstituencyData(options?: GetConstituenciesOptions): Promise<DPDataType['constituencies']>;
  protected abstract _getNominationData(options?: GetNominationsOptions): Promise<DPDataType['nominations']>;
  protected abstract _getEntityData(options?: GetEntitiesOptions): Promise<DPDataType['entities']>;
  protected abstract _getQuestionData(options?: GetQuestionsOptions): Promise<DPDataType['questions']>;
}
