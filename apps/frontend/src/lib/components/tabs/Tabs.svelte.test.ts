/**
 * `Tabs.svelte` marks the tab whose `id ?? label` equals `activeTab`, falls back to the first tab, hands the activated tab to `onChange`, and follows the WAI-ARIA tabs pattern: roles, a roving tabindex and the Arrow/Home/End keys with automatic activation.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tabKey } from './tabKey';
import { activeTabIndex, tabId, tabPanelAttributes, tabPanelId } from './tabPanel';
import Tabs from './Tabs.svelte';
import type { Tab } from './Tabs.type';

type TestTab = Tab & { extra: number };

const TABS: Array<TestTab> = [
  { id: 'info', label: 'Basic info', extra: 1 },
  { id: 'opinions', label: 'Opinions', extra: 2 },
  { label: 'Unkeyed', extra: 3 }
];

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(props: { activeTab?: string; id?: string; onChange?: (tab: TestTab) => void }): Array<HTMLElement> {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(Tabs<TestTab>, { target, props: { tabs: TABS, ...props } });
  flushSync();
  return Array.from(target.querySelectorAll<HTMLElement>('[role="tab"]'));
}

function activeLabels(tabs: Array<HTMLElement>): Array<string> {
  return tabs.filter((tab) => tab.getAttribute('aria-selected') === 'true').map((tab) => tab.textContent!.trim());
}

function selection(tabs: Array<HTMLElement>): Array<string | null> {
  return tabs.map((tab) => tab.getAttribute('aria-selected'));
}

function tabIndexes(tabs: Array<HTMLElement>): Array<number> {
  return tabs.map((tab) => tab.tabIndex);
}

function press(tab: HTMLElement, key: string): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  tab.dispatchEvent(event);
  flushSync();
  return event;
}

describe('tabKey', () => {
  it('is the id when present and the label otherwise', () => {
    expect(tabKey({ id: 'a', label: 'A' })).toBe('a');
    expect(tabKey({ label: 'A' })).toBe('A');
  });
});

describe('Tabs', () => {
  it('says how many things a tab holds after its label', () => {
    target = document.body.appendChild(document.createElement('div'));
    component = mount(Tabs, { target, props: { tabs: [{ label: 'Candidates', count: 0 }, { label: 'Parties' }] } });
    flushSync();
    const tabs = [...target.querySelectorAll('[role="tab"]')];
    expect(tabs.map((tab) => tab.textContent?.trim().replace(/\s+/g, ' '))).toEqual(['Candidates 0', 'Parties']);
    // A count ends the tab's text: nothing, not even white space, follows it.
    expect(tabs[0].textContent).toMatch(/0$/);
  });

  it('shows a mark as a dot, and a warning mark as an icon, each with its label as tooltip and text', () => {
    target = document.body.appendChild(document.createElement('div'));
    component = mount(Tabs, {
      target,
      props: {
        tabs: [
          { label: 'Text', mark: { label: 'Unsaved changes' } },
          { label: 'Answers', mark: { label: 'Something to fix', warning: true } },
          { label: 'Scope' }
        ]
      }
    });
    flushSync();
    const marks = [...target.querySelectorAll('[role="tab"]')].map((tab) => tab.querySelector('[title]'));
    expect(marks.map((mark) => mark?.getAttribute('title'))).toEqual([
      'Unsaved changes',
      'Something to fix',
      undefined
    ]);
    expect(marks.map((mark) => mark?.querySelector('.sr-only')?.textContent)).toEqual([
      'Unsaved changes',
      'Something to fix',
      undefined
    ]);
    expect(marks[0]!.classList.contains('rounded-full')).toBe(true);
    expect(marks[0]!.querySelector('svg')).toBeNull();
    expect(marks[1]!.classList.contains('rounded-full')).toBe(false);
    expect(marks[1]!.querySelector('svg')).not.toBeNull();
  });

  it('marks the tab whose id matches activeTab', () => {
    expect(activeLabels(render({ activeTab: 'opinions' }))).toEqual(['Opinions']);
  });

  it('matches a tab without an id by its label', () => {
    expect(activeLabels(render({ activeTab: 'Unkeyed' }))).toEqual(['Unkeyed']);
  });

  it('does not match a keyed tab by its label', () => {
    expect(activeLabels(render({ activeTab: 'Opinions' }))).toEqual(['Basic info']);
  });

  it('falls back to the first tab when activeTab is unset or matches no tab', () => {
    expect(activeLabels(render({}))).toEqual(['Basic info']);
    unmount(component!);
    target.remove();
    expect(activeLabels(render({ activeTab: 'missing' }))).toEqual(['Basic info']);
  });

  it('activates a clicked tab and passes the tab object to onChange', () => {
    const onChange = vi.fn();
    const tabs = render({ onChange });
    tabs[1].click();
    flushSync();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(TABS[1]);
    expect(activeLabels(tabs)).toEqual(['Opinions']);
  });

  it('renders a tablist of native tab buttons controlling one panel', () => {
    const tabs = render({ id: 'x' });
    expect(target.querySelector('[role="tablist"]')).not.toBeNull();
    expect(tabs).toHaveLength(3);
    tabs.forEach((tab, index) => {
      expect(tab.tagName).toBe('BUTTON');
      expect(tab.getAttribute('type')).toBe('button');
      expect(tab.id).toBe(`x-tab-${index}`);
      expect(tab.getAttribute('aria-controls')).toBe('x-panel');
    });
  });

  it('selects the active tab and gives only it a tab stop', () => {
    const tabs = render({ activeTab: 'opinions' });
    expect(selection(tabs)).toEqual(['false', 'true', 'false']);
    expect(tabIndexes(tabs)).toEqual([-1, 0, -1]);
  });

  it('moves focus and selection to the next tab on ArrowRight', () => {
    const onChange = vi.fn();
    const tabs = render({ onChange });
    tabs[0].focus();
    press(tabs[0], 'ArrowRight');
    expect(document.activeElement).toBe(tabs[1]);
    expect(selection(tabs)).toEqual(['false', 'true', 'false']);
    expect(tabIndexes(tabs)).toEqual([-1, 0, -1]);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(TABS[1]);
  });

  it('wraps with the arrow keys and jumps with Home and End', () => {
    const tabs = render({});
    tabs[0].focus();
    press(tabs[0], 'ArrowLeft');
    expect(document.activeElement).toBe(tabs[2]);
    expect(activeLabels(tabs)).toEqual(['Unkeyed']);
    press(tabs[2], 'ArrowRight');
    expect(document.activeElement).toBe(tabs[0]);
    expect(activeLabels(tabs)).toEqual(['Basic info']);
    press(tabs[0], 'End');
    expect(document.activeElement).toBe(tabs[2]);
    expect(activeLabels(tabs)).toEqual(['Unkeyed']);
    press(tabs[2], 'Home');
    expect(document.activeElement).toBe(tabs[0]);
    expect(activeLabels(tabs)).toEqual(['Basic info']);
  });

  it('ignores other keys', () => {
    const onChange = vi.fn();
    const tabs = render({ onChange });
    tabs[0].focus();
    const event = press(tabs[0], 'a');
    expect(document.activeElement).toBe(tabs[0]);
    expect(activeLabels(tabs)).toEqual(['Basic info']);
    expect(event.defaultPrevented).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('leaves Alt+ArrowRight to the browser', () => {
    const onChange = vi.fn();
    const tabs = render({ onChange });
    tabs[0].focus();
    const event = new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true, cancelable: true });
    tabs[0].dispatchEvent(event);
    flushSync();
    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(tabs[0]);
    expect(activeLabels(tabs)).toEqual(['Basic info']);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('tab ids and the active index', () => {
  it('finds the active tab by its key and falls back to the first', () => {
    expect(activeTabIndex(TABS, 'opinions')).toBe(1);
    expect(activeTabIndex(TABS, 'Unkeyed')).toBe(2);
    expect(activeTabIndex(TABS, 'missing')).toBe(0);
    expect(activeTabIndex(TABS)).toBe(0);
  });

  it('builds the tab and panel ids from the base id', () => {
    expect(tabId('x', 2)).toBe('x-tab-2');
    expect(tabPanelId('x')).toBe('x-panel');
  });
});

describe('tabPanelAttributes', () => {
  it('labels the panel by the active tab', () => {
    expect(tabPanelAttributes('x', TABS, tabKey(TABS[2]))).toEqual({
      role: 'tabpanel',
      id: 'x-panel',
      'aria-labelledby': 'x-tab-2',
      tabindex: 0
    });
  });

  it('labels the panel by the first tab when the key matches no tab', () => {
    expect(tabPanelAttributes('x', TABS, 'missing')['aria-labelledby']).toBe('x-tab-0');
  });
});
