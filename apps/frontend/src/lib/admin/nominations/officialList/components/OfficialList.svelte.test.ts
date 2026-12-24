/**
 * The page of an official list: nothing is written before a confirmation, a refusal names its row, and nothing of a person is remembered.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { OfficialListData } from '@openvaa/app-shared';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const mocks = vi.hoisted(() => ({ postAction: vi.fn(), refreshAll: vi.fn(async () => undefined) }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: vi.fn() }) }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    t,
    locale: 'en',
    getRoute: { current: ({ entityId }: { entityId: string }) => `/contestants/${entityId}` }
  })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false, locale: 'en', locales: ['en'] })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));
vi.mock('#lib/admin/utils/postAction.ts', () => ({ postAction: mocks.postAction }));
vi.mock('$app/env', async (original) => ({ ...(await original<object>()), browser: true }));
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn(), refreshAll: mocks.refreshAll }));

const { OfficialList } = await import('./index');

const NORTH = { id: 'north', name: { en: 'North' }, short_name: null, external_id: null };
const RED = { id: 'red', name: { en: 'Red' }, short_name: null, external_id: null };

function nominated(id: string, first_name: string, confirmed: boolean) {
  return {
    candidate: { id, first_name, last_name: 'Oak', external_id: null },
    nomination: {
      id: `n-${id}`,
      candidate_id: id,
      constituency_id: 'north',
      organization_id: 'red',
      election_symbol: null,
      updated_at: 'v1',
      confirmed,
      public: confirmed,
      waiting: false
    }
  };
}
const STORED = [nominated('ann', 'Ann', false), nominated('bo', 'Bo', false), nominated('cy', 'Cy', true)];
const DATA: OfficialListData = {
  elections: [{ id: 'e', name: { en: 'Election' } }],
  election: { id: 'e', round: 1, parent_required: true },
  constituencies: [NORTH],
  organizations: [RED],
  candidates: STORED.map(({ candidate }) => candidate),
  nominations: STORED.map(({ nomination }) => nomination)
};
const CSV = 'Name;Personal ID;Party\r\nAnn Oak;010190-901A;Red\r\nBo Oak;020290-902B;Red\r\n';

let restoreDialogs: () => void;
let component: ReturnType<typeof mount> | undefined;
beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
beforeEach(() => {
  localStorage.clear();
  mocks.postAction.mockReset();
  mocks.postAction.mockResolvedValueOnce({
    type: 'success',
    data: {
      type: 'matched',
      matches: [
        { index: 0, ids: ['ann'] },
        { index: 1, ids: ['bo'] }
      ],
      unidentified: ['cy']
    }
  });
});
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
});

function byTestId(testId: string, within: ParentNode = document): HTMLElement {
  const element = within.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  if (!element) throw new Error(`No ${testId}`);
  return element;
}

/** Give the page a file and wait for its mapping. */
async function upload(content: string, name = 'list.csv'): Promise<void> {
  component = mount(OfficialList, { target: document.body, props: { data: DATA, storageKey: 'list' } });
  flushSync();
  const file = byTestId('admin-list-file');
  const input = file.matches('input') ? file : file.querySelector('input')!;
  Object.defineProperty(input, 'files', { value: [new File([content], name)], configurable: true });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 20));
  await tick();
  flushSync();
}

async function press(element: HTMLElement): Promise<void> {
  element.click();
  await settle();
}

describe('OfficialList', () => {
  it('compares once asked, and writes the rows only after the confirmation', async () => {
    await upload(CSV);
    expect(mocks.postAction).not.toHaveBeenCalled();
    await press(byTestId('admin-list-compare'));
    expect(mocks.postAction.mock.calls).toEqual([
      ['match', { kind: 'identity_code', values: '["010190-901A","020290-902B"]' }]
    ]);
    const section = byTestId('admin-list-section-confirmable');
    expect(section.querySelectorAll('[data-testid="admin-list-row"]')).toHaveLength(2);
    expect(byTestId('admin-list-absent-row').textContent).toContain('Cy Oak');
    await expectNoAxeViolations(document.body);

    await press(byTestId('admin-list-write', section));
    expect(mocks.postAction).toHaveBeenCalledTimes(1);

    mocks.postAction.mockResolvedValueOnce({ type: 'failure', data: { type: 'refused', index: 1, reason: 'changed' } });
    const dialog = document.querySelector<HTMLDialogElement>('dialog[open]')!;
    const confirm = [...dialog.querySelectorAll('button')].find(({ textContent }) =>
      textContent.includes('actions.confirm{')
    )!;
    await press(confirm);
    expect(mocks.postAction.mock.calls[1]).toEqual([
      'apply',
      {
        changes: JSON.stringify([
          { action: 'confirm', id: 'n-ann', version: 'v1' },
          { action: 'confirm', id: 'n-bo', version: 'v1' }
        ])
      }
    ]);
    expect(dialog.textContent).toContain('"name":"Bo Oak","reason":"adminApp.nominations.refusals.changed"');
  });

  it('remembers the headers and nothing of the people', async () => {
    await upload(CSV);
    await press(byTestId('admin-list-compare'));
    const kept = JSON.stringify({ ...localStorage });
    expect(kept).toContain('personal id');
    expect(kept).not.toMatch(/oak|901A/i);
  });

  it('cannot compare a list that does not say who its people are', async () => {
    await upload('Party\r\nRed\r\n');
    expect(byTestId('admin-list-problem').textContent).toBe('adminApp.officialList.mapping.problems.people');
    await press(byTestId('admin-list-compare'));
    expect(mocks.postAction).not.toHaveBeenCalled();
  });

  it('says why a file cannot be read', async () => {
    await upload('x', 'list.pdf');
    expect(document.body.textContent).toContain('adminApp.officialList.file.wrongType');
  });
});
