import type { RegistrationMode, ServedEntityType } from '@openvaa/app-shared';
import type { RegistrationValue } from '../settingsForm';

export type RegistrationControlProps = {
  /**
   * The legend of the entity types.
   */
  legend: string;
  /**
   * A sentence that helps to choose, tied to the entity types.
   */
  hint?: string;
  /**
   * The error of the entity types.
   */
  error?: string;
  /**
   * The errors of the ways of registering, by entity type.
   */
  modeErrors?: Partial<Record<ServedEntityType, string>>;
  /**
   * The value shown.
   */
  value: RegistrationValue;
  /**
   * Called with every new value.
   */
  onChange: (value: RegistrationValue) => void;
  /**
   * The entity types offered. @default every one
   */
  types?: ReadonlyArray<ServedEntityType>;
  /**
   * The ways of registering offered. @default every one
   */
  modes?: ReadonlyArray<RegistrationMode>;
  /**
   * The base of the ids: the first entity type's is `{id}-first`, and the first way of registering's of a type `{id}-{type}-first`.
   */
  id: string;
  /**
   * The ids of what else is said of the entity types.
   */
  'aria-describedby'?: string;
  /**
   * The test id of the control, and the start of those of its checkboxes, `{testId}-{type}` and `{testId}-{type}-{mode}`.
   */
  testId: string;
};
