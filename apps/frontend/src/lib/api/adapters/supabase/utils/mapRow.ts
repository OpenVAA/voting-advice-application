import { COLUMN_MAP } from '@openvaa/supabase-types';

/**
 * Map a snake_case database row to a camelCase domain object.
 * Columns in COLUMN_MAP are renamed; unmapped columns pass through unchanged.
 *
 * Note: RLS is responsible for preventing sensitive data leakage, not the mapper.
 */
export function mapRow<TRow extends Record<string, unknown>>(row: TRow): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    const mappedKey = (COLUMN_MAP as Record<string, string>)[key] ?? key;
    result[mappedKey] = value;
  }
  return result;
}

/**
 * Map an array of snake_case database rows to camelCase domain objects.
 *
 * NB. It has no production call site: read mapping goes through `toDataObject`, which localizes first and then calls `mapRow` per row.
 */
export function mapRows<TRow extends Record<string, unknown>>(rows: Array<TRow>): Array<Record<string, unknown>> {
  return rows.map(mapRow);
}
