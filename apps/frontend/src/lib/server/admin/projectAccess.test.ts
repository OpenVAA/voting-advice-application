/**
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { readProjectAccess } from './projectAccess';

function writer(project: object, settings: object) {
  return {
    getProjectSettings: vi.fn(async () => project),
    getStoredSettings: vi.fn(async () => settings)
  } as never;
}

const PROJECT = { type: 'success', project: { status: 'active', open_for_voters: false } };

describe('readProjectAccess', () => {
  it('reads the access from the project and its stored settings', async () => {
    const settings = { type: 'success', settings: { access: { contestantApp: true } } };
    expect(await readProjectAccess(writer(PROJECT, settings))).toBe('contestants');
  });

  it('puts maintenance before who the switches let in', async () => {
    const settings = { type: 'success', settings: { access: { contestantApp: true, underMaintenance: true } } };
    expect(await readProjectAccess(writer(PROJECT, settings))).toBe('maintenance');
  });

  it('answers nothing when a read fails', async () => {
    expect(await readProjectAccess(writer(PROJECT, { type: 'failure' }))).toBeNull();
    const throwing = {
      getProjectSettings: vi.fn(async () => Promise.reject(new Error('no'))),
      getStoredSettings: vi.fn(async () => ({ type: 'failure' }))
    };
    expect(await readProjectAccess(throwing as never)).toBeNull();
  });
});
