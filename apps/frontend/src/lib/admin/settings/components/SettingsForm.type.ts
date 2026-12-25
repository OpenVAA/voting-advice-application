import type { SettingsGroupData, SettingsReply } from '#lib/server/admin/settingsPages.ts';
import type { SettingsGroup } from '../settingsFields';

export type SettingsFormProps = {
  /**
   * The group of settings.
   */
  group: SettingsGroup;
  /**
   * What the page's load answered.
   */
  data: SettingsGroupData;
  /**
   * What the page's `save` action last answered.
   */
  form: SettingsReply | null;
  /**
   * Where Cancel goes.
   */
  cancelHref: string;
};
