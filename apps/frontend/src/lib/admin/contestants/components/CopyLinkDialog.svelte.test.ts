/**
 * `CopyLinkDialog.svelte`: the answer of the `copyLink` action as the dialog shows it, and an answer that arrives after the dialog was closed, which it does not show.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

const invalidateAll = vi.fn();

vi.mock('$app/navigation', () => ({
  invalidateAll: () => invalidateAll()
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
  invalidateAll.mockReset();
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
    props: { target: { userId: 'u1' }, contestantName: 'Anna Aalto', 'data-testid': TEST_ID }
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
  it('shows the link the action answered', async () => {
    const release = deferredAnswer();
    const target = render();
    click(target, TEST_ID);
    click(target, `${TEST_ID}-show`);
    release({ type: 'success', status: 200, data: { type: 'link', link: LINK } });
    await settle();
    expect(target.querySelector<HTMLInputElement>(`[data-testid="${TEST_ID}-link"]`)?.value).toBe(LINK);
  });

  it('does not show a link answered after the dialog was closed, and reads the page data again', async () => {
    const release = deferredAnswer();
    const target = render();
    click(target, TEST_ID);
    click(target, `${TEST_ID}-show`);
    click(target, `${TEST_ID}-close`);
    release({ type: 'success', status: 200, data: { type: 'link', link: LINK } });
    await settle();
    expect(target.querySelector(`[data-testid="${TEST_ID}-link"]`)).toBeNull();
    expect(invalidateAll).toHaveBeenCalledTimes(1);

    click(target, TEST_ID);
    expect(target.querySelector(`[data-testid="${TEST_ID}-link"]`)).toBeNull();
    expect(target.querySelector(`[data-testid="${TEST_ID}-status"]`)?.textContent?.trim()).toBe('');
  });

  it.each([401, 403])('says the caller is not allowed for a %i failure', async (status) => {
    const release = deferredAnswer();
    const target = render();
    click(target, TEST_ID);
    click(target, `${TEST_ID}-show`);
    release({ type: 'failure', status, data: { type: 'forbidden' } });
    await settle();
    expect(target.querySelector(`[data-testid="${TEST_ID}-status"]`)?.textContent).toContain(
      'adminApp.contestants.refusals.forbidden'
    );
  });
});
