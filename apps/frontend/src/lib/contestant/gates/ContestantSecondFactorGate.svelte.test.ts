/**
 * `ContestantSecondFactorGate`, mounted for real against a fake contestant context, auth context and page.
 *
 * What this file holds:
 *
 * 1. **An account with no factor sets one up.** The view starts a set-up and shows its secret. A confirmed code sends `contestantSecondFactor_setUp` once, before the load is rerun, and a refused one sends nothing.
 * 2. **An account with a factor, or one whose state could not be read, is asked for a code.** No set-up is started, no secret is shown, and a confirmed code reruns the load and sends nothing.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { context, enrollSecondFactor, page, refreshAll, track, verifySecondFactor } = vi.hoisted(() => {
  const track = vi.fn();
  return {
    context: { t: (key: string) => key, logout: vi.fn(async () => undefined), track },
    enrollSecondFactor: vi.fn(),
    page: { data: {} as { secondFactor?: { enrolled: boolean } } },
    refreshAll: vi.fn(),
    track,
    verifySecondFactor: vi.fn()
  };
});

vi.mock('#lib/contexts/contestant/contestantContext.svelte.ts', () => ({ getContestantContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/auth/index.ts', () => ({ getAuthContext: () => ({ enrollSecondFactor, verifySecondFactor }) }));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ video: { hasContent: false }, setRouteTitle: () => undefined })
}));

vi.mock('$app/state', () => ({ page }));

// The other members stay the resolvable stubs: components the gate reaches import them too.
vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  refreshAll
}));

// jsdom has no `window.matchMedia`, and `svelte/motion` reads it when the gate's layout components are imported. The stub answers "no preference".
if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false
    })
  });
}

const ContestantSecondFactorGate = (await import('./ContestantSecondFactorGate.svelte')).default;

const ENROLLMENT = { factorId: 'factor-1', qrCode: 'data:image/svg+xml;utf-8,<svg/>', secret: 'SAMPLESECRET' };

let teardown: Array<() => void> = [];

beforeEach(() => {
  enrollSecondFactor.mockResolvedValue(ENROLLMENT);
  verifySecondFactor.mockResolvedValue({ type: 'success' });
  refreshAll.mockResolvedValue(undefined);
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  vi.resetAllMocks();
});

/** Let the form's awaited calls settle, then apply the state they wrote. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  flushSync();
}

/**
 * Show the gate on a page whose data carry the given second factor.
 * @param secondFactor - The state the load answered, `undefined` when it could not be read.
 * @returns The element the gate is mounted in.
 */
async function render(secondFactor: { enrolled: boolean } | undefined): Promise<HTMLElement> {
  page.data = { secondFactor };
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(ContestantSecondFactorGate, { target, props: {} });
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  flushSync();
  await settle();
  return target;
}

/** Type a code and press Confirm. */
async function confirmCode(target: HTMLElement): Promise<void> {
  const field = target.querySelector<HTMLInputElement>('input[name="code"]');
  expect(field, 'the code field should be rendered').not.toBeNull();
  field!.value = '123456';
  field!.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  const submit = target.querySelector<HTMLButtonElement>('[data-testid="second-factor-submit"]');
  expect(submit?.disabled, 'Confirm should be available').toBe(false);
  submit!.click();
  await settle();
}

describe('ContestantSecondFactorGate — an account with no factor', () => {
  it('starts a set-up and shows its secret', async () => {
    const target = await render({ enrolled: false });

    expect(enrollSecondFactor).toHaveBeenCalledTimes(1);
    expect(target.querySelector('[data-testid="second-factor-secret"]')?.textContent?.trim()).toBe(ENROLLMENT.secret);
  });

  it('sends the set-up event once a code is confirmed, and then reruns the load', async () => {
    const target = await render({ enrolled: false });

    await confirmCode(target);

    expect(verifySecondFactor).toHaveBeenCalledWith({ code: '123456', factorId: ENROLLMENT.factorId });
    expect(track.mock.calls).toEqual([['contestantSecondFactor_setUp']]);
    expect(refreshAll).toHaveBeenCalledTimes(1);
    expect(track.mock.invocationCallOrder[0]).toBeLessThan(refreshAll.mock.invocationCallOrder[0]);
  });

  it('sends nothing for a refused code', async () => {
    verifySecondFactor.mockResolvedValue({ type: 'failure', reason: 'wrong' });
    const target = await render({ enrolled: false });

    await confirmCode(target);

    expect(verifySecondFactor).toHaveBeenCalledTimes(1);
    expect(track).not.toHaveBeenCalled();
    expect(refreshAll).not.toHaveBeenCalled();
  });
});

describe.each([
  ['an account with a factor', { enrolled: true }],
  ['an account whose state could not be read', undefined]
])('ContestantSecondFactorGate — %s', (_, secondFactor) => {
  it('asks for a code, starts no set-up and shows no secret', async () => {
    const target = await render(secondFactor);

    expect(target.querySelector('input[name="code"]')).not.toBeNull();
    expect(enrollSecondFactor).not.toHaveBeenCalled();
    expect(target.querySelector('[data-testid="second-factor-secret"]')).toBeNull();
  });

  it('reruns the load once a code is confirmed, and sends no event', async () => {
    const target = await render(secondFactor);

    await confirmCode(target);

    expect(refreshAll).toHaveBeenCalledTimes(1);
    expect(track).not.toHaveBeenCalled();
  });
});
