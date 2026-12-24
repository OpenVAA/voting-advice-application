/**
 * The module `vite.textCatalog.ts` generates, in ambient form: every text a project can reword, in every locale. It is the server's alone.
 */

declare module 'virtual:openvaa/text-catalog' {
  import type { TextCatalog } from '#lib/admin/texts/catalog.type.ts';

  export const TEXT_CATALOG: TextCatalog;
}
