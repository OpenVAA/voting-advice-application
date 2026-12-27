import { describe, expect, it } from 'vitest';
import { columnsOf, criteriaOf, guessMapping, headersOf, isHeaderRow } from './columns';

describe('guessMapping', () => {
  it('reads the headers of a Finnish list', () => {
    const header = ['Ehdokasnumero', 'Sukunimi', 'Etunimet', 'Henkilötunnus', 'Vaalipiiri', 'Puolue'];
    expect(guessMapping(header)).toEqual({
      symbol: 0,
      last_name: 1,
      first_name: 2,
      constituency: 4,
      party: 5
    });
  });

  it('gives a column of personal identity codes to no field', () => {
    expect(guessMapping(['Name', 'Personal ID', 'Hetu'])).toEqual({ name: 0 });
  });

  it('reads the headers of an English list with whole names', () => {
    const header = ['Candidate name', 'Date of birth', 'Constituency', 'Party name', 'No'];
    const mapping = guessMapping(header);
    expect(mapping).toEqual({ name: 0, birth_date: 1, constituency: 2, party: 3, symbol: 4 });
    expect(criteriaOf(mapping)).toEqual(['birth_date', 'name', 'constituency', 'party', 'symbol']);
  });

  it('remembers a mapping by the header, wherever its columns are next time', () => {
    const remembered = headersOf({ name: 0, party: 1 }, ['Nimi', 'Puolue']);
    expect(columnsOf(remembered, ['Puolue', 'x', 'NIMI'])).toEqual({ party: 0, name: 2 });
    expect(columnsOf(remembered, ['Puolue'])).toBeUndefined();
  });
});

describe('isHeaderRow', () => {
  it.each([[['Nimi', 'Puolue']], [['Hetu', 'Vaalipiiri 2027']], [['Candidate number', 'Last name']]])(
    'takes %j for a header',
    (row) => {
      expect(isHeaderRow(row)).toBe(true);
    }
  );

  it.each([
    [['Ann Oak', '010190-901A', 'Red Party']],
    [['Ann Oak', '1.1.90', 'North']],
    // A surname can be a word of a header.
    [['Ann Birth', '010190-901A', 'Red Party']]
  ])('takes %j for a person', (row) => {
    expect(isHeaderRow(row)).toBe(false);
  });
});
