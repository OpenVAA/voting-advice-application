import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
import type { CommandReply } from '#lib/commands/index.ts';
import type { SettingsPageData } from '#lib/server/admin/settingsPages.ts';

/** What the last save answered. */
export type SettingsReply = CommandReply<AdminCommands['saveSettingsGroups']>;

export type SettingsFormProps = {
  /**
   * What the page's load answered.
   */
  data: SettingsPageData;
  /**
   * What the last save answered.
   */
  form: SettingsReply | null;
  /**
   * Where Cancel goes.
   */
  cancelHref: string;
  /**
   * The text searched for. Bindable. @default ''
   */
  search?: string;
  /**
   * The groups opened (`true`) or folded (`false`) by hand, by id. Bindable. @default {}
   */
  openByHand?: Record<string, boolean>;
};
