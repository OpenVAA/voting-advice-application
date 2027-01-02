/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from 'vitest';
import {
  adminsSignInOnProjectHost,
  centralHostOf,
  projectResolution,
  projectResolutionStartupProblems,
  readProjectResolution
} from './resolution';
import type { StartupEnv } from '#lib/server/startup/requiredEnv.ts';

vi.mock('#lib/server/privateEnv.ts', () => ({
  env: { PROJECT_RESOLUTION: 'host', DEPLOYMENT_HOSTS: 'Admin.Vaalit.Example' }
}));
vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: { PUBLIC_PROJECT_ID: 'value-of-project-id' }
}));

const PROJECT_ID = '00000000-0000-0000-0000-000000000001';

/** A host-mode environment that every host-mode rule accepts. */
const VALID_HOST_ENV: StartupEnv = {
  PROJECT_RESOLUTION: 'host',
  DEPLOYMENT_HOSTS: 'admin.vaalit.example',
  HOST_HEADER: 'x-forwarded-host'
};

describe('readProjectResolution', () => {
  it('answers single mode on the trimmed project id when no mode is set', () => {
    expect(readProjectResolution({ PUBLIC_PROJECT_ID: ` ${PROJECT_ID} ` })).toEqual({
      mode: 'single',
      pinnedProjectId: PROJECT_ID
    });
  });

  it('answers single mode for a padded `single`, and lower-cases the project id', () => {
    expect(
      readProjectResolution({ PROJECT_RESOLUTION: ' single ', PUBLIC_PROJECT_ID: PROJECT_ID.toUpperCase() })
    ).toEqual({ mode: 'single', pinnedProjectId: PROJECT_ID });
  });

  it.each([
    ['absent', undefined],
    ['not a uuid', 'value-of-project-id']
  ])('answers host mode with normalised deployment hosts, the project id being %s', (_label, projectId) => {
    const resolution = readProjectResolution({
      PROJECT_RESOLUTION: 'host',
      DEPLOYMENT_HOSTS: 'Admin.Vaalit.Example, other.example:443',
      PUBLIC_PROJECT_ID: projectId
    });
    expect(resolution).toEqual({
      mode: 'host',
      deploymentHosts: new Set(['admin.vaalit.example', 'other.example'])
    });
  });

  it('answers unusable naming PUBLIC_PROJECT_ID when single mode has no project id', () => {
    const resolution = readProjectResolution({});
    expect(resolution).toMatchObject({ mode: 'unusable', variables: ['PUBLIC_PROJECT_ID'] });
    if (resolution.mode !== 'unusable') throw new Error('expected unusable');
    expect(resolution.message).toContain('PUBLIC_PROJECT_ID is required but not set');
    expect(resolution.message).toContain('Set PUBLIC_PROJECT_ID in the repo-root `.env`');
    expect(resolution.message).toContain(PROJECT_ID);
  });

  it('answers unusable naming PUBLIC_PROJECT_ID, without echoing it, when it is not a canonical uuid', () => {
    const resolution = readProjectResolution({ PUBLIC_PROJECT_ID: 'not-a-uuid' });
    expect(resolution).toMatchObject({ mode: 'unusable', variables: ['PUBLIC_PROJECT_ID'] });
    if (resolution.mode !== 'unusable') throw new Error('expected unusable');
    expect(resolution.message).toContain('canonical 8-4-4-4-12');
    expect(resolution.message).not.toContain('not-a-uuid');
  });

  it('answers unusable naming PROJECT_RESOLUTION for an unknown mode, listing both modes and not echoing it', () => {
    const resolution = readProjectResolution({ PROJECT_RESOLUTION: 'hots', PUBLIC_PROJECT_ID: PROJECT_ID });
    expect(resolution).toMatchObject({ mode: 'unusable', variables: ['PROJECT_RESOLUTION'] });
    if (resolution.mode !== 'unusable') throw new Error('expected unusable');
    expect(resolution.message).toContain('`single`');
    expect(resolution.message).toContain('`host`');
    expect(resolution.message).not.toContain('hots');
  });

  it.each([
    ['unset', undefined],
    ['only a comma and spaces', ' , '],
    ['a scheme', 'https://admin.x'],
    ['a wildcard', '*.x'],
    ['whitespace inside an entry', 'admin vaalit'],
    ['an IPv6 literal', '[::1]'],
    ['nothing before a port', ':443'],
    ['a user before the host', 'user@admin.x'],
    ['a query after the host', 'admin.x?y']
  ])('answers unusable naming DEPLOYMENT_HOSTS in host mode when it is %s', (_label, hosts) => {
    const resolution = readProjectResolution({ PROJECT_RESOLUTION: 'host', DEPLOYMENT_HOSTS: hosts });
    expect(resolution).toMatchObject({ mode: 'unusable', variables: ['DEPLOYMENT_HOSTS'] });
    if (resolution.mode !== 'unusable') throw new Error('expected unusable');
    if (hosts && hosts.trim() !== ',') expect(resolution.message).not.toContain(hosts);
  });

  it('does not throw on a non-string value', () => {
    const env = { PROJECT_RESOLUTION: 1, PUBLIC_PROJECT_ID: {} } as unknown as StartupEnv;
    expect(() => readProjectResolution(env)).not.toThrow();
    expect(readProjectResolution(env)).toMatchObject({ mode: 'unusable', variables: ['PUBLIC_PROJECT_ID'] });
  });
});

