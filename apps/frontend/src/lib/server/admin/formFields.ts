/**
 * The version a form was loaded with, as received.
 * @param form - The posted form.
 * @param field - The field that carries the version.
 * @returns The version, or null when the field is absent or blank.
 */
export function versionOf(form: FormData, field = 'expectedVersion'): string | null {
  const value = form.get(field);
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}
