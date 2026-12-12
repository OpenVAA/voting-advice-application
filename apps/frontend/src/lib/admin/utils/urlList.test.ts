import { describe, expect, it } from 'vitest';
import { listHref, MAX_PAGE, pageCount, pageParam, searchParam, searchParamsOf } from './urlList';

describe('pageParam', () => {
  it('reads a page written in decimal digits', () => {
    expect(pageParam('3')).toBe(3);
  });

  it.each([null, '0', '-2', '1.5', 'abc', '1e3', '', ' 2', '0x10'])('reads %j as the first page', (value) => {
    expect(pageParam(value)).toBe(1);
  });

  it('clamps an enormous page', () => {
    expect(pageParam('99999999999')).toBe(MAX_PAGE);
  });
});

describe('searchParam', () => {
  it('trims the text', () => {
    expect(searchParam('  Puolue ')).toBe('Puolue');
  });

  it('cuts the text to 200 characters', () => {
    expect(searchParam('a'.repeat(1000))).toHaveLength(200);
  });

  it.each([null, '', '   '])('answers undefined for %j', (value) => {
    expect(searchParam(value)).toBeUndefined();
  });
});

describe('pageCount', () => {
  it('fills one page for an empty list and for a full one, and a second for one row more', () => {
    expect(pageCount(0, 50)).toBe(1);
    expect(pageCount(50, 50)).toBe(1);
    expect(pageCount(51, 50)).toBe(2);
  });
});

describe('listHref', () => {
  it('answers the path alone for a default query', () => {
    expect(listHref('/admin/list', '?')).toBe('/admin/list');
  });

  it('appends a search part', () => {
    expect(listHref('/admin/list', '?q=x&page=2')).toBe('/admin/list?q=x&page=2');
  });
});

describe('searchParamsOf', () => {
  it("reads a form's text fields in order, repeated keys included", () => {
    const form = document.createElement('form');
    form.innerHTML = '<input name="q" value="Uusi"><input name="kind" value="a"><input name="kind" value="b">';
    expect([...searchParamsOf(form).entries()]).toEqual([
      ['q', 'Uusi'],
      ['kind', 'a'],
      ['kind', 'b']
    ]);
  });
});
