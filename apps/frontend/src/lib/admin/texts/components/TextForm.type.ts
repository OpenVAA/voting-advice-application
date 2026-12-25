import type { TextData, TextReply } from '#lib/server/admin/textPages.ts';
import type { CatalogText } from '../catalog.type';

export type TextFormProps = {
  /**
   * What the page's load answered, of a text that the apps have.
   */
  data: TextData & { text: CatalogText };
  /**
   * What the page's `save` action last answered.
   */
  form: TextReply | null;
  /**
   * Where Cancel goes.
   */
  cancelHref: string;
};
