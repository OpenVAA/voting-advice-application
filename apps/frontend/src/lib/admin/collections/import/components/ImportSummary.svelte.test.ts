/**
 * `ImportSummary.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the seven counts in their fixed order with zeros shown, the absent-rows sentence, the no-changes sentence only when nothing would be created, updated or refused, the error count marked by colour and a warning icon, the pending server check sentence, the rest props on the wrapper, and no axe violation in any state.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QUESTION_TRANSFER_TEXTS } from '#lib/admin/questions/import/questionTransfer.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { ImportSummaryProps } from './ImportSummary.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false })
}));

const { default: ImportSummary } = await import('./ImportSummary.svelte');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: Omit<ImportSummaryProps, 'texts'>): HTMLElement {
  const target = document.createElement('div');
  document.body.append(target);
  const component = mount(ImportSummary, { target, props: { ...props, texts: QUESTION_TRANSFER_TEXTS } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

const S = 'adminApp.import.summary';

const KEYS = ['create', 'update', 'confirm', 'unchanged', 'errors', 'autoCategories', 'notices'] as const;

const ZEROS: ImportSummaryProps['summary'] = {
  create: 0,
  update: 0,
  confirm: 0,
  unchanged: 0,
  errors: 0,
  autoCategories: 0,
  notices: 0
};

describe('ImportSummary', () => {
  it('shows every count in order, zeros included, with the absent and no-changes sentences', async () => {
    const target = render({ summary: ZEROS, absentCount: 0 });
    const list = target.querySelector('dl[data-testid="admin-import-summary"]');
    expect(list).not.toBeNull();
    const pairs = [...(list?.querySelectorAll(':scope > div') ?? [])];
    expect(pairs.map((pair) => pair.getAttribute('data-testid'))).toEqual(
      KEYS.map((key) => `admin-import-summary-${key}`)
    );
    expect(pairs.map((pair) => pair.querySelector('dt')?.textContent?.trim())).toEqual(
      KEYS.map((key) => `${S}.${key}`)
    );
    expect(pairs.map((pair) => pair.querySelector('dd')?.textContent?.trim())).toEqual(KEYS.map(() => '0'));
    expect(target.querySelector('[data-testid="admin-import-absent"]')?.textContent?.trim()).toBe(
      `${S}.absent${JSON.stringify({ count: 0, total: '0' })}`
    );
    expect(target.querySelector('[data-testid="admin-import-no-changes"]')?.textContent?.trim()).toBe(
      'adminApp.collections.transfer.noChanges'
    );
    expect(target.querySelector('[data-testid="admin-import-summary-errors"] dd')?.classList).not.toContain(
      'text-error'
    );
    expect(target.textContent).not.toContain('adminApp.collections.transfer.serverCheckPending');
    await expectNoAxeViolations(target);
  });

  it('marks errors by colour and icon and drops the no-changes sentence', async () => {
    const target = render({ summary: { ...ZEROS, errors: 2, unchanged: 3 }, absentCount: 4 });
    const errors = target.querySelector('[data-testid="admin-import-summary-errors"] dd');
    expect(errors?.textContent?.trim()).toBe('2');
    expect(errors?.classList).toContain('text-error');
    expect(errors?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(target.querySelector('[data-testid="admin-import-summary-unchanged"] dd')?.textContent?.trim()).toBe('3');
    expect(target.querySelector('[data-testid="admin-import-absent"]')?.textContent?.trim()).toBe(
      `${S}.absent${JSON.stringify({ count: 4, total: '4' })}`
    );
    expect(target.querySelector('[data-testid="admin-import-no-changes"]')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('drops the no-changes sentence when anything would be created or updated', () => {
    for (const summary of [
      { ...ZEROS, create: 1 },
      { ...ZEROS, update: 1 }
    ]) {
      const target = render({ summary, absentCount: 0 });
      expect(target.querySelector('[data-testid="admin-import-no-changes"]')).toBeNull();
    }
  });

  it('says the server check is pending when told so', async () => {
    const target = render({
      summary: { ...ZEROS, errors: 1 },
      absentCount: 0,
      serverCheckPending: true,
      id: 'summary'
    });
    expect(target.textContent).toContain('adminApp.collections.transfer.serverCheckPending');
    expect(target.querySelector('[data-testid="admin-import-absent"]')).toBeNull();
    expect(target.firstElementChild?.id).toBe('summary');
    await expectNoAxeViolations(target);
  });

  it('writes counts as numbers of the UI locale', () => {
    const target = render({ summary: { ...ZEROS, unchanged: 1234 }, absentCount: 0 });
    expect(target.querySelector('[data-testid="admin-import-summary-unchanged"] dd')?.textContent?.trim()).toBe(
      new Intl.NumberFormat('en').format(1234)
    );
  });
});
