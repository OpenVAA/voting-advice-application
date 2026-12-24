/**
 * The research session: the test condition and the research tracking id a tab keeps from the parameters of the URL it was opened with. Nothing is written without a valid parameter, a malformed or unknown value leaves the kept one, and nothing is read before the first parameters are applied.
 */
import { TEST_CONDITION_NAME_PATTERN } from '@openvaa/app-shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ID_PATTERN } from '#lib/analytics/constants.ts';
import { TRACKING_ID_PARAM } from '#lib/routes/index.ts';

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

const { researchSession } = await import('./researchSession.svelte');

const CONDITION_KEY = 'appContext-testCondition';
const TRACKING_ID_KEY = 'appContext-trackingId';

/** The conditions of a deployment with two. */
const CONDITIONS = { B: {}, C: {} };

/**
 * Search parameters from a query string.
 * @param query - The query string, without the leading `?`.
 */
function params(query: string): URLSearchParams {
  return new URLSearchParams(query);
}

afterEach(() => {
  sessionStorage.clear();
});

describe('researchSession', () => {
  it('names the tracking id parameter trackingId', () => {
    expect(TRACKING_ID_PARAM).toBe('trackingId');
  });

  it('uses the same token rule for a condition name as the analytics envelope', () => {
    expect(TEST_CONDITION_NAME_PATTERN.source).toBe(ID_PATTERN.source);
  });

  it('reads nothing before the first parameters are applied, even when values are stored', () => {
    sessionStorage.setItem(CONDITION_KEY, JSON.stringify('B'));
    sessionStorage.setItem(TRACKING_ID_KEY, JSON.stringify('r_1'));
    const session = researchSession();
    expect(session.testCondition).toBeUndefined();
    expect(session.trackingId).toBeUndefined();
  });

  it('writes nothing when the URL has no parameters', () => {
    const session = researchSession();
    session.applyParams({ searchParams: params(''), conditions: CONDITIONS });
    expect(sessionStorage.length).toBe(0);
    expect(session.testCondition).toBeUndefined();
    expect(session.trackingId).toBeUndefined();
  });

  it('keeps a valid condition and tracking id and reads them back', () => {
    const session = researchSession();
    session.applyParams({ searchParams: params('testCondition=B&trackingId=r_1'), conditions: { B: {} } });
    expect(session.testCondition).toBe('B');
    expect(session.trackingId).toBe('r_1');
    expect(JSON.parse(sessionStorage.getItem(CONDITION_KEY)!)).toBe('B');
    expect(JSON.parse(sessionStorage.getItem(TRACKING_ID_KEY)!)).toBe('r_1');
  });

  it('replaces both with later valid parameters', () => {
    const session = researchSession();
    session.applyParams({ searchParams: params('testCondition=B&trackingId=r_1'), conditions: CONDITIONS });
    session.applyParams({ searchParams: params('testCondition=C&trackingId=r_2'), conditions: CONDITIONS });
    expect(session.testCondition).toBe('C');
    expect(session.trackingId).toBe('r_2');
  });

  it('reads the kept values in a new session of the same tab once parameters are applied', () => {
    researchSession().applyParams({ searchParams: params('testCondition=B&trackingId=r_1'), conditions: CONDITIONS });
    const reloaded = researchSession();
    reloaded.applyParams({ searchParams: params(''), conditions: CONDITIONS });
    expect(reloaded.testCondition).toBe('B');
    expect(reloaded.trackingId).toBe('r_1');
  });

  it.each([
    ['an unknown condition', 'testCondition=X'],
    ['an empty condition', 'testCondition='],
    ['a tracking id with a space', 'trackingId=a%20b'],
    ['an empty tracking id', 'trackingId='],
    ['a tracking id of 65 characters', `trackingId=${'x'.repeat(65)}`]
  ])('leaves the kept values on %s', (_, query) => {
    const session = researchSession();
    session.applyParams({ searchParams: params('testCondition=B&trackingId=r_1'), conditions: CONDITIONS });
    session.applyParams({ searchParams: params(query), conditions: CONDITIONS });
    expect(session.testCondition).toBe('B');
    expect(session.trackingId).toBe('r_1');
  });

  it('keeps no condition the deployment does not define', () => {
    const session = researchSession();
    session.applyParams({ searchParams: params('testCondition=X'), conditions: CONDITIONS });
    expect(sessionStorage.getItem(CONDITION_KEY)).toBeNull();
    expect(session.testCondition).toBeUndefined();
  });

  it('keeps no condition when the deployment defines none', () => {
    const session = researchSession();
    session.applyParams({ searchParams: params('testCondition=B') });
    expect(sessionStorage.getItem(CONDITION_KEY)).toBeNull();
    expect(session.testCondition).toBeUndefined();
  });

  it.each([
    ['a number', '7'],
    ['an object', '{"name":"B"}'],
    ['a string with a space', '"a b"'],
    ['text that is not JSON', 'B']
  ])('reads a stored value that is %s as nothing', (_, stored) => {
    sessionStorage.setItem(CONDITION_KEY, stored);
    sessionStorage.setItem(TRACKING_ID_KEY, stored);
    const session = researchSession();
    session.applyParams({ searchParams: params(''), conditions: { ...CONDITIONS, 7: {} } });
    expect(session.testCondition).toBeUndefined();
    expect(session.trackingId).toBeUndefined();
  });

  it('reads a stored condition the deployment no longer defines as no condition', () => {
    sessionStorage.setItem(CONDITION_KEY, JSON.stringify('B'));
    const session = researchSession();
    session.applyParams({ searchParams: params(''), conditions: {} });
    expect(session.testCondition).toBeUndefined();
  });

  it('follows the conditions of the last parameters applied', () => {
    const session = researchSession();
    session.applyParams({ searchParams: params('testCondition=B'), conditions: CONDITIONS });
    session.applyParams({ searchParams: params(''), conditions: { C: {} } });
    expect(session.testCondition).toBeUndefined();
    session.applyParams({ searchParams: params(''), conditions: CONDITIONS });
    expect(session.testCondition).toBe('B');
  });
});
