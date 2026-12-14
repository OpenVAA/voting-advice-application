/**
 * Unit tests for the reach proof's reading of a settled URL: only the pathname decides, so a path carried in the query or the hash does not.
 *
 * Run: yarn test:unit:tests contestantReachUrl
 */
import { describe, expect, it } from 'vitest';
import { isContestantLogin, isInsideContestantApp } from './contestantReachUrl';

const ORIGIN = 'http://localhost:5273';

describe('contestant reach URL predicates', () => {
  it.each(['/contestant/login', '/contestant/login?next=x', '/en/contestant/login#a', '/fi/contestant/login'])(
    '%s is the login route, inside the app',
    (path) => {
      const url = `${ORIGIN}${path}`;
      expect(isContestantLogin(url)).toBe(true);
      expect(isInsideContestantApp(url)).toBe(true);
    }
  );

  it.each([
    '/contestant',
    '/contestant/',
    '/fi/contestant/questions',
    '/en/contestant/x',
    '/contestant/profile?redirect=/contestant/login'
  ])('%s is inside the app and not the login route', (path) => {
    const url = `${ORIGIN}${path}`;
    expect(isInsideContestantApp(url)).toBe(true);
    expect(isContestantLogin(url)).toBe(false);
  });

  it.each([
    '/results?from=/contestant',
    '/results#/contestant/login',
    '/api/contestant/identity-provider/x',
    '/api/contestant/login',
    '/fi/api/contestant/login'
  ])('%s is not inside the app', (path) => {
    const url = `${ORIGIN}${path}`;
    expect(isInsideContestantApp(url)).toBe(false);
    expect(isContestantLogin(url)).toBe(false);
  });
});
