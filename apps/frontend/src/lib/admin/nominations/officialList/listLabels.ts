import { translate } from '#lib/i18n/index.ts';
import { fullNameOf } from './compareList';
import type { LocalizedString } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';
import type { ListRow, OfficialListData } from './officialList.type';

/** What the page calls the project's candidates, constituencies and parties. */
export type ListLabels = {
  /** A candidate's full name, or a dash for one without. */
  candidateName: (id: string) => string;
  /** A constituency's or party's name, or a dash for one without. An empty string when there is none of the id. */
  valueName: (id: string | null | undefined) => string;
  /** The constituency and party of each of a candidate's nominations in one line, which tells two of one name apart. Empty for a candidate without any. */
  nominationLine: (candidateId: string) => string;
};

/**
 * The names of what a list is compared with.
 * @param data - What the list is compared with.
 * @param locale - The language of the names.
 */
export function listLabelsOf(data: OfficialListData, locale: string): ListLabels {
  function nameOf({ name, short_name }: { name: LocalizedString | null; short_name: LocalizedString | null }): string {
    return translate(name, locale) || translate(short_name, locale) || '–';
  }

  const candidates = new Map(data.candidates.map((candidate) => [candidate.id, fullNameOf(candidate)]));
  const values = new Map([...data.constituencies, ...data.organizations].map((item) => [item.id, nameOf(item)]));
  const nominations = Map.groupBy(data.nominations, ({ candidate_id }) => candidate_id);

  function valueName(id: string | null | undefined): string {
    return values.get(id ?? '') ?? '';
  }

  return {
    candidateName: (id) => candidates.get(id) || '–',
    valueName,
    nominationLine: (candidateId) =>
      (nominations.get(candidateId) ?? [])
        .map(({ constituency_id, organization_id }) =>
          [valueName(constituency_id), valueName(organization_id)].filter(Boolean).join(', ')
        )
        .join('; ')
  };
}

/** What a row is called: its person's name, or its number for a row without one. */
export function rowNameOf(
  { name, index }: ListRow,
  t: (key: TranslationKey, params?: Record<string, unknown>) => string
): string {
  return name || t('adminApp.officialList.rowNumber', { row: index + 1 });
}
