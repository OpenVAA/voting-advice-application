/**
 * `CopyLinkDialog.svelte`: the answer of the `copyLink` action as the dialog shows it, and an answer that arrives after the dialog was closed, which it does not show.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const track = vi.fn();
vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t, track: (...args: Array<unknown>) => track(...args) })
}));

const runCommand = vi.fn();
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    commands: fakeAdminCommands((name, payload) => runCommand(name, payload)),
    t,
    track: (...args: Array<unknown>) => track(...args)
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

const refreshAll = vi.fn();

vi.mock('$app/navigation', () => ({
  refreshAll: () => refreshAll()
}));

const CopyLinkDialog = (await import('./CopyLinkDialog.svelte')).default;

const TEST_ID = 'copy';
const LINK = 'https://vaa.example.test/en/auth/confirm?type=recovery#token_hash=abc';

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  refreshAll.mockReset();
  track.mockReset();
  runCommand.mockReset();
});

/** Answers the Command when the test chooses. */
function deferredAnswer(): (body: unknown) => void {
  const { promise, resolve } = Promise.withResolvers<unknown>();
  runCommand.mockReturnValue(promise);
  return resolve;
}

function render(): { target: HTMLElement; open: () => void } {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(CopyLinkDialog, {
    target,
    props: {
      contestant: { type: 'candidate', id: 'c1' },
      target: { userId: 'u1', mail: 'recovery' },
      contestantName: 'Anna Aalto',
      'data-testid': TEST_ID
    }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return {
    target,
    open: () => {
      component.openModal();
      flushSync();
    }
  };
}

function click(target: HTMLElement, testId: string): void {
  const element = target.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  expect(element, testId).not.toBeNull();
  element!.click();
  flushSync();
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await tick();
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
}

describe('CopyLinkDialog', () => {
  it('shows the link the Command answered, asked for with its kind', async () => {
    const release = deferredAnswer();
    const { target, open } = render();
    open();
    expect(target.querySelector('h2')?.textContent).toContain('actions.copyReset');
    expect(target.textContent).toContain('dialogs.copyLink.resetBody');
    click(target, `${TEST_ID}-show`);
    expect(runCommand).toHaveBeenCalledExactlyOnceWith('copyLink', {
      contestant: { type: 'candidate', id: 'c1' },
      target: { userId: 'u1', mail: 'recovery' }
    });
    release({ type: 'success', status: 200, data: { type: 'link', link: LINK } });
    await settle();
    const field = target.querySelector<HTMLInputElement>(`[data-testid="${TEST_ID}-value"]`)!;
    expect(field.value).toBe(LINK);
    expect(document.activeElement).toBe(field);
    expect(document.getElementById(field.getAttribute('aria-describedby')!)?.textContent).toContain('resetBody');
    expect(track.mock.calls).toEqual([
      ['adminContestants_linkMade', { entityType: 'candidate', mail: 'recovery', action: 'copy' }]
    ]);
  });

  it('does not show a link answered after the dialog was closed, and reads the page data again', async () => {
    const release = deferredAnswer();
    const { target, open } = render();
    open();
    click(target, `${TEST_ID}-show`);
    click(target, `${TEST_ID}-close`);
    release({ type: 'success', status: 200, data: { type: 'link', link: LINK } });
    await settle();
    expect(target.querySelector(`[data-testid="${TEST_ID}-value"]`)).toBeNull();
    expect(refreshAll).toHaveBeenCalledTimes(1);
    expect(track).not.toHaveBeenCalled();

    open();
    expect(target.querySelector(`[data-testid="${TEST_ID}-value"]`)).toBeNull();
    expect(target.querySelector(`[data-testid="${TEST_ID}-error"]`)).toBeNull();
  });

  it.each([401, 403])('says the caller is not allowed for a %i failure', async (status) => {
    const release = deferredAnswer();
    const { target, open } = render();
    open();
    click(target, `${TEST_ID}-show`);
    release({ type: 'failure', status, data: { type: 'forbidden' } });
    await settle();
    expect(target.querySelector(`[data-testid="${TEST_ID}-error"]`)?.textContent).toContain(
      'adminApp.contestants.refusals.forbidden'
    );
  });
});
