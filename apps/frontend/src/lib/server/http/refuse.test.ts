/**
 * The bare refusal: a response of the given status with no body.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { refuse } from './refuse';

describe('refuse', () => {
  it.each([404, 503] as const)('answers %i with an empty body and no headers of its own', async (status) => {
    const response = refuse(status);
    expect(response.status).toBe(status);
    expect(await response.text()).toBe('');
    expect([...response.headers.keys()]).toEqual([]);
  });
});
