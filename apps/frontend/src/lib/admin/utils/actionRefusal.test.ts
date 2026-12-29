import { describe, expect, it } from 'vitest';
import { actionRefusal, refusalReason } from './actionRefusal';

describe('actionRefusal', () => {
  it.each([
    [401, 'forbidden'],
    [403, 'forbidden'],
    [400, 'invalid'],
    [409, 'failed'],
    [500, 'failed']
  ] as const)('reads a failure with the status %s as %s', (status, refusal) => {
    expect(actionRefusal({ type: 'failure', status })).toBe(refusal);
  });

  it.each<[string, Parameters<typeof actionRefusal>[0]]>([
    ['an error', { type: 'error', status: 403 }],
    ['a success with an unexpected answer', { type: 'success', status: 200 }]
  ])('reads %s as failed', (_name, result) => {
    expect(actionRefusal(result)).toBe('failed');
  });
});

describe('refusalReason', () => {
  it('is what a failure gives as its reason', () => {
    expect(refusalReason({ type: 'failure', status: 422, data: { type: 'refused', reason: 'changed' } })).toBe(
      'changed'
    );
  });

  it.each<[string, Parameters<typeof refusalReason>[0]]>([
    ['a failure that gives none', { type: 'failure', status: 403, data: { type: 'error' } }],
    ['an error', { type: 'error', error: { status: 500, message: 'Offline' } }],
    ['a success', { type: 'success', status: 200, data: { reason: 'changed' } }]
  ])('is undefined for %s', (_name, result) => {
    expect(refusalReason(result)).toBeUndefined();
  });
});
