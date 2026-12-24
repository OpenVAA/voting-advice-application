/**
 * `ShareAction`, mounted against fake app and layout contexts and a fake `page` on a results URL, for what a press does: it hands the share texts and the localized front page, made absolute, to the Web Share API where the browser has it; a cancelled share does nothing; any other failure, or no Web Share API, copies that link, shows the result in a toast and announces it in a polite live region, both of which empty after four seconds; a second copy within them is announced again; a failed copy is shown and announced too; a press while a share is unfinished does nothing; and each share sends one `share` event with its method and outcome, a failed copy none.
 *
 * Messages are their keys.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';

const { box, tracking } = vi.hoisted(() => ({
  box: { action: 'show' as 'show' | 'hide' },
  tracking: {
    track: vi.fn(),
    startPageview: vi.fn(),
    submitAllEvents: vi.fn(),
    resetAllEvents: vi.fn(),
    setPageVisible: vi.fn()
  }
}));

vi.mock('$app/state', () => ({
  page: { url: new URL('https://vaa.example.org/fi/results/candidate/abc?answers=secret') }
}));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    ...tracking,
    t: (key: string) => key,
    getRoute: { current: (route: string) => (route === 'Home' ? '/fi' : `/fi/${route}`) }
  })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    topBarSettings: {
      get current() {
        return { actions: { share: box.action } };
      }
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const ShareAction = (await import('./ShareAction.svelte')).default;

const FRONT_PAGE = 'https://vaa.example.org/fi';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;
let writeText: ReturnType<typeof vi.fn>;

function render(): void {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(ShareAction, { target });
  flushSync();
}

function button(): HTMLButtonElement | null {
  return target.querySelector<HTMLButtonElement>('[data-testid="header-share"]');
}

/** The text of the polite live region. */
function announced(): string | undefined {
  return target.querySelector('[data-testid="header-share-status"]')?.textContent?.trim();
}

/** The toast, which carries `data-share-toast` only while it is shown. */
function toast(): HTMLElement | null {
  return target.querySelector<HTMLElement>('[data-share-toast]');
}

function toastText(): string | undefined {
  return toast()?.textContent?.trim();
}

function advance(ms: number): void {
  vi.advanceTimersByTime(ms);
  flushSync();
}

/** Let settled promises' reactions run, and the DOM follow them. */
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  flushSync();
}

function setShare(share: ((data: ShareData) => Promise<void>) | undefined): void {
  Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: share });
}

beforeEach(() => {
  box.action = 'show';
  writeText = vi.fn(async () => undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, writable: true, value: { writeText } });
  setShare(undefined);
});

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
  vi.useRealTimers();
  for (const fn of Object.values(tracking)) fn.mockReset();
  // Leave no stub on the shared `navigator`.
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'clipboard');
});

function expectNoTracking(): void {
  for (const fn of Object.values(tracking)) expect(fn).not.toHaveBeenCalled();
}

/** Assert that `track` was called once, with this `share` event, and no other tracking function was called. */
function expectTracked(attributes: { method: string; outcome: string }): void {
  const { track, ...others } = tracking;
  expect(track.mock.calls).toEqual([['share', attributes]]);
  for (const fn of Object.values(others)) expect(fn).not.toHaveBeenCalled();
}

/**
 * Run `action` and answer the errors that reached no handler meanwhile. The test runner's own listeners are set aside, as they would fail the run.
 */
async function unhandledDuring(action: () => Promise<void>): Promise<Array<unknown>> {
  const listeners = process.listeners('unhandledRejection');
  const errors: Array<unknown> = [];
  function collect(error: unknown): void {
    errors.push(error);
  }
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', collect);
  try {
    await action();
    // Node reports an unhandled rejection only after the microtasks of the turn.
    await new Promise((resolve) => setTimeout(resolve, 0));
  } finally {
    process.off('unhandledRejection', collect);
    for (const listener of listeners) process.on('unhandledRejection', listener);
  }
  return errors;
}

