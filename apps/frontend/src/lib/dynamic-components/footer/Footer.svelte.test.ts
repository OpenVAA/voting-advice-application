import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const context = vi.hoisted(() => ({
  t: (key: string) => key,
  appCustomization: { current: { publisherName: 'Publisher' as string | undefined } },
  appSettings: { footer: { showCredit: true } }
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));

const Footer = (await import('./Footer.svelte')).default;

let teardown: (() => void) | undefined;
afterEach(() => teardown?.());

function render(): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(Footer, { target });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  return target;
}

describe('Footer', () => {
  it.each([true, false])('names the publisher, and OpenVAA only when the setting says so: %s', (showCredit) => {
    context.appSettings.footer.showCredit = showCredit;

    const target = render();

    expect(target.textContent).toContain('common.publishedBy');
    expect(target.textContent?.includes('common.madeWithPrefix')).toBe(showCredit);
    expect(target.textContent?.includes('•')).toBe(showCredit);
    expect(target.querySelector('a') !== null).toBe(showCredit);
  });
});
