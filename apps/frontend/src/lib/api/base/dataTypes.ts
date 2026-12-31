import type { DynamicSettings } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type {
  AnyEntityVariantData,
  AnyNominationVariantPublicData,
  AnyQuestionVariantData,
  ConstituencyData,
  ConstituencyGroupData,
  ElectionData,
  EntityType,
  QuestionCategoryData
} from '@openvaa/data';
import type { AppCustomization } from '#lib/contexts/app/index.ts';

/**
 * The number of confirmed, published nominations of one entity type in one constituency of one election round.
 */
/** Where a candidate or a party is nominated: one confirmed, published nomination. */
export type NominationPlace = { nominationId: Id; electionId: Id; constituencyId: Id };

export type NominationCount = {
  /**
   * The election the nominations are for.
   */
  electionId: Id;
  /**
   * The constituency the nominations are in.
   */
  constituencyId: Id;
  /**
   * The type of the nominated entities.
   */
  entityType: EntityType;
  /**
   * The election round, 1 when the nomination names none.
   */
  electionRound: number;
  /**
   * The number of nominations.
   */
  count: number;
};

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
  nominationCounts: Array<NominationCount>;
  nominationPlaces: Array<NominationPlace>;
  entities: Array<AnyEntityVariantData>;
  questions: {
    categories: Array<QuestionCategoryData>;
    questions: Array<AnyQuestionVariantData>;
  };
};
