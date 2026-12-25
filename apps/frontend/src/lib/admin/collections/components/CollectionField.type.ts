import type { InterchangeField } from '@openvaa/app-shared';
import type { LocalizedFieldLocale } from '#lib/admin/components/localizedField/index.ts';
import type { PickerOption } from '#lib/admin/components/picker/index.ts';
import type { AdminCollectionField } from '../collectionDescription';

export type CollectionFieldProps = {
  /**
   * The start of the control's ids.
   */
  id: string;
  /**
   * The field's key, which its inputs are posted under.
   */
  name: string;
  /**
   * The field as the interchange format describes it, which decides the control.
   */
  field: InterchangeField;
  /**
   * The field's words, and what its control is told beyond the type.
   */
  words: AdminCollectionField;
  /**
   * The value the control is filled with when it is mounted.
   */
  initial: unknown;
  /**
   * For a reference: the rows it can name.
   */
  options?: Array<PickerOption>;
  /**
   * For a localized text: the project's locales, the default first.
   */
  locales: ReadonlyArray<LocalizedFieldLocale>;
  /**
   * What is wrong with the value.
   */
  error?: string;
  /**
   * For a colour: whether the error is about its dark one. @default false
   */
  errorInDark?: boolean;
  'data-testid': string;
};
