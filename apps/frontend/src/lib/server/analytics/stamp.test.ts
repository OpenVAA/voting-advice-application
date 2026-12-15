/**
 * The stamp of one request: the request's project in its normalised form and the host of the origin. No environment is read.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { requestStamp } from './stamp';

/** A project the environment names, which the stamp must never take. */
vi.mock('$app/env/public', () => ({ PUBLIC_PROJECT_ID: '00000000-0000-0000-0000-0000000000ff' }));

const PROJECT_A = '00000000-0000-0000-0000-00000000000a';
const PROJECT_B = '00000000-0000-0000-0000-00000000000b';

describe('requestStamp', () => {
  it("returns the request's project trimmed and lower-cased", () => {
    expect(requestStamp(`  ${PROJECT_A.toUpperCase()}\n`, 'https://a.example').project).toBe(PROJECT_A);
    expect(requestStamp('P', 'https://a.example')).toEqual({ project: 'p', host: 'a.example' });
  });

  it.each([
    ['https://Staging.Example.ORG', 'staging.example.org'],
    ['https://vaa.example.org:443', 'vaa.example.org'],
    ['http://localhost:5173', 'localhost:5173']
  ])('takes the host of the origin %s as %s', (origin, host) => {
    expect(requestStamp(PROJECT_A, origin)).toEqual({ project: PROJECT_A, host });
  });

  it('returns an empty project, and the host, for a request with no project', () => {
    expect(requestStamp(undefined, 'https://vaa.example.org')).toEqual({ project: '', host: 'vaa.example.org' });
  });

  it('stamps each request with its own project', () => {
    expect(requestStamp(PROJECT_A, 'https://vaa.example.org').project).toBe(PROJECT_A);
    expect(requestStamp(PROJECT_B, 'https://vaa.example.org').project).toBe(PROJECT_B);
  });
});
