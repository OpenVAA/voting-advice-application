/**
 * `LeaveDialog.svelte`, with its `beforeNavigate` callback captured: a held navigation opens the dialog, Cancel stays and the confirm goes on, a stay after a leave asks afresh, `follow` asks nothing, and Log out keeps or discards the work.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { HeldLeave } from '#lib/components/preventNavigation/index.ts';

const mocks = vi.hoisted(() => ({
  goto: vi.fn(async (_url: URL) => undefined),
  navigationGuards: [] as Array<(navigation: unknown) => void>,
  registered: [] as Array<{ keep: () => void; discard: () => void }>
}));

function t(key: string): string {
  return key;
}
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));
vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  beforeNavigate: (guard: (navigation: unknown) => void) => mocks.navigationGuards.push(guard),
  goto: mocks.goto
}));
vi.mock('#lib/components/preventNavigation/navigationGuards.ts', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  registerNavigationGuard: (guard: { keep: () => void; discard: () => void }) => {
    mocks.registered.push(guard);
    return () => undefined;
  }
}));

const LeaveDialog = (await import('./LeaveDialog.svelte')).default;

const CONFIRM = 'leave-confirm';
const AWAY = new URL('/away', window.location.href);

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  mocks.goto.mockClear();
  mocks.navigationGuards.length = 0;
  mocks.registered.length = 0;
});

function render(isActive: () => boolean = () => true) {
  const target = document.body.appendChild(document.createElement('div'));
  const keep = vi.fn();
  const onDiscard = vi.fn();
  const component = mount(LeaveDialog, {
    target,
    props: {
      isActive,
      keep,
      onDiscard,
      title: 'Leave without saving?',
      confirmLabel: 'Leave without saving',
      confirmTestId: CONFIRM,
      children: createRawSnippet(() => ({ render: () => '<p>Your changes will be lost.</p>' }))
    }
  }) as unknown as { follow: (leave: HeldLeave) => void };
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { target, component, keep, onDiscard };
}

/** Navigate away, and say whether the navigation was held. */
function leave(): boolean {
  const cancel = vi.fn();
  mocks.navigationGuards.at(-1)!({ type: 'link', to: { url: AWAY }, cancel });
  flushSync();
  return cancel.mock.calls.length > 0;
}

function openDialog(target: HTMLElement): HTMLDialogElement | null {
  return target.querySelector<HTMLDialogElement>('dialog[open]');
}

async function press(target: HTMLElement, label: string): Promise<void> {
  [...openDialog(target)!.querySelectorAll('button')].find((button) => button.textContent?.trim() === label)!.click();
  flushSync();
  await tick();
  flushSync();
}

describe('LeaveDialog', () => {
  it('lets a navigation through while there is no unsaved work', () => {
    const { target } = render(() => false);
    expect(leave()).toBe(false);
    expect(openDialog(target)).toBeNull();
  });

  it('holds a navigation and asks, with no axe violations', async () => {
    const { target } = render();
    expect(leave()).toBe(true);
    expect(openDialog(target)!.textContent).toContain('Your changes will be lost.');
    await expectNoAxeViolations(target);
  });

  it('Cancel stays and focuses the unsaved work', async () => {
    const { target, keep } = render();
    leave();
    await press(target, 'common.cancel');
    expect(openDialog(target)).toBeNull();
    expect(keep).toHaveBeenCalledTimes(1);
    expect(mocks.goto).not.toHaveBeenCalled();
  });

  it('the confirm goes on, and a later Cancel still stays', async () => {
    const { target, keep } = render();
    leave();
    await press(target, 'Leave without saving');
    expect(mocks.goto).toHaveBeenCalledWith(AWAY);
    expect(keep).not.toHaveBeenCalled();
    expect(leave()).toBe(false);

    expect(leave()).toBe(true);
    await press(target, 'common.cancel');
    expect(keep).toHaveBeenCalledTimes(1);
    expect(mocks.goto).toHaveBeenCalledTimes(1);
  });

  it('`follow` goes on without asking', () => {
    const { target, component } = render();
    component.follow({ url: AWAY });
    expect(mocks.goto).toHaveBeenCalledWith(AWAY);
    expect(leave()).toBe(false);
    expect(openDialog(target)).toBeNull();
  });

  it('tells its page when Log out keeps or discards the work', () => {
    const { keep, onDiscard } = render();
    const [guard] = mocks.registered;
    guard.keep();
    expect(keep).toHaveBeenCalledTimes(1);
    expect(onDiscard).not.toHaveBeenCalled();
    guard.discard();
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });
});
