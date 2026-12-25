/**
 * A moment as the Admin App prints it: its date and its time to the minute.
 * @param value - An ISO timestamp.
 * @param locale - The language of the interface.
 */
export function formatDateTime(value: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}
