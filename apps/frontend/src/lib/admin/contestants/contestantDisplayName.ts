import { translate } from '#lib/i18n/index.ts';
import type { ContestantListRow, LocalizedString, ServedEntityType } from '@openvaa/app-shared';

/** The names a contestant can hold: a candidate's person names, an organization's localized name and short name. */
export interface ContestantNames {
  firstName?: string | null;
  lastName?: string | null;
  name?: LocalizedString | null;
  shortName?: LocalizedString | null;
}

/**
 * A contestant's name as the Admin App shows it, never empty.
 *
 * - A candidate: the first and last name, whichever of them have text.
 * - An organization: the name in the locale, or in another locale when it has none there; else the short name the same way.
 * - `noName` when nothing has text, as for an organization an identity provider registered before it was named.
 * @param type - The entity type.
 * @param names - The names.
 * @param locale - The locale.
 * @param noName - The text for a contestant without a name.
 * @returns The name.
 */
export function contestantDisplayName(
  type: ServedEntityType,
  names: ContestantNames,
  locale: string | null | undefined,
  noName: string
): string {
  const text =
    type === 'candidate'
      ? [names.firstName, names.lastName]
          .map((part) => part?.trim())
          .filter(Boolean)
          .join(' ')
      : translate(names.name, locale).trim() || translate(names.shortName, locale).trim();
  return text || noName;
}

/**
 * The {@link contestantDisplayName} of a row of the contestant list.
 * @param type - The entity type of the row.
 * @param row - The row's names.
 * @param locale - The locale.
 * @param noName - The text for a contestant without a name.
 * @returns The name.
 */
export function contestantRowName(
  type: ServedEntityType,
  {
    first_name,
    last_name,
    name,
    short_name
  }: Pick<ContestantListRow, 'first_name' | 'last_name' | 'name' | 'short_name'>,
  locale: string | null | undefined,
  noName: string
): string {
  return contestantDisplayName(
    type,
    { firstName: first_name, lastName: last_name, name, shortName: short_name },
    locale,
    noName
  );
}
