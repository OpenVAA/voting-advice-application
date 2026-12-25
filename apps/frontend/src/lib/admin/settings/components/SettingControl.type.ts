import type { PickerOption } from '#lib/admin/components/picker/index.ts';
import type { SettingField } from '../settingsFields';

/** What a setting's control offers besides the field's own options. */
export type SettingChoices = {
  /** The languages the texts are written in, the default first. */
  locales: ReadonlyArray<{ code: string; name: string }>;
  /** Every language a project can offer. */
  pool: ReadonlyArray<{ code: string; name: string }>;
  /** The languages ticked in the form, out of which the default is chosen. */
  offered: ReadonlyArray<string>;
  constituencyGroups: ReadonlyArray<PickerOption>;
  elections: ReadonlyArray<PickerOption>;
  questions: ReadonlyArray<PickerOption>;
};

export type SettingControlProps = {
  /**
   * The setting.
   */
  field: SettingField;
  /**
   * The value shown.
   */
  value: unknown;
  /**
   * Called with every new value.
   */
  onChange: (value: unknown) => void;
  /**
   * The base of the control's ids. The control that takes focus has the id `settingControlId` gives.
   */
  id: string;
  /**
   * The setting's error.
   */
  error?: string;
  /**
   * The ids of what else is said of the setting, such as its default, for the control's `aria-describedby`.
   */
  describedBy?: string;
  /**
   * See {@link SettingChoices}.
   */
  choices: SettingChoices;
};
