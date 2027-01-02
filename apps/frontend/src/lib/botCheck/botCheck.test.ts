// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const constants = vi.hoisted(() => ({ PUBLIC_BOT_CHECK_SITE_KEY: '' }));
vi.mock('#lib/utils/constants.ts', () => ({ constants }));
vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getLocale: () => 'fi'
}));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t: (key: string) => key }) }));

type WidgetOptions = Record<string, (token?: string) => void> & { sitekey: string };

/** Loads a fresh copy of the module, so that each test starts with no script and no widget, and mounts the page's `BotCheck` with it. */
async function freshModule() {
  vi.resetModules();
  const module = await import('./botCheck.ts');
  const { flushSync, mount, unmount } = await import('svelte');
  const { BotCheck } = await import('#lib/components/botCheck/index.ts');
  const page = document.createElement('div');
  document.body.append(page);
  /** Mounts a `BotCheck`, and answers the function that takes it off the page. */
  function addRegion(): () => void {
    const component = mount(BotCheck, { target: page });
    flushSync();
    return () => {
      unmount(component);
      flushSync();
    };
  }
  const removeRegion = addRegion();
  return { ...module, page, addRegion, removeRegion, flushSync };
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
    constants.PUBLIC_BOT_CHECK_SITE_KEY = 'site-key';
  });

  afterEach(() => {
    stop();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    delete (window as { turnstile?: unknown }).turnstile;
  });

  it('loads nothing and answers nothing while the check is off', async () => {
    constants.PUBLIC_BOT_CHECK_SITE_KEY = '';
    const { takeBotCheckToken, botCheckSiteKey, page } = await freshModule();
    expect(botCheckSiteKey()).toBeUndefined();
    expect(page.childElementCount).toBe(0);
    await expect(takeBotCheckToken()).resolves.toBeUndefined();
    expect(document.head.querySelector('script')).toBeNull();
  });

  it('draws a widget of its own for each request in the named region, answers its token and removes it', async () => {
    const { api, stop: end } = provider();
    stop = end;
    const { takeBotCheckToken, BOT_CHECK_REGION_ID, page } = await freshModule();
    const region = document.getElementById(BOT_CHECK_REGION_ID)!;
    expect(page.contains(region)).toBe(true);
    expect(region.getAttribute('role')).toBe('group');
    expect(region.getAttribute('aria-label')).toBe('common.botCheck.label');

    const first = takeBotCheckToken();
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledOnce());
    const firstElement = api.render.mock.calls[0][0];
    expect(firstElement.parentElement).toBe(region);
    expect(api.execute).toHaveBeenCalledWith(firstElement);
    expect(api.options).toMatchObject({
      sitekey: 'site-key',
      language: 'fi',
      execution: 'execute',
      appearance: 'interaction-only'
    });
    api.options!.callback('token-1');
    await expect(first).resolves.toBe('token-1');

    // The second request starts while the region of the first is still sliding shut.
    const second = takeBotCheckToken();
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(2));
    const secondElement = api.render.mock.calls[1][0];
    expect(secondElement).not.toBe(firstElement);
    await vi.waitFor(() => expect(firstElement.isConnected).toBe(false));
    expect(api.remove).toHaveBeenCalledExactlyOnceWith('widget-1');
    expect(secondElement.parentElement).toBe(region);
    api.options!.callback('token-2');
    await expect(second).resolves.toBe('token-2');
    await vi.waitFor(() => expect(region.childElementCount).toBe(0));
  });

  it.each([
    [299, 'compact'],
    [300, 'normal']
  ])('draws in a region %i px wide a widget of the size %s', async (width, size) => {
    const clientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
    const { api, stop: end } = provider();
    stop = () => {
      end();
      clientWidth.mockRestore();
    };
    const { takeBotCheckToken } = await freshModule();
    const token = takeBotCheckToken();
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledOnce());
    expect(api.options).toMatchObject({ size });
    api.options!.callback('token');
    await token;
  });

  it('answers nothing when the page holds no region, and when the region goes while a token is awaited', async () => {
    const { api, stop: end } = provider();
    stop = end;
    const { takeBotCheckToken, addRegion, removeRegion } = await freshModule();
    const awaited = takeBotCheckToken();
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledOnce());
    removeRegion();
    await expect(awaited).resolves.toBeUndefined();

    await expect(takeBotCheckToken()).resolves.toBeUndefined();
    expect(api.render).toHaveBeenCalledOnce();

    // A page's region that goes after the next page's is added leaves the new one in place.
    const removeOld = addRegion();
    addRegion();
    removeOld();
    const next = takeBotCheckToken();
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(2));
    api.options!.callback('token');
    await expect(next).resolves.toBe('token');
  });

  it('keeps the region open for a newer request that takes it over from one still awaited', async () => {
    const { api, stop: end } = provider();
    stop = end;
    const { takeBotCheckToken, BOT_CHECK_REGION_ID, flushSync } = await freshModule();
    const region = document.getElementById(BOT_CHECK_REGION_ID)!;
    const older = takeBotCheckToken();
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledOnce());
    const newer = takeBotCheckToken();
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(2));
    api.options!['before-interactive-callback']();
    await expect(older).resolves.toBeUndefined();
    flushSync();
    expect(region.hasAttribute('aria-hidden')).toBe(false);
    expect([...region.children]).toEqual([api.render.mock.calls[1][0]]);

    api.options!.callback('token');
    await expect(newer).resolves.toBe('token');
    flushSync();
    expect(region.getAttribute('aria-hidden')).toBe('true');
  });

  it('moves focus to the region when the provider wants the visitor to act', async () => {
    const { api, stop: end } = provider();
    stop = end;
    const { takeBotCheckToken, BOT_CHECK_REGION_ID } = await freshModule();
    const token = takeBotCheckToken();
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledOnce());
    api.options!['before-interactive-callback']();
    expect(document.activeElement).toBe(document.getElementById(BOT_CHECK_REGION_ID));
    api.options!.callback('token');
    await token;
  });

  it('gives focus back to the button that opened the check, and leaves focus the visitor has moved alone', async () => {
    const { api, stop: end } = provider();
    stop = end;
    const { takeBotCheckToken, BOT_CHECK_REGION_ID } = await freshModule();
    const region = document.getElementById(BOT_CHECK_REGION_ID)!;
    const [button, other] = [document.createElement('button'), document.createElement('button')];
    document.body.append(button, other);

    button.focus();
    const first = takeBotCheckToken();
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledOnce());
    api.options!['before-interactive-callback']();
    expect(document.activeElement).toBe(region);
    api.options!.callback('token');
    await first;
    expect(document.activeElement).toBe(button);

    const second = takeBotCheckToken();
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledTimes(2));
    api.options!['before-interactive-callback']();
    other.focus();
    api.options!.callback('token');
    await second;
    expect(document.activeElement).toBe(other);
  });

  it('answers nothing when the provider reports an error, and when its script does not load', async () => {
    const { api, stop: end } = provider();
    stop = end;
    const { takeBotCheckToken } = await freshModule();
    const failed = takeBotCheckToken();
    await vi.waitFor(() => expect(api.execute).toHaveBeenCalledOnce());
    api.options!['error-callback']();
    await expect(failed).resolves.toBeUndefined();

    end();
    document.head.innerHTML = '';
    delete (window as { turnstile?: unknown }).turnstile;
    const fresh = await freshModule();
    const unloaded = fresh.takeBotCheckToken();
    await vi.waitFor(() => expect(document.head.querySelector('script')).not.toBeNull());
    document.head.querySelector('script')!.dispatchEvent(new Event('error'));
    await expect(unloaded).resolves.toBeUndefined();
  });

  it('gives up a script that never answers', async () => {
    vi.useFakeTimers();
    stop = () => vi.useRealTimers();
    const { takeBotCheckToken } = await freshModule();
    const hanging = takeBotCheckToken();
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(hanging).resolves.toBeUndefined();
    expect(document.head.querySelector('script')).toBeNull();
  });
});
