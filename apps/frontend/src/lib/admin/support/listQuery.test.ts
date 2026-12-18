/**
 * @vitest-environment node
 */
import { SUPPORT_TICKET_CATEGORIES } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import {
  parseSupportQuery,
  SUPPORT_TICKETS_PAGE_SIZE,
  supportPageCount,
  supportPageLinks,
  supportQueryParams
} from './listQuery';
import type { SupportQuery } from './listQuery';

const TICKET = '11111111-1111-4111-8111-111111111111';

/** Parse a query string as the address bar hands it over. */
function parse(search: string): SupportQuery {
  return parseSupportQuery(new URLSearchParams(search));
}

describe('parseSupportQuery', () => {
  it('answers the open tickets of the first page for an empty address', () => {
    expect(parse('')).toEqual({ status: 'open', page: 1 });
  });

  it('reads every known key', () => {
    expect(parse('status=resolved&category=sign-in&q=Kirjautuminen&page=3')).toEqual({
      status: 'resolved',
      category: 'sign-in',
      q: 'Kirjautuminen',
      page: 3
    });
  });

  it.each(['open', 'resolved', 'spam', 'all'] as const)('keeps the status %s', (status) => {
    expect(parse(`status=${status}`).status).toBe(status);
  });

  it.each(SUPPORT_TICKET_CATEGORIES)('keeps the category %s', (category) => {
    expect(parse(`category=${category}`).category).toBe(category);
  });

  it('drops every unknown value to its default', () => {
    expect(parse('status=closed&category=bogus&q=%20%20&ticket=x&limit=1000&p_project_id=other')).toEqual({
      status: 'open',
      page: 1
    });
  });

  it.each(['constructor', 'toString', '__proto__'])('ignores the inherited name %s as a status or category', (name) => {
    expect(parse(`status=${name}&category=${name}`)).toEqual({ status: 'open', page: 1 });
  });

  it('reads page 2 as 2', () => {
    expect(parse('page=2').page).toBe(2);
  });

  it.each(['0', '-1', 'x', '1.5', '', ' 2', '1e3'])('reads page %j as the first page', (page) => {
    expect(parse(`page=${encodeURIComponent(page)}`).page).toBe(1);
  });

  it('clamps an enormous page to a safe integer', () => {
    const page = parse('page=99999999999999999999999').page;
    expect(Number.isSafeInteger(page)).toBe(true);
    expect(page).toBe(10000);
  });

  it('trims the search and cuts it to 200 characters', () => {
    expect(parse('q=%20OV-1234%20').q).toBe('OV-1234');
    expect(parse(`q=${'a'.repeat(1000)}`).q).toHaveLength(200);
  });

  it('opens a ticket only from a canonical uuid, and searches for it', () => {
    expect(parse(`ticket=${TICKET}`)).toEqual({ status: 'open', q: TICKET, page: 1, ticket: TICKET });
    expect(parse(`ticket=${TICKET.toUpperCase()}`).ticket).toBe(TICKET);
    expect(parse(`ticket=${TICKET}x`).ticket).toBeUndefined();
    expect(parse(`ticket=${TICKET.replaceAll('-', '')}`).ticket).toBeUndefined();
    expect(parse('ticket=1').ticket).toBeUndefined();
  });

  it('lets the ticket replace a typed search', () => {
    expect(parse(`q=other&ticket=${TICKET}`).q).toBe(TICKET);
  });
});

describe('supportQueryParams', () => {
  it('answers no parameter for the defaults', () => {
    expect(supportQueryParams({ status: 'open', page: 1 }).toString()).toBe('');
  });

  it('round-trips every field', () => {
    const query: SupportQuery = { status: 'spam', category: 'technical-error', q: 'A & B', page: 4 };
    expect(parse(supportQueryParams(query).toString())).toEqual(query);
    const opened: SupportQuery = { status: 'all', q: TICKET, page: 1, ticket: TICKET };
    expect(parse(supportQueryParams(opened).toString())).toEqual(opened);
  });

  it('omits every default and never writes a page size', () => {
    const params = supportQueryParams({ status: 'open', category: 'other', page: 1 });
    expect([...params.keys()]).toEqual(['category']);
  });

  it('writes the ticket and not its search', () => {
    expect([...supportQueryParams({ status: 'open', q: TICKET, page: 1, ticket: TICKET }).keys()]).toEqual(['ticket']);
  });

  it('serializes a parse of hostile input to the defaults', () => {
    expect(supportQueryParams(parse('status=x&page=0&limit=1000')).toString()).toBe('');
  });
});

describe('supportPageCount', () => {
  it('fills one page for an empty queue and for a full one, and a second for one ticket more', () => {
    expect(SUPPORT_TICKETS_PAGE_SIZE).toBe(50);
    expect(supportPageCount(0)).toBe(1);
    expect(supportPageCount(50)).toBe(1);
    expect(supportPageCount(51)).toBe(2);
    expect(supportPageCount(120)).toBe(3);
  });
});

describe('supportPageLinks', () => {
  it('links every page of a short queue, and one page of a queue that fills one', () => {
    expect(supportPageLinks(1, 1)).toEqual([1]);
    expect(supportPageLinks(1, 3)).toEqual([1, 2, 3]);
    expect(supportPageLinks(4, 3)).toEqual([1, 2, 3]);
    expect(supportPageLinks(2, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('links the first, the last and the two on each side of the current page of a long queue', () => {
    expect(supportPageLinks(1, 20)).toEqual([1, 2, 3, 20]);
    expect(supportPageLinks(10, 20)).toEqual([1, 8, 9, 10, 11, 12, 20]);
    expect(supportPageLinks(20, 20)).toEqual([1, 18, 19, 20]);
    expect(supportPageLinks(9999, 20)).toEqual([1, 18, 19, 20]);
  });
});
