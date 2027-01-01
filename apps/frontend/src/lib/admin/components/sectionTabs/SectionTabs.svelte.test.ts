/**
 * `SectionTabs.svelte`: one part shown at a time, the part kept in the address, the arrow keys, the dot of a tab and a link into a hidden part.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { SectionTabsProps } from './SectionTabs.type';

const mocks = vi.hoisted(() => ({ replaceState: vi.fn(), url: new URL('http://localhost/admin/questions/1') }));

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t: (key: string) => key }) }));
vi.mock('$app/navigation', () => ({ replaceState: mocks.replaceState }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return mocks.url;
    },
    state: {}
  }
}));

const { SectionTabs } = await import('./index');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  mocks.replaceState.mockClear();
  mocks.url = new URL('http://localhost/admin/questions/1');
});

function part(html: string) {
  return createRawSnippet(() => ({ render: () => html }));
}

function render(props: Partial<SectionTabsProps> = {}): HTMLElement {
  const target = document.body.appendChild(document.createElement('main'));
  const component = mount(SectionTabs, {
    target,
    props: {
      label: 'Parts',
      tabs: [
        { id: 'text', label: 'Text', content: part('<p>Text part</p>') },
        { id: 'answers', label: 'Answers', content: part('<p><input id="choice" aria-label="Choice" /></p>') },
        { id: 'filters', label: 'Filters', content: part('<p>Filters part</p>') }
      ],
      ...props
    }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

const IDS = ['text', 'answers', 'filters'];

function tab(target: HTMLElement, id: string): HTMLElement {
  return target.querySelector<HTMLElement>(`[data-testid="tab-${IDS.indexOf(id)}"]`)!;
}

function panel(target: HTMLElement, id: string): HTMLElement {
  return target.querySelector<HTMLElement>(`[data-testid="section-panel-${id}"]`)!;
}

function shown(target: HTMLElement): Array<string> {
  return [...target.querySelectorAll<HTMLElement>('[data-part]')]
    .filter((each) => !each.hidden)
    .map((each) => each.dataset.part!);
}

describe('SectionTabs', () => {
  it('shows the first part, keeps the others in the document and names each panel by its tab', async () => {
    const target = render();
    expect(shown(target)).toEqual(['text']);
    expect(target.querySelectorAll('[data-part]')).toHaveLength(3);
    expect(target.querySelectorAll('[role="tabpanel"]')).toHaveLength(1);
    expect(tab(target, 'text').getAttribute('aria-selected')).toBe('true');
    expect(tab(target, 'answers').tabIndex).toBe(-1);
    expect(panel(target, 'text').getAttribute('aria-labelledby')).toBe(tab(target, 'text').id);
    expect(tab(target, 'answers').getAttribute('aria-controls')).toBe(panel(target, 'text').id);
    await expectNoAxeViolations(target);
  });

  it('shows the part the address names', () => {
    mocks.url = new URL('http://localhost/admin/questions/1?part=filters');
    expect(shown(render())).toEqual(['filters']);
  });

  it('shows a part when its tab is chosen and writes it into the address, the first one as no parameter', () => {
    const target = render();
    tab(target, 'answers').click();
    flushSync();
    expect(shown(target)).toEqual(['answers']);
    expect(String(mocks.replaceState.mock.lastCall![0])).toContain('part=answers');
    tab(target, 'text').click();
    flushSync();
    expect(String(mocks.replaceState.mock.lastCall![0])).not.toContain('part=');
  });

  it('moves with the arrow keys, Home and End, showing the part and taking the focus along', () => {
    const target = render();
    tab(target, 'text').focus();
    function press(key: string): void {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      flushSync();
    }
    press('ArrowRight');
    expect(shown(target)).toEqual(['answers']);
    expect(document.activeElement).toBe(tab(target, 'answers'));
    press('End');
    expect(shown(target)).toEqual(['filters']);
    press('ArrowRight');
    expect(shown(target)).toEqual(['text']);
  });

  it('marks a tab with a dot that says what it means', () => {
    const target = render({
      tabs: [
        { id: 'text', label: 'Text', content: part('<p>a</p>'), mark: 'changed' },
        { id: 'answers', label: 'Answers', content: part('<p>b</p>'), mark: 'problem' }
      ]
    });
    expect(tab(target, 'text').textContent).toContain('adminApp.components.sectionTabs.changed');
    expect(tab(target, 'answers').textContent).toContain('adminApp.components.sectionTabs.problem');
  });

  it('shows the part that holds the target of a link on the page', () => {
    const target = render();
    const link = target.appendChild(document.createElement('a'));
    link.href = '#choice';
    link.addEventListener('click', (event) => event.preventDefault());
    link.click();
    flushSync();
    expect(shown(target)).toEqual(['answers']);
  });
});
