import type { ServedEntityType } from '@openvaa/app-shared';

export type ScopeFieldsProps = {
  /**
   * The base of the ids: the groups are `{id}-elections`, `{id}-constituencies` and `{id}-entity-types`, each filter's field the group's id with `-first`.
   */
  id: string;
  /**
   * The project's elections, in stored order, each named in the UI locale.
   */
  elections: ReadonlyArray<{ id: string; name: string }>;
  /**
   * The project's constituencies, in stored order, each named in the UI locale.
   */
  constituencies: ReadonlyArray<{ id: string; name: string }>;
  /**
   * The checked elections. Bindable.
   */
  selectedElections?: Array<string>;
  /**
   * The checked constituencies. Bindable.
   */
  selectedConstituencies?: Array<string>;
  /**
   * The checked entity types. Bindable.
   */
  selectedEntityTypes?: Array<string>;
  /**
   * The stored elections, posted unchanged while the project has too few elections to show their group.
   */
  initialElections: ReadonlyArray<string>;
  /**
   * The lists the filters stay within: a filter offers only what its list names, besides what is chosen already. Each is all when `null` or empty.
   */
  allowed?: {
    elections?: ReadonlyArray<string> | null;
    constituencies?: ReadonlyArray<string> | null;
    entityTypes?: ReadonlyArray<string> | null;
  };
  /**
   * A sentence shown on a filter whose `allowed` list leaves options out.
   */
  note?: string;
  /**
   * The hint shown on each group.
   */
  hint: string;
  /**
   * The message of an `unknownScope` error, shown on the first group shown, or `undefined`.
   */
  scopeError?: string;
  /**
   * The prefix of the groups' test ids: `{testIdPrefix}-elections`, `-constituencies` and `-entity-types`.
   */
  testIdPrefix: string;
  /**
   * The label of an entity type.
   */
  entityTypeLabel: (type: ServedEntityType) => string;
};
