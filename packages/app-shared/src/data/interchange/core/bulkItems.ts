import { collectionsOf } from './format';
import type { AnyInterchangeItem, InterchangeFormat } from './format';

/**
 * An interchange document as the items of a `bulk_import` call. The items carry no project: the caller stamps `project_id` on each before the call.
 */

/** A reference to a row by external id, as `bulk_import` resolves it. */
export type BulkImportReference = { external_id: string };

/**
 * Map a parsed document to `bulk_import` items, by collection, in document order.
 *
 * A reference becomes `{ external_id }`, the form `bulk_import` resolves a relationship by, and a list of references a list of those. The references of a record, such as a nomination's election, stay external ids, which the import's own rules resolve. Every other key is carried as it is, and a key absent from the document is absent from the item, so an upsert leaves that column unchanged. No item carries a project or a row id.
 * @param format - The format.
 * @param doc - A document {@link parseInterchange} accepted.
 */
export function bulkImportItems(
  format: Pick<InterchangeFormat, 'collections'>,
  doc: object
): Record<string, Array<AnyInterchangeItem>> {
  return Object.fromEntries(
    collectionsOf(format).map(([name, { fields }]) => [
      name,
      (doc as Record<string, Array<AnyInterchangeItem>>)[name].map((item) => {
        const result = { ...item };
        for (const [key, { reference }] of Object.entries(fields)) {
          const value = item[key];
          if (!reference || value === undefined) continue;
          result[key] = Array.isArray(value) ? value.map(toReference) : toReference(value);
        }
        return result;
      })
    ])
  );
}

/** An external id as a reference. */
function toReference(externalId: unknown): BulkImportReference {
  return { external_id: externalId as string };
}
