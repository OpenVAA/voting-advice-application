import { localizeRow } from './localizeRow';
import { mapRow } from './mapRow';
import type { PickLocalizedOptions } from '@openvaa/core';

/**
 * Fields that are localized on every DataObject table.
 * These are JSONB locale-keyed objects in the database (e.g. `{"en": "Hello"}`).
 */
const STANDARD_LOCALIZED_FIELDS = ['name', 'short_name', 'info'];

/**
 * Transform a raw database row into a domain object by:
 *   1. Localizing standard fields (name, short_name, info) — resolving JSONB locale objects to plain strings with `localizeRow`.
 *   2. Mapping snake_case column names to camelCase properties via COLUMN_MAP.
 *
 * This is the shared pipeline used by all SupabaseDataProvider read methods.
 *
 * @param row - Raw database row from PostgREST/Supabase query
 * @param options - The requested and the default locale, and the locales a value may be picked in: the adapter's `localeOptions`.
 */
export function toDataObject<TRow extends Record<string, unknown> = Record<string, unknown>>(
  row: TRow,
  options: Required<PickLocalizedOptions>
): Record<string, unknown> {
  return mapRow(localizeRow(row, STANDARD_LOCALIZED_FIELDS, options));
}
