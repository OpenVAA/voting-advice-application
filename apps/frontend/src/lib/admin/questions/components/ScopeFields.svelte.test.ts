/**
 * `ScopeFields.svelte`, mounted for real, against a fake context whose `t` returns its key: the filters shown by what the project holds, what each posts, the stored elections posted while their filter is hidden, a filter closed with one option, the options a category's lists leave, "No filter" while nothing is chosen, the `change` told to the form, and the `unknownScope` error on the first filter shown.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  offeredOptions,
  pickerInput,
  pickOption,
  removeChosen
} from '#lib/admin/components/picker/picker.testUtils.ts';
import { mockLayout } from '#lib/admin/components/popup/popup.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { ScopeFieldsProps } from './ScopeFields.type';

function t(key: string): string {
  return key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));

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

beforeAll(mockLayout);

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

  it('says No filter in a text box that has the id of its group, and offers every option', async () => {
    const target = render();
    const elections = byTestId(target, 'p-elections')!;
    expect(pickerInput(elections).id).toBe('s-elections');
    expect(pickerInput(elections).placeholder).toBe(`${Q}.fields.noFilter`);
    expect(await offeredOptions(elections)).toEqual(['Election one', 'Election two']);
  });

  it('stores and posts a choice, tells the form of it once it is posted, and takes it back', async () => {
    const target = render({ selectedElections: [EL_2] });
    const heard: Array<Array<string>> = [];
    target.addEventListener('change', () => heard.push(posted(target, 'election_ids')));
    const elections = byTestId(target, 'p-elections')!;
    await pickOption(elections, 'Election one');
    expect(posted(target, 'election_ids').sort()).toEqual([EL_1, EL_2]);
    await removeChosen(elections, 'Election one');
    await removeChosen(elections, 'Election two');
    expect(posted(target, 'election_ids')).toEqual([]);
    expect(heard.map((ids) => ids.length)).toEqual([2, 1, 0]);
  });

  it('disables a filter with one option, which it shows, and posts only what is stored', () => {
    let target = render({ constituencies: CONSTITUENCIES });
    const filter = byTestId(target, 'p-constituencies')!;
    expect(filter.textContent).toContain('North');
    expect(filter.textContent).toContain(`${Q}.fields.onlyOption`);
    expect(pickerInput(filter).disabled).toBe(true);
    expect(posted(target, 'constituency_ids')).toEqual([]);
    teardown.pop()?.();
    target = render({ selectedConstituencies: [CO_1] });
    expect(posted(target, 'constituency_ids')).toEqual([CO_1]);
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
