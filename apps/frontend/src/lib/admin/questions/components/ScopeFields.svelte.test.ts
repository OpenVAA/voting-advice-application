/**
 * `ScopeFields.svelte`, mounted for real, with the shared `Input`, against fake contexts whose `t` returns its key: the filters shown by what the project holds, what each posts, the stored elections posted while their filter is hidden, a filter closed with one option, the options a category's lists leave, "No filter", the `change` told to the form, and the `unknownScope` error on the first filter shown.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { ScopeFieldsProps } from './ScopeFields.type';

function t(key: string): string {
  return key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t,
    translate: (value: unknown) => value,
    darkMode: false
  })
}));

const { default: ScopeFields } = await import('./ScopeFields.svelte');

const EL_1 = '00000000-0000-4000-8000-0000000000e1';
const EL_2 = '00000000-0000-4000-8000-0000000000e2';
const CO_1 = '00000000-0000-4000-8000-0000000000c1';
const ELECTIONS = [
  { id: EL_1, name: 'Election one' },
  { id: EL_2, name: 'Election two' }
];
const CONSTITUENCIES = [{ id: CO_1, name: 'North' }];
const Q = 'adminApp.questions';

let teardown: Array<() => void> = [];

beforeAll(() => {
  // jsdom does not lay out, and has no `scrollIntoView`, which moving the highlight calls.
  Element.prototype.scrollIntoView ??= () => undefined;
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: Partial<ScopeFieldsProps> = {}): HTMLElement {
  const target = document.body.appendChild(document.createElement('form'));
  const component = mount(ScopeFields, {
    target,
    props: {
      id: 's',
      elections: ELECTIONS,
      constituencies: CONSTITUENCIES,
      initialElections: [],
      hint: 'Nothing checked means all',
      testIdPrefix: 'p',
      entityTypeLabel: (type) => `label-${type}`,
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

function labels(root: ParentNode): Array<string> {
  return [...root.querySelectorAll('label')].map((label) => label.textContent?.trim() ?? '');
}

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

/** The values a filter posts under its name. */
function posted(root: ParentNode, name: string): Array<string> {
  return [...root.querySelectorAll<HTMLInputElement>(`input[type="hidden"][name="${name}"]`)].map(({ value }) => value);
}

/** The labels of the options a filter's open list offers. */
function offered(root: ParentNode, group: string): Array<string | undefined> {
  const combobox = root.querySelector<HTMLInputElement>(`#s-${group}-first`)!;
  combobox.focus();
  combobox.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  flushSync();
  return [...byTestId(root, `p-${group}`)!.querySelectorAll('[role="option"]')].map((option) =>
    option.textContent?.trim()
  );
}

/** Choose the option with the label in a filter's open list. */
async function pick(root: ParentNode, group: string, label: string): Promise<void> {
  offered(root, group);
  const option = [...byTestId(root, `p-${group}`)!.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (candidate) => candidate.textContent?.trim() === label
  )!;
  option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  option.click();
  flushSync();
  await tick();
  flushSync();
}

describe('ScopeFields', () => {
  it('shows the elections, the constituencies and who answers as lists, and posts what is chosen', async () => {
    const target = render({ selectedElections: [EL_2], selectedEntityTypes: ['organization'] });
    expect(labels(target)).toEqual([`${Q}.fields.elections`, `${Q}.fields.constituencies`, `${Q}.fields.entityTypes`]);
    expect(posted(target, 'election_ids')).toEqual([EL_2]);
    expect(posted(target, 'entity_type')).toEqual(['organization']);
    expect(posted(target, 'constituency_ids')).toEqual([]);
    expect(byTestId(target, 'p-entity-types')?.textContent).toContain('label-organization');
    expect(byTestId(target, 'p-elections')?.textContent).toContain('Nothing checked means all');
    await expectNoAxeViolations(target);
  });

  it('says No filter while nothing is chosen, and offers it first once something is', () => {
    const target = render({ selectedEntityTypes: ['organization'] });
    expect(target.querySelector<HTMLInputElement>('#s-elections-first')?.placeholder).toBe(`${Q}.fields.noFilter`);
    expect(offered(target, 'elections')).toEqual(['Election one', 'Election two']);
    expect(offered(target, 'entity-types')).toEqual([`${Q}.fields.noFilter`, 'label-candidate']);
  });

  it('stores a choice, tells the form of it, and clears the filter with No filter', async () => {
    const target = render({ selectedElections: [EL_2] });
    const changes = vi.fn();
    target.addEventListener('change', changes);
    await pick(target, 'elections', 'Election one');
    expect(posted(target, 'election_ids').sort()).toEqual([EL_1, EL_2]);
    expect(changes).toHaveBeenCalled();
    await pick(target, 'entity-types', 'label-candidate');
    await pick(target, 'entity-types', `${Q}.fields.noFilter`);
    expect(posted(target, 'entity_type')).toEqual([]);
  });

  it('closes a filter with one option, which it shows and does not post', () => {
    const target = render({ constituencies: CONSTITUENCIES });
    const filter = byTestId(target, 'p-constituencies')!;
    expect(filter.textContent).toContain('North');
    expect(filter.textContent).toContain(`${Q}.fields.onlyOption`);
    expect(filter.querySelector('input:not([type="hidden"]):not([disabled])')).toBeNull();
    expect(posted(target, 'constituency_ids')).toEqual([]);
  });

  it('offers only what the allowed lists name, besides what is chosen, and says why', () => {
    const target = render({
      selectedElections: [EL_1],
      allowed: { elections: [EL_2], entityTypes: ['organization'] },
      note: 'Only within the category'
    });
    // Election one is chosen although outside the list, so both stay: nothing is left out.
    expect(byTestId(target, 'p-elections')?.textContent).not.toContain('Only within the category');
    const answerers = byTestId(target, 'p-entity-types')!;
    expect(answerers.textContent).toContain('label-organization');
    expect(answerers.textContent).not.toContain('label-candidate');
    expect(answerers.textContent).toContain('Only within the category');
    expect(posted(target, 'entity_type')).toEqual([]);
  });

  it('hides the election filter with one election and the constituency filter with none, posting the stored election', () => {
    const target = render({ elections: [ELECTIONS[0]], constituencies: [], initialElections: [EL_1, EL_2] });
    expect(labels(target)).toEqual([`${Q}.fields.entityTypes`]);
    expect(posted(target, 'election_ids')).toEqual([EL_1]);
  });

  it('shows an `unknownScope` error on the first filter shown', () => {
    const error = `${Q}.category.errors.unknownScope`;
    let target = render({ scopeError: error });
    expect(byTestId(target, 'p-elections')?.textContent).toContain(error);
    expect(byTestId(target, 'p-constituencies')?.textContent).not.toContain(error);
    teardown.pop()?.();
    target = render({ elections: [ELECTIONS[0]], scopeError: error });
    expect(byTestId(target, 'p-constituencies')?.textContent).toContain(error);
    teardown.pop()?.();
    target = render({ elections: [ELECTIONS[0]], constituencies: [], scopeError: error });
    expect(byTestId(target, 'p-entity-types')?.textContent).toContain(error);
  });
});
