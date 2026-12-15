/**
 * The production server's start-up `init`: in `single` mode it reads the pinned project's default locale and refuses to start when the column disagrees with the build's base locale; in `host` mode it reads nothing.
 *
 * The start-up rule, the shutdown listeners and the project-resolution configuration are replaced, and so are the default-locale memo and its reader factory, so no read leaves the test.
 *
 * @vitest-environment node
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { init } from './hooks.server';
import type * as DefaultLocaleModule from '#lib/server/i18n/projectDefaultLocale.ts';
import type * as ShutdownLogModule from '#lib/server/shutdown/shutdownLog.ts';

const { config, createProjectDefaultLocaleReader, memo } = vi.hoisted(() => ({
  config: { value: undefined as unknown },
  createProjectDefaultLocaleReader: vi.fn((projectId: string) => ({
    projectId,
    getProjectDefaultLocale: async () => null
  })),
  memo: {
    resolve: vi.fn(async () => 'fi'),
    disagreement: vi.fn((): string | undefined => undefined)
  }
}));

vi.mock('$app/env', () => ({ browser: false, dev: false, building: false, version: 'test' }));
vi.mock('#lib/server/startup/requiredEnv.ts', () => ({ missingRequiredEnv: () => [] }));
vi.mock('#lib/server/shutdown/shutdownExit.ts', () => ({ registerShutdownExit: () => undefined }));
vi.mock('#lib/server/shutdown/shutdownLog.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof ShutdownLogModule>()),
  registerShutdownLog: () => undefined
}));
vi.mock('#lib/server/project/resolution.ts', () => ({ projectResolution: () => config.value }));
vi.mock('#lib/server/i18n/projectDefaultLocale.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof DefaultLocaleModule>()),
  createProjectDefaultLocaleReader,
  projectDefaultLocale: memo
}));

const PINNED = '00000000-0000-0000-0000-000000000001';

afterEach(() => {
  createProjectDefaultLocaleReader.mockClear();
  memo.resolve.mockClear();
  memo.disagreement.mockReset();
  memo.disagreement.mockReturnValue(undefined);
});

describe('init', () => {
  it("reads the pinned project's default locale in single mode", async () => {
    config.value = { mode: 'single', pinnedProjectId: PINNED };

    await init();

    expect(createProjectDefaultLocaleReader.mock.calls).toEqual([[PINNED]]);
    expect(memo.resolve).toHaveBeenCalledTimes(1);
    expect(memo.disagreement).toHaveBeenCalledWith(PINNED);
  });

  it("refuses to start in single mode when the pinned project's column disagrees", async () => {
    config.value = { mode: 'single', pinnedProjectId: PINNED };
    memo.disagreement.mockReturnValue('the column disagrees');

    await expect(init()).rejects.toThrow('the column disagrees');
  });

  it('reads no default locale and checks nothing in host mode', async () => {
    config.value = { mode: 'host', deploymentHosts: new Set(['vaalit.example']) };

    await init();

    expect(createProjectDefaultLocaleReader).not.toHaveBeenCalled();
    expect(memo.resolve).not.toHaveBeenCalled();
    expect(memo.disagreement).not.toHaveBeenCalled();
  });
});
