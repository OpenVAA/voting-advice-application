/**
 * The client hooks: `init` installs the error reporter, and `handleError` reports an unexpected error of status 500 or above and answers the error page with the status, as the server hook does.
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NavigationEvent } from '@sveltejs/kit';

const reporter = vi.hoisted(() => ({
  installClientErrorReporter: vi.fn(),
  reportNavigationError: vi.fn()
}));

vi.mock('#lib/clientErrors/reporter.ts', () => reporter);

// The module seeds the tab's locale routing from `<html>` when it loads; this suite runs without a DOM.
vi.hoisted(() => vi.stubGlobal('document', { documentElement: {} }));
vi.mock('#lib/i18n/strategy.ts', () => ({
  PROJECT_STRATEGY: 'custom-project',
  projectLocaleOfUrl: vi.fn(),
  seedBrowserLocaleRouting: vi.fn()
}));
vi.mock('#lib/paraglide/runtime.js', () => ({ defineCustomClientStrategy: vi.fn() }));

const { handleError, init } = await import('./hooks.client');

/**
 * A navigation event on the given route.
 *
 * @param id - The route id.
 */
function eventOn(id: string | null): NavigationEvent {
  return { route: { id }, params: {}, url: new URL('http://localhost/') } as unknown as NavigationEvent;
}

beforeEach(() => {
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  reporter.installClientErrorReporter.mockReset();
  reporter.reportNavigationError.mockReset();
  vi.restoreAllMocks();
});

describe('handleError', () => {
  it('reports an error of status 500 with its route id and answers the message 500', async () => {
    const error = new TypeError('y');
    const answer = await handleError!({
      kind: 'unknown',
      error,
      event: eventOn('/(voters)/elections')
    });
    expect(answer).toEqual({ message: '500' });
    expect(reporter.reportNavigationError).toHaveBeenCalledExactlyOnceWith(error, '/(voters)/elections', 500);
  });

  it('reports nothing for a missing page and answers the message 404', async () => {
    const answer = await handleError!({
      kind: 'framework',
      error: { status: 404, message: 'Not Found' },
      event: eventOn(null)
    });
    expect(answer).toEqual({ message: '404' });
    expect(reporter.reportNavigationError).not.toHaveBeenCalled();
  });

  it('keeps an app error as thrown and reports nothing', async () => {
    const answer = await handleError!({
      kind: 'app',
      error: { status: 403, message: '403' },
      event: eventOn(null)
    });
    expect(answer).toBeUndefined();
    expect(reporter.reportNavigationError).not.toHaveBeenCalled();
  });

  it('answers without throwing when the reporter throws', async () => {
    reporter.reportNavigationError.mockImplementation(() => {
      throw new Error('reporter broken');
    });
    const answer = await handleError!({
      kind: 'unknown',
      error: new Error('x'),
      event: eventOn(null)
    });
    expect(answer).toEqual({ message: '500' });
  });
});

describe('init', () => {
  it('installs the reporter once, and importing the hooks installs nothing', async () => {
    expect(reporter.installClientErrorReporter).not.toHaveBeenCalled();
    await init!();
    expect(reporter.installClientErrorReporter).toHaveBeenCalledOnce();
  });
});
