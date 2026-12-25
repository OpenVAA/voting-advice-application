/**
 * `CopyLinkDialog.svelte`: the answer of the `copyLink` action as the dialog shows it, and an answer that arrives after the dialog was closed, which it does not show.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const track = vi.fn();
vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t, track: (...args: Array<unknown>) => track(...args) })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

const refreshAll = vi.fn();

vi.mock('$app/navigation', () => ({
  refreshAll: () => refreshAll()
}));

vi.mock('$app/forms', () => ({
  deserialize: (text: string) => JSON.parse(text)
}));

const CopyLinkDialog = (await import('./CopyLinkDialog.svelte')).default;

const TEST_ID = 'copy';
const LINK = 'https://vaa.example.test/en/auth/confirm?token_hash=abc&type=recovery';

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
  vi.unstubAllGlobals();
});

/** Stub `fetch` with one answer the test releases when it chooses. */
function deferredAnswer(): (body: unknown) => void {
  const { promise: answer, resolve: release } = Promise.withResolvers<unknown>();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      const body = await answer;
      return { text: async () => JSON.stringify(body) };
    })
  );
  return release;
}

function render(): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(CopyLinkDialog, {
    target,
    props: {
      entityType: 'candidate',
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
  return target;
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
  it('shows the link the action answered, asked for with its kind', async () => {
    const release = deferredAnswer();
    const target = render();
    expect(target.querySelector(`[data-testid="${TEST_ID}"]`)?.textContent).toContain('actions.copyReset');
    click(target, TEST_ID);
    expect(target.textContent).toContain('dialogs.copyLink.resetBody');
    click(target, `${TEST_ID}-show`);
    const body = vi.mocked(fetch).mock.calls[0][1]?.body as FormData;
    expect(Object.fromEntries(body)).toEqual({ userId: 'u1', mail: 'recovery' });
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
    const target = render();
    click(target, TEST_ID);
    click(target, `${TEST_ID}-show`);
    click(target, `${TEST_ID}-close`);
    release({ type: 'success', status: 200, data: { type: 'link', link: LINK } });
    await settle();
    expect(target.querySelector(`[data-testid="${TEST_ID}-value"]`)).toBeNull();
    expect(refreshAll).toHaveBeenCalledTimes(1);
    expect(track).not.toHaveBeenCalled();

    click(target, TEST_ID);
    expect(target.querySelector(`[data-testid="${TEST_ID}-value"]`)).toBeNull();
    expect(target.querySelector(`[data-testid="${TEST_ID}-error"]`)).toBeNull();
  });

  it.each([401, 403])('says the caller is not allowed for a %i failure', async (status) => {
    const release = deferredAnswer();
    const target = render();
    click(target, TEST_ID);
    click(target, `${TEST_ID}-show`);
    release({ type: 'failure', status, data: { type: 'forbidden' } });
    await settle();
    expect(target.querySelector(`[data-testid="${TEST_ID}-error"]`)?.textContent).toContain(
      'adminApp.contestants.refusals.forbidden'
    );
  });
});
