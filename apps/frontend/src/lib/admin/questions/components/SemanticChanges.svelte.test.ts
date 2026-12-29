/**
 * `SemanticChanges.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: one list item per reworded text and then per change in the given order, each worded by its catalogue key with type and category-type labels, choice labels in the UI locale with the default-locale fallback and a position or id when both are empty, value numbers, the added count, the limit and scope parts joined in the UI locale, the rest props on the list, the answer counts' paragraph and then the intro paragraph before the list only when each is given, and no axe violation.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type * as AppShared from '@openvaa/app-shared';
import type { SemanticChange } from '../semanticDiff';
import type { SemanticChangesProps } from './SemanticChanges.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'sv';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false })
}));

vi.mock('@openvaa/app-shared', async (importOriginal) => {
  const original = await importOriginal<typeof AppShared>();
  return {
    ...original,
    staticSettings: {
      ...original.staticSettings,
      supportedLocales: ['sv', 'en'].map((code) => ({ code, name: code, isDefault: code === 'en' }))
    }
  };
});

const { default: SemanticChanges } = await import('./SemanticChanges.svelte');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: SemanticChangesProps): HTMLElement {
  const target = document.createElement('div');
  document.body.append(target);
  const component = mount(SemanticChanges, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

const Q = 'adminApp.questions';
const C = `${Q}.editor.changes`;
const S = `${Q}.editor.settings`;

/** Items joined as the sv conjunction list joins them. */
function joined(items: Array<string>): string {
  return new Intl.ListFormat('sv', { type: 'conjunction' }).format(items);
}

const EVERY_CHANGE: Array<SemanticChange> = [
  { code: 'type', from: 'singleChoiceOrdinal', to: 'singleChoiceCategorical' },
  { code: 'categoryType', from: 'opinion', to: 'info' },
  { code: 'choiceLabel', position: 1, id: 1, label: { en: 'Agree', sv: 'Enig' } },
  { code: 'choiceLabel', position: 2, id: 'b', label: { en: 'Neutral', sv: '' } },
  { code: 'choiceLabel', position: 3, id: 'c', label: { en: '', sv: '' } },
  { code: 'choiceValue', position: 2, id: 'b', from: 2, to: 3 },
  { code: 'choiceRemoved', id: 'd', label: 'Disagree' },
  { code: 'choiceRemoved', id: 'e', label: {} },
  { code: 'choiceAdded', count: 2 },
  { code: 'bounds', type: 'number', keys: ['min', 'max'] },
  { code: 'bounds', type: 'preferenceOrder', keys: ['minSelections', 'maxSelections'] },
  { code: 'scope', parts: ['elections', 'constituencies', 'entityTypes'] }
];

describe('SemanticChanges', () => {
  it('words every change by its key, in the given order', async () => {
    const target = render({ changes: EVERY_CHANGE });
    const items = [...target.querySelectorAll('ul > li')].map((li) => li.textContent?.trim());
    expect(items).toEqual([
      `${C}.type${JSON.stringify({ from: `${Q}.types.singleChoiceOrdinal`, to: `${Q}.types.singleChoiceCategorical` })}`,
      `${C}.categoryType${JSON.stringify({ from: `${Q}.categoryTypes.opinion`, to: `${Q}.categoryTypes.info` })}`,
      `${C}.choiceLabel${JSON.stringify({ position: 1, label: 'Enig' })}`,
      `${C}.choiceLabel${JSON.stringify({ position: 2, label: 'Neutral' })}`,
      `${C}.choiceLabel${JSON.stringify({ position: 3, label: `${Q}.editor.choices.heading${JSON.stringify({ position: 3 })}` })}`,
      `${C}.choiceValue${JSON.stringify({ position: 2, from: 2, to: 3 })}`,
      `${C}.choiceRemoved${JSON.stringify({ label: 'Disagree' })}`,
      `${C}.choiceRemoved${JSON.stringify({ label: `${Q}.editor.choices.id${JSON.stringify({ id: 'e' })}` })}`,
      `${C}.choiceAdded${JSON.stringify({ count: 2 })}`,
      `${C}.bounds${JSON.stringify({ limits: joined([`${S}.min`, `${S}.max`]) })}`,
      `${C}.bounds${JSON.stringify({ limits: joined([`${S}.minRanked`, `${S}.maxRanked`]) })}`,
      `${C}.scope${JSON.stringify({ parts: joined([`${C}.scopeElections`, `${C}.scopeConstituencies`, `${C}.scopeEntityTypes`]) })}`
    ]);
    await expectNoAxeViolations(target);
  });

  it('lists the reworded texts before the changes', () => {
    const target = render({ wording: ['name', 'info'], changes: [{ code: 'choiceAdded', count: 1 }] });
    expect([...target.querySelectorAll('li')].map((li) => li.textContent?.trim())).toEqual([
      `${C}.questionText`,
      `${C}.infoText`,
      `${C}.choiceAdded${JSON.stringify({ count: 1 })}`
    ]);
  });

  it('names a multiple-choice limit by its selections label', () => {
    const target = render({
      changes: [{ code: 'bounds', type: 'multipleChoiceCategorical', keys: ['maxSelections'] }]
    });
    expect(target.querySelector('li')?.textContent?.trim()).toBe(
      `${C}.bounds${JSON.stringify({ limits: joined([`${S}.maxSelections`]) })}`
    );
  });

  it('puts the list classes and the rest props on the list', async () => {
    const target = render({ changes: [{ code: 'choiceAdded', count: 1 }], id: 'changes', 'aria-label': 'x' });
    const list = target.querySelector('ul');
    expect(list?.id).toBe('changes');
    expect(list?.getAttribute('aria-label')).toBe('x');
    for (const name of ['list-disc', 'ps-lg', 'gap-xs', 'flex', 'flex-col']) expect(list?.classList).toContain(name);
    await expectNoAxeViolations(target);
  });

  it('states the answer counts before the list only when they are given', () => {
    const changes: Array<SemanticChange> = [{ code: 'choiceAdded', count: 1 }];
    expect(render({ changes }).querySelector('p')).toBeNull();
    const counted = render({ changes, counts: { candidates: 4, organizations: 1 } });
    expect(counted.firstElementChild?.tagName).toBe('P');
    expect(counted.querySelector('p')?.textContent?.trim()).toBe(
      `${Q}.editor.confirm.counts${JSON.stringify({ candidates: 4, parties: 1 })}`
    );
    expect(render({ changes, counts: null }).querySelector('p')?.textContent?.trim()).toBe(
      `${Q}.editor.confirm.countsUnknown`
    );
  });

  it('puts the intro after the counts and before the list only when it is given', () => {
    const changes: Array<SemanticChange> = [{ code: 'choiceAdded', count: 1 }];
    const target = render({ changes, counts: null, intro: 'This save changes:' });
    expect([...target.children].map((element) => element.tagName)).toEqual(['P', 'P', 'UL']);
    expect(target.children[1].textContent?.trim()).toBe('This save changes:');
    expect(render({ changes, counts: null }).querySelectorAll('p')).toHaveLength(1);
  });
});
