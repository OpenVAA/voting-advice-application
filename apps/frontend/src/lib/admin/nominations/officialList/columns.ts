import { PERSONAL_IDENTIFIER_KINDS } from '@openvaa/app-shared';
import { textKey } from '#lib/utils/text/textKey.ts';
import { normalizeDates } from './normalize';
import { LIST_CRITERIA, LIST_FIELDS } from './officialList.type';
import type { ColumnMapping, ListCriterion, ListField, ListRow, ListTable } from './officialList.type';

/**
 * Which column of an official list holds what: the guess from its header, and the rows it gives.
 */

/**
 * Guess which column holds what, by the header's words. No column is given to two fields, and a name in one column is not guessed beside one in two.
 */
export function guessMapping(header: ReadonlyArray<string>): ColumnMapping {
  const headers = header.map(textKey);
  const mapping: ColumnMapping = {};
  const taken = new Set<number>(headers.flatMap((text, index) => (holdsIdentityCodes(text) ? [index] : [])));
  // A header that is the word itself goes before one that holds it.
  for (const fits of [
    (text: string, word: string) => text === word,
    (text: string, word: string) => ` ${text} `.includes(` ${word} `)
  ])
    for (const field of GUESS_ORDER) {
      if (mapping[field] !== undefined) continue;
      const column = headers.findIndex(
        (text, index) => !taken.has(index) && HEADER_WORDS[field].some((word) => fits(text, word))
      );
      if (column < 0) continue;
      mapping[field] = column;
      taken.add(column);
    }
  if (mapping.name !== undefined && mapping.first_name !== undefined && mapping.last_name !== undefined)
    delete mapping.name;
  return mapping;
}

/** The fields that say who a row is about. */
const PERSON_FIELDS = [
  ...PERSONAL_IDENTIFIER_KINDS,
  'external_id',
  'name',
  'first_name',
  'last_name'
] as const satisfies ReadonlyArray<ListField>;

/** A date or a personal number: digits, and no words between them. */
const PERSONAL_NUMBER = /\d[\d./ -]{4,}\d/;

/**
 * Whether the first row of a file names its columns, and is not the first person of a list without a header. It has to name a column about the person, since a party's own name can hold the word "party", and to hold no date or identity code.
 */
export function isHeaderRow(header: ReadonlyArray<string>): boolean {
  const mapping = guessMapping(header);
  return (
    (PERSON_FIELDS.some((field) => mapping[field] !== undefined) ||
      header.some((text) => holdsIdentityCodes(textKey(text)))) &&
    !header.some((text) => PERSONAL_NUMBER.test(text))
  );
}

/** The criteria a mapping gives, in their order. */
export function criteriaOf(mapping: ColumnMapping): Array<ListCriterion> {
  return LIST_CRITERIA.filter((criterion) =>
    criterion === 'name'
      ? mapping.name !== undefined || mapping.last_name !== undefined
      : mapping[criterion] !== undefined
  );
}

/** Whether the list tells candidates apart: by an identifier other than the birth date, or by the name. */
export function identifiesPeople(criteria: ReadonlyArray<ListCriterion>): boolean {
  return criteria.some((criterion) => ['other', 'external_id', 'name'].includes(criterion));
}

/** The mapping as it is remembered for the next list: the header's text by field. */
export function headersOf(mapping: ColumnMapping, header: ReadonlyArray<string>): Partial<Record<ListField, string>> {
  return Object.fromEntries(
    Object.entries(mapping).flatMap(([field, column]) => (header[column] ? [[field, textKey(header[column])]] : []))
  );
}

/** The columns of a remembered mapping in another header, or undefined when a column is not there. */
export function columnsOf(
  headers: Partial<Record<string, string>>,
  header: ReadonlyArray<string>
): ColumnMapping | undefined {
  const texts = header.map(textKey);
  const mapping: ColumnMapping = {};
  for (const field of LIST_FIELDS) {
    const text = headers[field];
    if (text === undefined) continue;
    const column = texts.indexOf(text);
    if (column < 0) return undefined;
    mapping[field] = column;
  }
  return Object.keys(mapping).length ? mapping : undefined;
}

