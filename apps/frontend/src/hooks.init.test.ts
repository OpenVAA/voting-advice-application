/**
 * The production server's start-up `init`: in `single` mode it warms the pinned project's entry in the locale memo, whatever default the project names; in `host` mode it reads nothing.
 *
 * The start-up rule, the shutdown listeners and the project-resolution configuration are replaced, and so is the locale memo, so no read leaves the test.
 *
 * @vitest-environment node
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { init } from './hooks.server';
import type * as ProjectLocalesModule from '#lib/server/i18n/projectLocales.ts';
import type * as ShutdownLogModule from '#lib/server/shutdown/shutdownLog.ts';

const { config, memo } = vi.hoisted(() => ({
  config: { value: undefined as unknown },
  memo: {
    resolve: vi.fn(async () => ({ defaultLocale: 'fi', locales: ['fi'], known: true })),
    forget: vi.fn()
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
vi.mock('#lib/server/i18n/projectLocales.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof ProjectLocalesModule>()),
  projectLocales: memo
}));

const PINNED = '00000000-0000-0000-0000-000000000001';

afterEach(() => {
  memo.resolve.mockClear();
});

describe('init', () => {
  it("warms the pinned project's locales in single mode and starts on a default other than the build's base locale", async () => {
    config.value = { mode: 'single', pinnedProjectId: PINNED };

    await expect(init()).resolves.toBeUndefined();

    expect(memo.resolve.mock.calls).toEqual([[PINNED]]);
  });

  it('reads no locales in host mode', async () => {
    config.value = { mode: 'host', deploymentHosts: new Set(['vaalit.example']) };

    await init();

    expect(memo.resolve).not.toHaveBeenCalled();
  });
});
