/**
 * The stamp of one request: the configured project in its normalised form, the host of the origin, and the project read on every call.
 *
 * @vitest-environment node
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestStamp } from './stamp';

/** The configuration the stamp reads, replaced so that a case can change it between two calls. */
const constants = vi.hoisted(() => ({ PUBLIC_PROJECT_ID: '' }));

vi.mock('#lib/utils/constants.ts', () => ({ constants }));

const PROJECT_A = '00000000-0000-0000-0000-00000000000a';
const PROJECT_B = '00000000-0000-0000-0000-00000000000b';

beforeEach(() => {
  constants.PUBLIC_PROJECT_ID = PROJECT_A;
});

describe('requestStamp', () => {
  it('returns the configured project trimmed and lower-cased', () => {
    constants.PUBLIC_PROJECT_ID = `  ${PROJECT_A.toUpperCase()}\n`;
    expect(requestStamp('https://vaa.example.org').project).toBe(PROJECT_A);
  });

  it.each([
    ['https://Staging.Example.ORG', 'staging.example.org'],
    ['https://vaa.example.org:443', 'vaa.example.org'],
    ['http://localhost:5173', 'localhost:5173']
  ])('takes the host of the origin %s as %s', (origin, host) => {
    expect(requestStamp(origin)).toEqual({ project: PROJECT_A, host });
  });

  it('returns both members when no project is configured', () => {
    constants.PUBLIC_PROJECT_ID = '';
    expect(requestStamp('https://vaa.example.org')).toEqual({ project: '', host: 'vaa.example.org' });
  });

  it('reads the configured project on every call', () => {
    expect(requestStamp('https://vaa.example.org').project).toBe(PROJECT_A);
    constants.PUBLIC_PROJECT_ID = PROJECT_B;
    expect(requestStamp('https://vaa.example.org').project).toBe(PROJECT_B);
  });
});