/** Whether a cell of the birth date column is an age in full years. */
export function isAge(text: string): boolean {
  return /^\d{1,3}$/.test(text.trim());
}

/** The rows of a list, with its dates in one notation. A birth date that is none is left as it was written: an age is looked up as one, and anything else matches nobody. */
export function rowsOf({ rows }: ListTable, mapping: ColumnMapping): Array<ListRow> {
  function cell(row: Array<string>, field: ListField): string | undefined {
    const column = mapping[field];
    return column === undefined ? undefined : (row[column] ?? '').trim();
  }
  const dates = normalizeDates(rows.map((row) => cell(row, 'birth_date') ?? ''));
  return rows.map((row, index) => {
    const first_name = cell(row, 'first_name') ?? '';
    const last_name = cell(row, 'last_name') ?? '';
    const birthDate = cell(row, 'birth_date');
    return {
      index,
      name: cell(row, 'name') ?? `${first_name} ${last_name}`.trim(),
      ...(last_name && { parts: { first_name, last_name } }),
      identifiers: {
        ...(birthDate !== undefined && { birth_date: dates[index] ?? birthDate }),
        ...(mapping.other !== undefined && { other: cell(row, 'other') })
      },
      externalId: cell(row, 'external_id'),
      constituency: cell(row, 'constituency'),
      party: cell(row, 'party'),
      symbol: cell(row, 'symbol')
    };
  });
}

/** Words of a header that holds personal identity codes. Such a column is given to no field by the guess: identity codes are not kept, so they would match nobody, and they need not leave the file. */
const IDENTITY_CODE_WORDS: ReadonlyArray<string> = [
  'hetu',
  'henkilotunnus',
  'henkilotunniste',
  'personbeteckning',
  'personnummer',
  'isikukood',
  'cpr',
  'identity code',
  'personal id',
  'national id',
  'social security'
];

/** Words of a header that tell its field, as `textKey` gives them, in the languages of the lists there are. A header that holds one of them is guessed; the first field that fits wins. */
const HEADER_WORDS: Readonly<Record<ListField, ReadonlyArray<string>>> = {
  birth_date: [
    'syntymaaika',
    'syntymapaiva',
    'birth',
    'fodelsedatum',
    'fodelsetid',
    'fodselsdato',
    'sunniaeg',
    'sunnikuupaev',
    'naissance',
    'geburtsdatum',
    'dob',
    'ika',
    'age',
    'alder',
    'vanus',
    'alter'
  ],
  external_id: ['external id', 'ulkoinen tunniste'],
  symbol: [
    'ehdokasnumero',
    'symbol',
    'candidate number',
    'numero',
    'number',
    'nummer',
    'number of candidate',
    'nro',
    'nr',
    'no'
  ],
  first_name: [
    'etunimi',
    'etunimet',
    'first name',
    'first names',
    'given name',
    'given names',
    'fornamn',
    'fornavn',
    'eesnimi',
    'prenom',
    'prenoms',
    'vorname'
  ],
  last_name: [
    'sukunimi',
    'last name',
    'surname',
    'family name',
    'efternamn',
    'efternavn',
    'perekonnanimi',
    'nom de famille',
    'nachname'
  ],
  constituency: [
    'vaalipiiri',
    'kunta',
    'constituency',
    'district',
    'municipality',
    'valkrets',
    'kommun',
    'kreds',
    'ringkond',
    'circonscription',
    'walbezierk',
    'alue'
  ],
  party: [
    'puolue',
    'party',
    'parti',
    'erakond',
    'partei',
    'list',
    'lista',
    'nominator',
    'asettaja',
    'valitsijayhdistys',
    'ryhma'
  ],
  name: ['nimi', 'name', 'namn', 'navn', 'nom', 'ehdokas', 'candidate', 'kandidat', 'kandidaat', 'candidat'],
  other: ['id', 'tunniste', 'identifier', 'tunnus']
};

/** Whether a header, as `textKey` gives it, names a column of personal identity codes. */
function holdsIdentityCodes(text: string): boolean {
  return IDENTITY_CODE_WORDS.some((word) => ` ${text} `.includes(` ${word} `));
}

/** The order the fields are guessed in: the more particular words first. */
const GUESS_ORDER = Object.keys(HEADER_WORDS) as Array<ListField>;
