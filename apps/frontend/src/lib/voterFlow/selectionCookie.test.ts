import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addressCarrying,
  addressWithoutSelection,
  carrySelection,
  decodeSelection,
  encodeSelection,
  NO_SELECTION,
  readSelectionCookie,
  selectionInForce,
  writeSelectionCookie
} from './selectionCookie';

const KEPT = { electionId: ['e1', 'e2'], constituencyId: ['c1'] };

beforeEach(() => writeSelectionCookie(NO_SELECTION));

describe('the kept selection', () => {
  it('is read back as it was written, and is gone when an empty one is written', () => {
    writeSelectionCookie(KEPT);
    expect(decodeSelection(readSelectionCookie())).toEqual(KEPT);
    writeSelectionCookie(NO_SELECTION);
    expect(readSelectionCookie()).toBeUndefined();
  });

  it.each([undefined, null, '', 'x', '%7B', encodeURIComponent('{"e":"e1"}'), encodeURIComponent('{"e":[1]}')])(
    'is empty for a value that is not one (%s)',
    (value) => {
      expect(decodeSelection(value)).toEqual(NO_SELECTION);
    }
  );
});

describe('the selection in force', () => {
  it('is the kept one at an address that names none', () => {
    expect(selectionInForce({ search: '?testCondition=B' }, encodeSelection(KEPT))).toEqual(KEPT);
  });

  it('is the whole of what an address names, with nothing of the kept one', () => {
    expect(selectionInForce({ search: '?electionId=e9' }, encodeSelection(KEPT))).toEqual({
      electionId: ['e9'],
      constituencyId: []
    });
  });
});

describe('an address', () => {
  describe.each([
    ['on the server names the given selection in place of its own', true],
    ['in the browser names none, and the cookie keeps the given one', false]
  ])('of a load %s', (_, onServer) => {
    beforeEach(() => {
      if (onServer) vi.stubGlobal('document', undefined);
      return () => vi.unstubAllGlobals();
    });

    it.each([
      ['', ''],
      ['?testCondition=B', '?testCondition=B'],
      ['?electionId=old&testCondition=B', '?testCondition=B']
    ])('at the search %j', (search, rest) => {
      const named = `${rest ? `${rest}&` : '?'}electionId[0]=e1`;
      expect(addressCarrying({ pathname: '/results', search }, { electionId: ['e1'], constituencyId: [] })).toBe(
        `/results${onServer ? named : rest}`
      );
      if (!onServer) expect(decodeSelection(readSelectionCookie()).electionId).toEqual(['e1']);
    });
  });

  it('names nothing for an empty selection', () => {
    expect(addressCarrying({ pathname: '/results', search: '?electionId=old' }, NO_SELECTION)).toBe('/results');
  });

  it.each([
    ['/results?electionId=e1&constituencyId=c1', '/results'],
    ['/results?electionId[0]=e1&testCondition=B#top', '/results?testCondition=B#top']
  ])('%s loses the selection it names', (address, clean) => {
    expect(addressWithoutSelection(new URL(address, 'https://vaa.test'))).toBe(clean);
  });

  it('that names none is left', () => {
    expect(addressWithoutSelection(new URL('/results?testCondition=B', 'https://vaa.test'))).toBeUndefined();
  });

  it('carries no selection of a load in the browser, which keeps it', () => {
    expect(carrySelection(KEPT)).toEqual({});
    expect(decodeSelection(readSelectionCookie())).toEqual(KEPT);
  });
});
