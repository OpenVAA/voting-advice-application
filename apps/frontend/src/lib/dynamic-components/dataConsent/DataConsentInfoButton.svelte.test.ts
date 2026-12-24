/**
 * `DataConsentInfoButton`, mounted against a fake app context, for the description its dialog shows: the anonymous one, or the one that names the research identifier while the tab holds one.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';

const { context, research } = vi.hoisted(() => {
  const research = { testCondition: undefined, holdsTrackingId: false };
  return { context: { t: (key: string) => key, research }, research };
});

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const DataConsentInfoButton = (await import('./DataConsentInfoButton.svelte')).default;

let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
  research.holdsTrackingId = false;
});

/** Mount the button and return the keys of its dialog's texts. */
function dialogKeys(): Array<string> {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(DataConsentInfoButton, { target });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  return [...target.querySelectorAll('dialog p')].map((p) => p.textContent?.trim() ?? '');
}

it('describes the collection as anonymous while the tab holds no research tracking id', () => {
  const keys = dialogKeys();
  expect(keys).toContain('common.privacy.dataCollection.content');
  expect(keys).not.toContain('common.privacy.dataCollection.contentTracked');
});

it('names the research identifier while the tab holds one', () => {
  research.holdsTrackingId = true;
  const keys = dialogKeys();
  expect(keys).toContain('common.privacy.dataCollection.contentTracked');
  expect(keys).not.toContain('common.privacy.dataCollection.content');
});