describe('projectResolution', () => {
  it('reads the private and the public environment together, and answers the same object on a second call', () => {
    const first = projectResolution();
    expect(first).toEqual({ mode: 'host', deploymentHosts: new Set(['admin.vaalit.example']) });
    expect(projectResolution()).toBe(first);
  });

  it('has administrators sign in on a project’s own host in host mode', () => {
    expect(adminsSignInOnProjectHost()).toBe(true);
  });
});

describe('projectResolutionStartupProblems', () => {
  it('names PUBLIC_PROJECT_ID and ORIGIN for an empty environment', () => {
    expect(projectResolutionStartupProblems({})).toEqual(['PUBLIC_PROJECT_ID', 'ORIGIN']);
  });

  it('accepts single mode with a valid project id and ORIGIN', () => {
    expect(projectResolutionStartupProblems({ PUBLIC_PROJECT_ID: PROJECT_ID, ORIGIN: 'value-of-origin' })).toEqual([]);
  });

  it('names HOST_HEADER and ORIGIN in host mode with ORIGIN set and HOST_HEADER unset', () => {
    expect(
      projectResolutionStartupProblems({
        PROJECT_RESOLUTION: 'host',
        DEPLOYMENT_HOSTS: 'admin.vaalit.example',
        ORIGIN: 'value-of-origin'
      })
    ).toEqual(['HOST_HEADER', 'ORIGIN']);
  });

  it('accepts host mode with HOST_HEADER, deployment hosts, no ORIGIN and no project id', () => {
    expect(projectResolutionStartupProblems(VALID_HOST_ENV)).toEqual([]);
  });

  it('names DEPLOYMENT_HOSTS in host mode when it is malformed', () => {
    expect(projectResolutionStartupProblems({ ...VALID_HOST_ENV, DEPLOYMENT_HOSTS: '*.x' })).toEqual([
      'DEPLOYMENT_HOSTS'
    ]);
  });

  it('names PROJECT_RESOLUTION alone for an unknown mode', () => {
    expect(projectResolutionStartupProblems({ PROJECT_RESOLUTION: 'hots' })).toEqual(['PROJECT_RESOLUTION']);
  });

  it('returns names only, never a value from the environment', () => {
    const env: StartupEnv = {
      PROJECT_RESOLUTION: 'host',
      DEPLOYMENT_HOSTS: 'https://value',
      ORIGIN: 'value-of-origin'
    };
    const problems = projectResolutionStartupProblems(env);
    for (const value of Object.values(env)) expect(problems).not.toContain(value);
  });
});

describe('centralHostOf', () => {
  /** The host-mode configuration an environment's `DEPLOYMENT_HOSTS` gives. */
  function hostConfig(deploymentHosts: string) {
    const resolution = readProjectResolution({ PROJECT_RESOLUTION: 'host', DEPLOYMENT_HOSTS: deploymentHosts });
    if (resolution.mode !== 'host') throw new Error('expected host mode');
    return resolution;
  }

  it('answers the first DEPLOYMENT_HOSTS entry', () => {
    expect(centralHostOf(hostConfig('admin.example.org,ops.example.org'))).toBe('admin.example.org');
    expect(centralHostOf(hostConfig('ops.example.org,admin.example.org'))).toBe('ops.example.org');
  });

  it('answers the entry normalised', () => {
    expect(centralHostOf(hostConfig(' Admin.Example.ORG. '))).toBe('admin.example.org');
  });
});
