/**
 * Unit tests for the opt-in modes of `tests/playwright.config.ts`: which projects the configuration collects under each set of mode variables, and which command lines it refuses.
 *
 * The configuration decides both while it loads, from the environment and the runner's command line, so each case loads it afresh under its own.
 *
 * Run: yarn test:unit:tests optInProjectModes
 */

import fs from 'fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../support/localhostResolution', () => ({ installLocalhostResolution: vi.fn() }));

const EDGE = 'PLAYWRIGHT_EDGE_HOST_MODE';
const FRONTEND = 'PLAYWRIGHT_FRONTEND_HOST_MODE';
const FIXTURE = 'PLAYWRIGHT_DOWNSTREAM_FIXTURE';
const MODE_VARIABLES = [EDGE, FRONTEND, FIXTURE];

const OPT_IN_PROJECTS = [
  'edge-host-mode',
  'downstream-fixture',
  'central-bank-id',
  'central-recovery',
  'admin-across-hosts',
  'two-project-isolation',
  'downstream-e2e'
];

const ORIGINAL_ARGV = process.argv;
const { existsSync } = fs;

afterEach(() => {
  process.argv = ORIGINAL_ARGV;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** Loads the configuration under the mode variables and the arguments, in a checkout that has `instance/e2e/` or not whatever this one has, and returns the opt-in projects it collects. */
async function collectedOptInProjects(
  variables: Array<string>,
  args: Array<string>,
  { worker = false, downstreamSpecs = false } = {}
): Promise<Array<string>> {
  for (const name of MODE_VARIABLES) vi.stubEnv(name, variables.includes(name) ? '1' : '');
  vi.stubEnv('PLAYWRIGHT_ANALYTICS_STANDALONE', '');
  vi.stubEnv('TEST_WORKER_INDEX', worker ? '0' : undefined);
  process.argv = ['node', 'playwright', 'test', ...args];
  vi.spyOn(fs, 'existsSync').mockImplementation((path) =>
    String(path).endsWith('/instance/e2e') ? downstreamSpecs : existsSync(path)
  );
  vi.resetModules();
  const { default: config } = await import('../../playwright.config');
  const names = (config.projects ?? []).map(({ name }) => name ?? '');
  return OPT_IN_PROJECTS.filter((name) => names.includes(name));
}

describe('the opt-in modes of the Playwright configuration', () => {
  it("collects a downstream's own specs where their directory exists", async () => {
    const downstreamSpecs = true;
    expect(
      await collectedOptInProjects([EDGE, FRONTEND], ['--project', 'downstream-e2e'], { downstreamSpecs })
    ).toContain('downstream-e2e');
    expect(await collectedOptInProjects([], [], { downstreamSpecs })).toEqual([]);
  });

  it('collects no opt-in project when no mode variable is set, and needs no named project', async () => {
    expect(await collectedOptInProjects([], [])).toEqual([]);
  });

  it.each([
    { variables: [EDGE], projects: ['edge-host-mode'] },
    { variables: [FIXTURE], projects: ['downstream-fixture'] },
    { variables: [FRONTEND], projects: ['central-bank-id'] },
    { variables: [EDGE, FRONTEND], projects: ['central-recovery', 'admin-across-hosts', 'two-project-isolation'] }
  ])('under $variables collects exactly $projects, each of which may be named', async ({ variables, projects }) => {
    for (const name of projects)
      expect(await collectedOptInProjects(variables, [`--project=${name}`])).toEqual(projects);
    expect(await collectedOptInProjects(variables, ['--project', ...projects])).toEqual(projects);
  });

  it.each([[EDGE], [FRONTEND], [FIXTURE]])('refuses %s with no named project', async (variable) => {
    await expect(collectedOptInProjects([variable], [])).rejects.toThrow(
      `${variable} set, but the command line names no --project`
    );
  });

  it.each([
    { variables: [EDGE], name: 'voter-journey', needs: 'none of the mode variables' },
    { variables: [EDGE], name: 'edge-*', needs: 'none of the mode variables' },
    { variables: [EDGE], name: 'central-recovery', needs: `${EDGE} and ${FRONTEND}` },
    { variables: [FRONTEND], name: 'central-recovery', needs: `${EDGE} and ${FRONTEND}` },
    { variables: [EDGE, FRONTEND], name: 'central-bank-id', needs: FRONTEND },
    { variables: [EDGE, FIXTURE], name: 'downstream-fixture', needs: FIXTURE }
  ])('refuses $name under $variables, naming what it needs', async ({ variables, name, needs }) => {
    await expect(collectedOptInProjects(variables, [`--project=${name}`])).rejects.toThrow(
      `\`${name}\` needs ${needs}`
    );
  });

  it('refuses a run that names a fitting project beside one that does not fit', async () => {
    await expect(collectedOptInProjects([EDGE], ['--project', 'edge-host-mode', 'voter-journey'])).rejects.toThrow(
      '`voter-journey` needs none of the mode variables'
    );
  });

  it('checks no command line in a worker, and collects the same projects there', async () => {
    expect(await collectedOptInProjects([EDGE], [], { worker: true })).toEqual(['edge-host-mode']);
  });
});
