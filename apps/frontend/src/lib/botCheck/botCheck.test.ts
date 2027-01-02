// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const constants = vi.hoisted(() => ({ PUBLIC_CAPTCHA_SITE_ID: '' }));
vi.mock('#lib/utils/constants.ts', () => ({ constants }));

type WidgetOptions = Record<string, (token?: string) => void> & { sitekey: string };

/** Loads a fresh copy of the module, so that each test starts with no script and no widget, and attaches a slot to it. */
async function freshModule() {
  vi.resetModules();
  const module = await import('./botCheck.ts');
  const slot = document.createElement('div');
  document.body.append(slot);
  return { ...module, slot, detach: module.botCheckSlot(slot) };
}

/** Stands in for the provider's script: the API appears when the script element is added. */
function provider() {
  const api = {
    options: undefined as WidgetOptions | undefined,
    render: vi.fn((_: HTMLElement, options: WidgetOptions) => {
      api.options = options;
      return `widget-${api.render.mock.calls.length}`;
    }),
    execute: vi.fn(),
    remove: vi.fn()
  };
  const observer = new MutationObserver(() => {
    const script = document.head.querySelector('script');
    if (!script || (window as { turnstile?: unknown }).turnstile) return;
    (window as { turnstile?: unknown }).turnstile = api;
    script.dispatchEvent(new Event('load'));
  });
  observer.observe(document.head, { childList: true });
  return { api, stop: () => observer.disconnect() };
}

describe('takeBotCheckToken', () => {
  let stop: () => void = Function.prototype as () => void;

  beforeEach(() => {
    constants.PUBLIC_CAPTCHA_SITE_ID = 'site-key';
  });

  afterEach(() => {
    stop();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    delete (window as { turnstile?: unknown }).turnstile;
  });

  it('loads nothing and answers nothing while the check is off', async () => {
    constants.PUBLIC_CAPTCHA_SITE_ID = '';
    const { takeBotCheckToken, botCheckSiteKey } = await freshModule();
    expect(botCheckSiteKey()).toBeUndefined();
    await expect(takeBotCheckToken('Check')).resolves.toBeUndefined();
    expect(document.head.querySelector('script')).toBeNull();
  });

  it('draws a widget in a named region of the slot, answers its token and removes it', async () => {
    const { api, stop: end } = provider();
    stop = end;
    const { takeBotCheckToken, BOT_CHECK_REGION_ID, slot } = await freshModule();

    const first = takeBotCheckToken('Check that you are not a robot');
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledOnce());
    const region = document.getElementById(BOT_CHECK_REGION_ID)!;
    expect(slot.contains(region)).toBe(true);
    expect(region.getAttribute('role')).toBe('group');
    expect(region.getAttribute('aria-label')).toBe('Check that you are not a robot');
    expect(api.options).toMatchObject({ sitekey: 'site-key', execution: 'execute', appearance: 'interaction-only' });
    api.options!.callback('token-1');
    await expect(first).resolves.toBe('token-1');
    await vi.waitFor(() => expect(slot.childElementCount).toBe(0));
    expect(api.remove).toHaveBeenCalledExactlyOnceWith('widget-1');

    const second = takeBotCheckToken('Check that you are not a robot');
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(2));
    expect(api.render).toHaveBeenCalledTimes(2);
    api.options!.callback('token-2');
    await expect(second).resolves.toBe('token-2');
  });

  it('answers nothing when the page holds no slot, and when the slot goes while a token is awaited', async () => {
    const { api, stop: end } = provider();
    stop = end;
    const { takeBotCheckToken, botCheckSlot, detach, slot } = await freshModule();
    const awaited = takeBotCheckToken('Check');
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledOnce());
    detach();
    await expect(awaited).resolves.toBeUndefined();

    await expect(takeBotCheckToken('Check')).resolves.toBeUndefined();
    expect(api.render).toHaveBeenCalledOnce();

    // A page's slot that goes after the next page's is attached leaves the new one in place.
    const detachOld = botCheckSlot(document.createElement('div'));
    botCheckSlot(slot);
    detachOld();
    const next = takeBotCheckToken('Check');
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(2));
    api.options!.callback('token');
    await expect(next).resolves.toBe('token');
  });

  it('moves focus to the region when the provider wants the visitor to act', async () => {
    const { api, stop: end } = provider();
    stop = end;
    const { takeBotCheckToken, BOT_CHECK_REGION_ID } = await freshModule();
    const token = takeBotCheckToken('Check');
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledOnce());
    api.options!['before-interactive-callback']();
    expect(document.activeElement).toBe(document.getElementById(BOT_CHECK_REGION_ID));
    api.options!.callback('token');
    await token;
  });

  it('answers nothing when the provider reports an error, and when its script does not load', async () => {
    const { api, stop: end } = provider();
    stop = end;
    const { takeBotCheckToken } = await freshModule();
    const failed = takeBotCheckToken('Check');
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledOnce());
    api.options!['error-callback']();
    await expect(failed).resolves.toBeUndefined();

    end();
    document.head.innerHTML = '';
    delete (window as { turnstile?: unknown }).turnstile;
    const fresh = await freshModule();
    const unloaded = fresh.takeBotCheckToken('Check');
    await vi.waitFor(() => expect(document.head.querySelector('script')).not.toBeNull());
    document.head.querySelector('script')!.dispatchEvent(new Event('error'));
    await expect(unloaded).resolves.toBeUndefined();
  });

  it('gives up a script that never answers', async () => {
    vi.useFakeTimers();
    stop = () => vi.useRealTimers();
    const { takeBotCheckToken } = await freshModule();
    const hanging = takeBotCheckToken('Check');
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(hanging).resolves.toBeUndefined();
    expect(document.head.querySelector('script')).toBeNull();
  });
});

describe('withBotCheckToken', () => {
  it('runs at once with no token while the check is off, and never asks for the label', async () => {
    constants.PUBLIC_CAPTCHA_SITE_ID = '';
    const { withBotCheckToken } = await freshModule();
    const label = vi.fn(() => 'Check');
    expect(withBotCheckToken(label, (token) => [token])).toEqual([undefined]);
    expect(label).not.toHaveBeenCalled();
  });

  it('runs with the token once it is taken while the check is on', async () => {
    constants.PUBLIC_CAPTCHA_SITE_ID = 'site-key';
    const { api, stop } = provider();
    const { withBotCheckToken } = await freshModule();
    const result = withBotCheckToken(
      () => 'Check',
      (token) => [token]
    );
    expect(result).toBeInstanceOf(Promise);
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledOnce());
    api.options!.callback('token');
    await expect(result).resolves.toEqual(['token']);
    stop();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    delete (window as { turnstile?: unknown }).turnstile;
  });
});
