import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
import type { CommandReply } from '#lib/commands/index.ts';
import type { SettingsGroupData } from '#lib/server/admin/settingsPages.ts';
import type { SettingsGroup } from '../settingsFields';

/** What the last save of a group answered. */
export type SettingsReply = CommandReply<AdminCommands['saveSettings']>;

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
   * What the last save answered.
   */
  form: SettingsReply | null;
  /**
   * Where Cancel goes.
   */
  cancelHref: string;
};
