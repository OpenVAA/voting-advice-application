/**
 * A text of the applications that a project can reword.
 * - `shipped`: the text in every locale, an ICU message unless `plain`.
 * - `plain`: a sentence of an account mail, in which only `{name}` placeholders have a meaning.
 * - `maxLength`, `singleLine`: what a mail takes; a text that breaks it is not used there.
 */
export type CatalogText = {
  shipped: Record<string, string>;
  plain?: true;
  maxLength?: number;
  singleLine?: true;
};

/** Every text a project can reword, by its key. */
export type TextCatalog = Record<string, CatalogText>;
