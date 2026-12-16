import type { DynamicSettings } from '@openvaa/app-shared';
import type {
  AnyEntityVariantData,
  AnyNominationVariantPublicData,
  AnyQuestionVariantData,
  ConstituencyData,
  ConstituencyGroupData,
  ElectionData,
  QuestionCategoryData
} from '@openvaa/data';
import type { AppCustomization } from '#lib/contexts/app/index.ts';

/**
 * The data types of the collections that `DataProvider` provides.
 */
export type DPDataType = {
  appSettings: Partial<DynamicSettings> & DerivedAppSettings;
  appCustomization: AppCustomization;
  elections: Array<ElectionData>;
  constituencies: {
    groups: Array<ConstituencyGroupData>;
    constituencies: Array<ConstituencyData>;
  };
  nominations: {
    nominations: Array<AnyNominationVariantPublicData>;
    entities: Array<AnyEntityVariantData>;
  };
  entities: Array<AnyEntityVariantData>;
  questions: {
    categories: Array<QuestionCategoryData>;
    questions: Array<AnyQuestionVariantData>;
  };
};