describe('ShareAction', () => {
  it('is hidden while the share action is off', () => {
    box.action = 'hide';
    render();
    expect(button()).toBeNull();
  });

  it('is named by its button text', () => {
    render();
    expect(button()?.getAttribute('aria-label')).toBe('components.share.button');
  });

  it('hands the share texts and the front page, not the current page, to the Web Share API', async () => {
    const share = vi.fn(async () => undefined);
    setShare(share);
    render();
    button()!.click();
    await settle();
    expect(share).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith({
      title: 'dynamic.share.title',
      text: 'dynamic.share.description',
      url: FRONT_PAGE
    });
    expect(writeText).not.toHaveBeenCalled();
    expect(toast()).toBeNull();
    expect(announced()).toBe('');
    expectTracked({ method: 'sheet', outcome: 'completed' });
  });

  it('copies and announces nothing when the share is cancelled', async () => {
    setShare(vi.fn(async () => Promise.reject(new DOMException('cancelled', 'AbortError'))));
    render();
    button()!.click();
    await settle();
    expect(writeText).not.toHaveBeenCalled();
    expect(toast()).toBeNull();
    expect(announced()).toBe('');
    expectTracked({ method: 'sheet', outcome: 'cancelled' });
  });

  it('copies the link and announces it when the share fails otherwise', async () => {
    setShare(vi.fn(async () => Promise.reject(new DOMException('denied', 'NotAllowedError'))));
    render();
    button()!.click();
    await settle();
    expect(writeText).toHaveBeenCalledWith(FRONT_PAGE);
    expect(toastText()).toBe('components.share.linkCopied');
    expectTracked({ method: 'clipboard', outcome: 'completed' });
  });

  it('copies the link without the Web Share API, shows and politely announces it, and clears both after four seconds', async () => {
    vi.useFakeTimers();
    render();
    button()!.click();
    await settle();
    expect(writeText).toHaveBeenCalledWith(FRONT_PAGE);
    const region = target.querySelector('[data-testid="header-share-status"]')!;
    expect(region.getAttribute('role')).toBe('status');
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(toastText()).toBe('components.share.linkCopied');
    expect(toast()?.getAttribute('aria-hidden')).toBe('true');
    advance(ANNOUNCEMENT_DELAY_MS);
    expect(announced()).toBe('components.share.linkCopied');
    advance(3999 - ANNOUNCEMENT_DELAY_MS);
    expect(toastText()).toBe('components.share.linkCopied');
    expect(announced()).toBe('components.share.linkCopied');
    advance(1);
    expect(toast()).toBeNull();
    expect(announced()).toBe('');
    expectTracked({ method: 'clipboard', outcome: 'completed' });
  });

  it('announces a second copy made while the first is still shown', async () => {
    vi.useFakeTimers();
    render();
    button()!.click();
    await settle();
    advance(ANNOUNCEMENT_DELAY_MS);
    expect(announced()).toBe('components.share.linkCopied');

    button()!.click();
    await settle();
    expect(toastText()).toBe('components.share.linkCopied');
    // The region is emptied first, so that the same text is a change to announce.
    expect(announced()).toBe('');
    advance(ANNOUNCEMENT_DELAY_MS);
    expect(announced()).toBe('components.share.linkCopied');
  });

  it('shows and announces a copy that failed', async () => {
    vi.useFakeTimers();
    writeText.mockRejectedValueOnce(new Error('no clipboard'));
    render();
    button()!.click();
    await settle();
    expect(toastText()).toBe('components.share.copyFailed');
    advance(ANNOUNCEMENT_DELAY_MS);
    expect(announced()).toBe('components.share.copyFailed');
    expectNoTracking();
  });

  it('shows and announces a copy that failed after a share that failed', async () => {
    vi.useFakeTimers();
    setShare(vi.fn(async () => Promise.reject(new DOMException('denied', 'NotAllowedError'))));
    writeText.mockRejectedValueOnce(new Error('no clipboard'));
    render();
    button()!.click();
    await settle();
    expect(toastText()).toBe('components.share.copyFailed');
    advance(ANNOUNCEMENT_DELAY_MS);
    expect(announced()).toBe('components.share.copyFailed');
    expectNoTracking();
  });

  it.each([
    ['resolved', (end: PromiseWithResolvers<void>) => end.resolve(), 'completed'],
    [
      'rejected',
      (end: PromiseWithResolvers<void>) => end.reject(new DOMException('cancelled', 'AbortError')),
      'cancelled'
    ]
  ] as const)(
    'ignores a press while the share sheet is open, and shares again once the first has %s',
    async (_, finish, outcome) => {
      const first = Promise.withResolvers<void>();
      const share = vi
        .fn<() => Promise<void>>()
        .mockReturnValueOnce(first.promise)
        // What a browser answers to a second share while the first is open.
        .mockRejectedValue(new DOMException('a share is open', 'InvalidStateError'));
      setShare(share);
      render();
      button()!.click();
      await settle();
      button()!.click();
      await settle();
      expect(button()!.disabled).toBe(false);
      expect(share).toHaveBeenCalledTimes(1);
      expect(writeText).not.toHaveBeenCalled();
      expectNoTracking();

      finish(first);
      await settle();
      expectTracked({ method: 'sheet', outcome });

      button()!.click();
      await settle();
      expect(share).toHaveBeenCalledTimes(2);
    }
  );

  it('ignores a press while the link is being copied', async () => {
    const copy = Promise.withResolvers<undefined>();
    writeText.mockReturnValueOnce(copy.promise);
    render();
    button()!.click();
    await settle();
    button()!.click();
    await settle();
    expect(writeText).toHaveBeenCalledTimes(1);
    copy.resolve(undefined);
    await settle();
    expectTracked({ method: 'clipboard', outcome: 'completed' });
  });

  it('does not copy the link when tracking a completed share throws', async () => {
    const error = new Error('tracking failed');
    setShare(vi.fn(async () => undefined));
    tracking.track.mockImplementationOnce(() => {
      throw error;
    });
    render();
    const unhandled = await unhandledDuring(async () => {
      button()!.click();
      await settle();
    });
    expect(tracking.track).toHaveBeenCalledTimes(1);
    expect(writeText).not.toHaveBeenCalled();
    expect(toast()).toBeNull();
    expect(unhandled).toEqual([error]);
  });

  it('does not announce a failed copy when tracking a copied link throws', async () => {
    const error = new Error('tracking failed');
    tracking.track.mockImplementationOnce(() => {
      throw error;
    });
    render();
    const unhandled = await unhandledDuring(async () => {
      button()!.click();
      await settle();
    });
    expect(tracking.track).toHaveBeenCalledTimes(1);
    expect(toastText()).toBe('components.share.linkCopied');
    expect(unhandled).toEqual([error]);
  });

  it('passes axe with the toast and the announcement shown', async () => {
    vi.useFakeTimers();
    render();
    button()!.click();
    await settle();
    advance(ANNOUNCEMENT_DELAY_MS);
    expect(toastText()).toBe('components.share.linkCopied');
    expect(announced()).toBe('components.share.linkCopied');
    // axe waits on real timers.
    vi.useRealTimers();
    await expectNoAxeViolations(target);
  });
});
