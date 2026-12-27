/**
 * A calendar day as the Admin App prints it. A day has no time zone, so it is written as it is stored.
 * @param value - The day, `YYYY-MM-DD`.
 * @param locale - The language of the interface.
 * @param dateStyle - How long the date is written. Default: `medium`
 */
export function formatDay(value: string, locale: string, dateStyle: 'medium' | 'long' = 'medium'): string {
  return new Intl.DateTimeFormat(locale, { dateStyle, timeZone: 'UTC' }).format(new Date(value));
}
