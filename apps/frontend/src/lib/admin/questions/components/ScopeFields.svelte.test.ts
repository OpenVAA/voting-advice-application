/**
 * `ScopeFields.svelte`, mounted for real against a fake context whose `t` returns its key: the groups shown by what the project holds, the stored elections posted while their group is hidden, the `unknownScope` error on the first group shown, the ids and test ids, the entity types offered, and no axe violation.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

function legends(root: ParentNode): Array<string> {
  return [...root.querySelectorAll('legend')].map((legend) => legend.textContent?.trim() ?? '');
}

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

describe('ScopeFields', () => {
  it('shows the elections, the constituencies and who answers, each first option with the group id and `-first`', async () => {
    const target = render({ selectedElections: [EL_2], selectedEntityTypes: ['organization'] });
    expect(legends(target)).toEqual([`${Q}.fields.elections`, `${Q}.fields.constituencies`, `${Q}.fields.entityTypes`]);
    expect(document.getElementById('s-elections-first')).toBe(target.querySelector(`input[value="${EL_1}"]`));
    expect(document.getElementById('s-constituencies-first')).toBe(target.querySelector(`input[value="${CO_1}"]`));
    expect(document.getElementById('s-entity-types-first')).toBe(target.querySelector('input[value="candidate"]'));
    const entityTypes = [...target.querySelectorAll<HTMLInputElement>('input[name="entity_type"]')];
    expect(entityTypes.map((box) => [box.value, box.checked])).toEqual([
      ['candidate', false],
      ['organization', true]
    ]);
    expect(byTestId(target, 'p-entity-types')?.textContent).toContain('label-organization');
    expect(target.querySelector<HTMLInputElement>(`input[value="${EL_2}"]`)?.checked).toBe(true);
    expect(target.querySelector('input[type="hidden"]')).toBeNull();
    for (const group of ['elections', 'constituencies', 'entity-types'])
      expect(byTestId(target, `p-${group}`)?.textContent).toContain('Nothing checked means all');
    await expectNoAxeViolations(target);
  });

  it('hides the election group with one election and the constituency group with none, posting the stored election', () => {
    const target = render({ elections: [ELECTIONS[0]], constituencies: [], initialElections: [EL_1, EL_2] });
    expect(legends(target)).toEqual([`${Q}.fields.entityTypes`]);
    const hidden = [...target.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="election_ids"]')];
    expect(hidden.map((element) => element.value)).toEqual([EL_1]);
  });

  it('shows an `unknownScope` error on the first group shown', () => {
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
