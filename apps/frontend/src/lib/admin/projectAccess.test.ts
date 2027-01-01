import { describe, expect, it } from 'vitest';
import { projectAccessOf } from './projectAccess';
import type { ProjectAccessFacts } from './projectAccess';

const OPEN: ProjectAccessFacts = {
  status: 'active',
  openForVoters: true,
  contestantApp: true,
  underMaintenance: false
};

describe('projectAccessOf', () => {
  it.each([
    [{}, 'both'],
    [{ contestantApp: false }, 'voters'],
    [{ openForVoters: false }, 'contestants'],
    [{ openForVoters: false, contestantApp: false }, 'closed'],
    [{ underMaintenance: true }, 'maintenance'],
    [{ status: 'suspended', underMaintenance: true }, 'suspended'],
    [{ status: 'archived' }, 'archived']
  ] as const)('reads %o as %s', (facts, access) => {
    expect(projectAccessOf({ ...OPEN, ...facts })).toBe(access);
  });
});
