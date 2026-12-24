import type { Template } from '../../src/template/types';

/**
 * The `fixed` rows a template declares for a table.
 * @param template - The template.
 * @param table - The table's name, which is also the template's fragment key.
 * @returns The rows, or an empty array when the template declares none.
 */
export function fixedRows(template: Template, table: string): Array<Record<string, unknown>> {
  return (template as Record<string, { fixed?: Array<Record<string, unknown>> } | undefined>)[table]?.fixed ?? [];
}

/**
 * The first fixed `app_settings` row of a template.
 * @param template - The template.
 * @returns The row.
 * @throws Error when the template declares no `app_settings` row.
 */
export function settingsRow(template: Template): Record<string, unknown> {
  const [row] = fixedRows(template, 'app_settings');
  if (!row) throw new Error('the template has no app_settings.fixed[0]');
  return row;
}
