import type { ServedEntityType } from '@openvaa/app-shared';

export type ScopeFieldsProps = {
  /**
   * The base of the ids: the limits' text boxes are `{id}-elections`, `{id}-constituencies` and `{id}-entity-types`.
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
   * The chosen elections. Bindable.
   */
  selectedElections?: Array<string>;
  /**
   * The chosen constituencies. Bindable.
   */
  selectedConstituencies?: Array<string>;
  /**
   * The chosen entity types. Bindable.
   */
  selectedEntityTypes?: Array<string>;
  /**
   * The stored elections, posted unchanged while the project has too few elections to show their limit.
   */
  initialElections: ReadonlyArray<string>;
  /**
   * The lists the limits stay within: a limit offers only what its list names, besides what is chosen already. Each is all when `null` or empty.
   */
  allowed?: {
    elections?: ReadonlyArray<string> | null;
    constituencies?: ReadonlyArray<string> | null;
    entityTypes?: ReadonlyArray<string> | null;
  };
  /**
   * A sentence shown on a limit whose `allowed` list leaves options out.
   */
  note?: string;
  /**
   * The hint shown on each limit.
   */
  hint: string;
  /**
   * The message of an `unknownScope` error, shown on the first limit shown, or `undefined`.
   */
  scopeError?: string;
  /**
   * The prefix of the limits' test ids: `{testIdPrefix}-elections`, `-constituencies` and `-entity-types`.
   */
  testIdPrefix: string;
  /**
   * The label of an entity type.
   */
  entityTypeLabel: (type: ServedEntityType) => string;
};
