import { describe, expect, it } from 'vitest';
import { actionRefusal } from './actionRefusal';
import type { ActionResult } from '$app/forms';

describe('actionRefusal', () => {
  it.each([
    [401, 'forbidden'],
    [403, 'forbidden'],
    [400, 'invalid'],
    [409, 'failed'],
    [500, 'failed']
  ] as const)('reads a failure with the status %s as %s', (status, refusal) => {
    expect(actionRefusal({ type: 'failure', status, location: '/' })).toBe(refusal);
  });

  it.each<[string, ActionResult]>([
    ['an error', { type: 'error', status: 403, error: { status: 403, message: 'x' } }],
    ['a success with an unexpected answer', { type: 'success', status: 200, location: '/' }]
  ])('reads %s as failed', (_name, result) => {
    expect(actionRefusal(result)).toBe('failed');
  });
});
