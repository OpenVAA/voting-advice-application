import { translate } from '#lib/i18n/index.ts';
import { t } from '#lib/i18n/wrapper.ts';
import type { EntityNames, LocalizedString, PendingTask } from '@openvaa/app-shared';

/** The names an entity holds now, as a name-change row carries them. */
type CurrentNames = Extract<PendingTask, { kind: 'name-change' }>['current'];

/**
 * A localized or plain name in a locale, or `noName` when it has none.
 * @param value - The name.
 * @param locale - The locale.
 * @param noName - The text for a missing name.
 * @returns The text.
 */
export function nameText(value: string | LocalizedString | null | undefined, locale: string, noName: string): string {
  return translate(value, locale) || noName;
}

/**
 * An entity's names as one line: a candidate's first and last name, an organization's name with its short name.
 * @param names - The names.
 * @param locale - The locale.
 * @param noName - The text for a missing name.
 * @returns The line.
 */
export function namesText(names: EntityNames | CurrentNames, locale: string, noName: string): string {
  if ('first_name' in names) return [names.first_name, names.last_name].filter(Boolean).join(' ') || noName;
  const name = nameText(names.name, locale, noName);
  const short = names.short_name ? translate(names.short_name, locale) : '';
  return short ? t('adminApp.pendingTasks.nameWithShort', { name, short }) : name;
}

/**
 * What a queue row is about, in one short line: a requested parent's name and election, a party's name, a contestant's name or an entity's current names.
 * @param row - The row.
 * @param locale - The locale.
 * @param noName - The text for a missing name.
 * @returns The line.
 */
export function rowSubject(row: PendingTask, locale: string, noName: string): string {
  switch (row.kind) {
    case 'requested-party':
    case 'requested-alliance':
      return t('adminApp.pendingTasks.subject.group', {
        name: row.requested_name,
        election: nameText(row.election.name, locale, noName)
      });
    case 'provisional':
      return nameText(row.name, locale, noName);
    case 'unconfirmed':
      return nameText(row.contestant_name, locale, noName);
    case 'name-change':
      return namesText(row.current, locale, noName);
  }
}
