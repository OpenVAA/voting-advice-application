import { DEFAULT_LOCALE } from '../internal';
import type { Alliance, Candidate } from '../internal';

/**
 * Creates intials for a `Candidate`.
 * @example Ben Johnson → BJ
 * @example Johan af Gran → JaG
 * @example John Maynard-Keynes → JMK
 */
export function formatInitials({ object }: { object: Candidate }): string {
  return `${object.firstName} ${object.lastName}`
    .split(/[ -]+/)
    .map((word) => `${word.substring(0, 1)}`)
    .join('');
}

/**
 * Format the full name of a `Candidate` based on first and last name. Only those two are read, so a caller may pass them without a `Candidate`.
 */
export function formatName({ object }: { object: Pick<Candidate, 'firstName' | 'lastName'> }): string {
  return `${object.firstName} ${object.lastName}`;
}

/**
 * Construct a name for an `Alliance` based on it’s member `Organization`s’ names, joined as a list in the locale's own conjunction.
 * @param object - The `Alliance` to name.
 * @param locale - The locale whose list format to use. Defaults to `DEFAULT_LOCALE`.
 */
export function formatAllianceName({ object, locale }: { object: Alliance; locale?: string }): string {
  const names = object.organizations.map((o) => o.name).filter((n) => n !== '');
  // In theory, objects should always have at least two organizations, so this check is somewhat redundant
  return names.length > 1
    ? new Intl.ListFormat(locale ?? DEFAULT_LOCALE, { style: 'short', type: 'conjunction' }).format(names)
    : (names[0] ?? '—');
}

/**
 * Construct a shortName for an `Alliance` based on it’s member `Organization`s’ shortNames.
 * @param object
 */
export function formatAllianceShortName({ object }: { object: Alliance }): string {
  const shortNames = object.organizations.map((o) => o.shortName).filter((n) => n !== '');
  // In theory, objects should always have at least two organizations, so this check is somewhat redundant
  return shortNames.length ? shortNames.join('–') : '—';
}
