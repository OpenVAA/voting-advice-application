/**
 * The server's memo of the project's default locale: one read per window, a bounded first read, the last good value kept and re-applied on every call, and the build/column check that refuses a value other than the base locale.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDefaultLocale, locales, setDefaultLocale } from '#lib/i18n/index.ts';
import { createProjectDefaultLocaleSource } from './projectDefaultLocale';
import type { MockInstance } from 'vitest';

const fallback = getDefaultLocale();
const [a, b] = locales.filter((locale) => locale !== fallback);
const NOT_OFFERED = 'xx';
const DISAGREEMENT = "but this build's base locale is";

let clock = 0;
function now(): number {
  return clock;
}
let warn: MockInstance<typeof log.warn>;
let error: MockInstance<typeof log.error>;

/** A read whose answers are queued; it answers the last one again once the queue is empty. */
function queuedRead(...answers: Array<string | null | Error>) {
  let last: string | null | Error = null;
  return vi.fn(async () => {
    if (answers.length) last = answers.shift()!;
    if (last instanceof Error) throw last;
    return last;
  });
}

/** Let the background read started by the last `resolve()` settle. */
async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

function errorsWithDisagreement(): number {
  return error.mock.calls.filter(([message]) => String(message).includes(DISAGREEMENT)).length;
}

beforeEach(() => {
  clock = 0;
  warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
  error = vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  setDefaultLocale(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('createProjectDefaultLocaleSource', () => {
  it('awaits the first read and applies its answer', async () => {
    const read = queuedRead(a);
    const source = createProjectDefaultLocaleSource({ read, now, baseLocale: a });

    expect(await source.resolve()).toBe(a);
    expect(getDefaultLocale()).toBe(a);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('does not read again inside the window', async () => {
    const read = queuedRead(a);
    const source = createProjectDefaultLocaleSource({ read, now, baseLocale: a });
    await source.resolve();
    clock = 59_999;

    expect(await source.resolve()).toBe(a);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('re-applies its own value on a cache hit after another writer changed the default', async () => {
    const source = createProjectDefaultLocaleSource({ read: queuedRead(a), now, baseLocale: a });
    await source.resolve();
    setDefaultLocale(b);

    expect(await source.resolve()).toBe(a);
    expect(getDefaultLocale()).toBe(a);
  });

  it('answers the old value at once after the window, refreshes once in the background, then answers the new one', async () => {
    const read = queuedRead(NOT_OFFERED, a);
    const source = createProjectDefaultLocaleSource({ read, now, baseLocale: a });
    await source.resolve();
    clock = 60_000;

    const [first, second] = await Promise.all([source.resolve(), source.resolve()]);
    expect(first).toBe(fallback);
    expect(second).toBe(fallback);
    expect(read).toHaveBeenCalledTimes(2);

    await flush();
    expect(await source.resolve()).toBe(a);
    expect(getDefaultLocale()).toBe(a);
  });

  it('keeps the last good value when a read fails, and warns once per failure streak', async () => {
    const read = queuedRead(a, new Error('down'), new Error('still down'), NOT_OFFERED);
    const source = createProjectDefaultLocaleSource({ read, now, baseLocale: a });
    await source.resolve();

    clock = 60_000;
    await source.resolve();
    await flush();
    expect(await source.resolve()).toBe(a);
    await flush();
    expect(await source.resolve()).toBe(a);
    await flush();
    expect(warn).toHaveBeenCalledTimes(1);

    expect(await source.resolve()).toBe(fallback);
  });

  it('answers the fallback when the first read does not settle within firstReadTimeoutMs', async () => {
    vi.useFakeTimers();
    const read = vi.fn(() => new Promise<string | null>(() => undefined));
    const source = createProjectDefaultLocaleSource({ read, now, baseLocale: fallback, firstReadTimeoutMs: 2_000 });

    const answer = source.resolve();
    await vi.advanceTimersByTimeAsync(2_000);

    expect(await answer).toBe(fallback);
    expect(getDefaultLocale()).toBe(fallback);
  });

  it('treats a NULL answer as no project: warns without naming the column, keeps the fallback and reads again', async () => {
    const read = queuedRead(null, null, a);
    const source = createProjectDefaultLocaleSource({ read, now, baseLocale: a });

    expect(await source.resolve()).toBe(fallback);
    expect(await source.resolve()).toBe(fallback);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).not.toContain('projects.default_locale');
    expect(read).toHaveBeenCalledTimes(2);

    expect(await source.resolve()).toBe(a);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('keeps the fallback for a locale that is not offered and logs it once', async () => {
    const read = queuedRead(NOT_OFFERED);
    const source = createProjectDefaultLocaleSource({ read, now, baseLocale: fallback });

    expect(await source.resolve()).toBe(fallback);
    clock = 60_000;
    await source.resolve();
    await flush();
    expect(await source.resolve()).toBe(fallback);

    const notOffered = error.mock.calls.filter(([message]) => String(message).includes(NOT_OFFERED));
    expect(notOffered).toHaveLength(1);
    expect(String(notOffered[0][0])).toContain(fallback);
  });

  it("refuses a first answer other than the build's base locale: keeps the fallback and reports the disagreement", async () => {
    const source = createProjectDefaultLocaleSource({ read: queuedRead(a), now, baseLocale: fallback });

    expect(await source.resolve()).toBe(fallback);
    expect(getDefaultLocale()).toBe(fallback);
    const disagreement = source.disagreement();
    expect(disagreement).toBeDefined();
    for (const part of [a, fallback, 'projects.default_locale', 'supportedLocales', 'instance/staticSettings.json'])
      expect(disagreement).toContain(part);
  });

  it('keeps the last agreeing value when a later answer names another locale, and applies the column again once it agrees', async () => {
    const read = queuedRead(a, b, a);
    const source = createProjectDefaultLocaleSource({ read, now, baseLocale: a });
    expect(await source.resolve()).toBe(a);

    clock = 60_000;
    await source.resolve();
    await flush();
    expect(await source.resolve()).toBe(a);
    expect(getDefaultLocale()).toBe(a);
    expect(source.disagreement()).toContain(`"${b}"`);

    clock = 120_000;
    await source.resolve();
    await flush();
    expect(await source.resolve()).toBe(a);
    expect(source.disagreement()).toBeUndefined();
  });

  it("logs a disagreement with the build's base locale once per pair, naming both values and the remedy", async () => {
    const read = queuedRead(a, a, b);
    const source = createProjectDefaultLocaleSource({ read, now, baseLocale: fallback });
    await source.resolve();
    clock = 60_000;
    await source.resolve();
    await flush();

    expect(errorsWithDisagreement()).toBe(1);
    const message = String(error.mock.calls.find(([m]) => String(m).includes(DISAGREEMENT))![0]);
    for (const part of [a, fallback, 'projects.default_locale', 'supportedLocales', 'instance/staticSettings.json'])
      expect(message).toContain(part);

    clock = 120_000;
    await source.resolve();
    await flush();
    expect(errorsWithDisagreement()).toBe(2);
    expect(await source.resolve()).toBe(fallback);
  });

  it('logs nothing and reports no disagreement when the column and the base locale agree', async () => {
    const source = createProjectDefaultLocaleSource({ read: queuedRead(a), now, baseLocale: a });
    await source.resolve();

    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(source.disagreement()).toBeUndefined();
  });
});
