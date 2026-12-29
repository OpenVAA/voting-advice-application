import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
import type { CommandReply } from '#lib/commands/index.ts';
import type { TextData } from '#lib/server/admin/textPages.ts';
import type { CatalogText } from '../catalog.type';

/** What the last save of a text answered. */
export type TextReply = CommandReply<AdminCommands['saveText']>;

export type TextFormProps = {
  /**
   * What the page's load answered, of a text that the apps have.
   */
  data: TextData & { text: CatalogText };
  /**
   * What the last save answered.
   */
  form: TextReply | null;
  /**
   * Where Cancel goes.
   */
  cancelHref: string;
};
