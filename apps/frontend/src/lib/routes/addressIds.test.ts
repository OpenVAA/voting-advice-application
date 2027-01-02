import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ADDRESS_IDS_PATH,
  AddressIds,
  idOfAddress,
  noteShortId,
  overwriteServerAddressIdsStorage,
  pathWithIds,
  withShortIds
} from './addressIds';
import { buildRoute } from './buildRoute';
import { ROUTE } from './route';

const ELECTION = '11111111-0000-4000-8000-000000000001';
const CANDIDATE = '22222222-0000-4000-8000-000000000002';
const NOMINATION = '33333333-0000-4000-8000-000000000003';

const answers = vi.fn<(path: string) => Promise<Response>>();
const fetch = answers as unknown as typeof globalThis.fetch;

/** The store of the request the code runs in. */
let request: AddressIds | undefined;

beforeEach(() => {
  request = new AddressIds();
  overwriteServerAddressIdsStorage({ getStore: () => request });
  answers.mockReset().mockResolvedValue(Response.json({}));
});
afterEach(() => overwriteServerAddressIdsStorage(undefined));

describe('writing an address', () => {
  const place = { electionTab: ELECTION, entityTab: 'candidates', entity: 'candidate', id: CANDIDATE } as const;

  it('writes the short id of each row that has been read, in the path and in the search', () => {
    noteShortId(ELECTION, '123');
    noteShortId(CANDIDATE, '3z7n');
    noteShortId(NOMINATION, '212');
    expect(buildRoute({ route: 'ResultEntity', ...place, nominationId: NOMINATION })).toBe(
      '/results/123/candidates/candidate/3z7n?nominationId=212'
    );
  });

  it('writes the id of a row that has not been read', () => {
    noteShortId(ELECTION, '123');
    expect(buildRoute({ route: 'ResultEntity', ...place })).toBe(`/results/123/candidates/candidate/${CANDIDATE}`);
  });

  it('leaves the addresses of the other apps with ids', () => {
    noteShortId(CANDIDATE, '3z7n');
    for (const route of [ROUTE.ContestantAppQuestion, ROUTE.AdminAppHome, '/(votersX)'])
      expect(withShortIds(route, { questionId: CANDIDATE })).toEqual({ questionId: CANDIDATE });
  });

  it('replaces only params that hold a row’s id', () => {
    noteShortId('candidates', '123');
    expect(withShortIds(ROUTE.ResultEntity, { entityTab: 'candidates', id: undefined })).toEqual({
      entityTab: 'candidates',
      id: undefined
    });
  });
});

describe('reading an address', () => {
  it('leaves a path without short ids alone, and asks nothing', async () => {
    for (const path of ['/', '/results', `/results/${ELECTION}/candidates`, '/questions/__first__'])
      expect(await pathWithIds(path, fetch)).toBe(path);
    expect(answers).not.toHaveBeenCalled();
  });

  it('puts the ids of rows that have been read, and asks nothing', async () => {
    noteShortId(ELECTION, '123');
    noteShortId(CANDIDATE, '3z7n');
    expect(await pathWithIds('/results/123/candidates/candidate/3z7n', fetch)).toBe(
      `/results/${ELECTION}/candidates/candidate/${CANDIDATE}`
    );
    expect(answers).not.toHaveBeenCalled();
  });

  it('asks the server for the others, in one call, and remembers what it answers', async () => {
    noteShortId(ELECTION, '123');
    answers.mockResolvedValue(Response.json({ '3z7n': CANDIDATE }));
    expect(await pathWithIds('/results/123/candidates/candidate/3z7n', fetch)).toBe(
      `/results/${ELECTION}/candidates/candidate/${CANDIDATE}`
    );
    expect(answers).toHaveBeenCalledExactlyOnceWith(`${ADDRESS_IDS_PATH}?id=3z7n`);
    expect(idOfAddress('3z7n')).toBe(CANDIDATE);
  });

  it('reads capitals and lookalikes', async () => {
    noteShortId(ELECTION, '212');
    expect(await pathWithIds('/results/2L2', fetch)).toBe(`/results/${ELECTION}`);
    expect(idOfAddress('2I2')).toBe(ELECTION);
  });

  it('leaves a short id that names no row as typed, and never asks for a mistyped one', async () => {
    expect(await pathWithIds('/questions/123', fetch)).toBe('/questions/123');
    expect(answers).toHaveBeenCalledOnce();
    expect(await pathWithIds('/questions/124', fetch)).toBe('/questions/124');
    expect(answers).toHaveBeenCalledOnce();
  });

  it.each([
    ['refuses', () => Promise.resolve(new Response(null, { status: 500 }))],
    ['cannot be reached', () => Promise.reject(new Error('offline'))]
  ])('leaves the path as typed when the server %s', async (_, answer) => {
    answers.mockImplementation(answer);
    expect(await pathWithIds('/questions/123', fetch)).toBe('/questions/123');
  });

  it.each(['/admin/123', '/contestant/questions/123', `${ADDRESS_IDS_PATH}/123`])('leaves %s alone', async (path) => {
    noteShortId(ELECTION, '123');
    expect(await pathWithIds(path, fetch)).toBe(path);
    expect(answers).not.toHaveBeenCalled();
  });

  it('reads on a server outside a request, where nothing is known', async () => {
    request = undefined;
    answers.mockResolvedValue(Response.json({ '123': ELECTION }));
    expect(await pathWithIds('/results/123', fetch)).toBe(`/results/${ELECTION}`);
  });
});

it('keeps what one request has read from another', () => {
  noteShortId(ELECTION, '123');
  request = new AddressIds();
  expect(withShortIds(ROUTE.ResultEntity, { electionTab: ELECTION })).toEqual({ electionTab: ELECTION });
  expect(idOfAddress('123')).toBe('123');
});
