import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { mockLayout } from '#lib/admin/components/popup/popup.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { ContestantHistoryProps } from './ContestantHistory.type';

function t(key: string, params?: object): string {
  return params ? key + JSON.stringify(params) : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en' }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));

const { ContestantHistory } = await import('./index');

const ENTRY: ContestantHistoryProps['history'][number] = {
  created_at: '2026-12-24T10:00:00Z',
  action: 'entity.update',
  actor_email: null,
  program_name: null,
  fields: [],
  details: {}
};

let component: ReturnType<typeof mount> | undefined;
beforeAll(mockLayout);
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
});
afterAll(() => vi.unstubAllGlobals());

/** Mount the history and read the cells of each of its rows: the action, the changed fields, the time and who acted. */
function render(history: ContestantHistoryProps['history']): Array<Array<string | undefined>> {
  component = mount(ContestantHistory, { target: document.body, props: { history } });
  flushSync();
  return [...document.querySelectorAll('[data-testid="admin-contestant-history-entry"]')].map((row) =>
    [...row.querySelectorAll('th, td')].map(({ textContent }) => textContent?.trim())
  );
}

it('names the changed fields and leaves out the id of a nomination', () => {
  const [nomination, details] = render([
    { ...ENTRY, action: 'nominations.write', fields: ['00000000-0000-4000-8000-00000000a001'] },
    { ...ENTRY, fields: ['subtype', 'unlabelled'] }
  ]);
  expect(nomination[1]).toBe('');
  expect(details[1]).toMatch(/^adminApp\..+, unlabelled$/);
});

it('names a link by its kind and not as a changed field', () => {
  const [reset, signIn] = render([
    { ...ENTRY, action: 'link.send', details: { link: 'recovery' } },
    { ...ENTRY, action: 'link.copy', details: { link: 'sign-in' } }
  ]);
  expect(reset.slice(0, 2)).toEqual(['adminApp.contestants.history.actions.resetSend', '']);
  expect(signIn.slice(0, 2)).toEqual(['adminApp.contestants.history.actions.linkCopy', '']);
});

it('names who acted and the program that acted for them', () => {
  const rows = render([
    { ...ENTRY, actor_email: 'admin@example.test' },
    { ...ENTRY, actor_email: 'admin@example.test', program_name: 'Helper' },
    { ...ENTRY, program_name: 'Helper' },
    ENTRY
  ]);
  const KEY = 'adminApp.contestants.history';
  expect(rows.map((cells) => cells[3])).toEqual([
    'admin@example.test',
    `${KEY}.actorThroughProgram{"actor":"admin@example.test","program":"Helper"}`,
    `${KEY}.actorThroughProgram{"actor":"${KEY}.unknownActor","program":"Helper"}`,
    `${KEY}.unknownActor`
  ]);
});

it('keeps the order of the entries and the exact text of the action in its cell', async () => {
  render([{ ...ENTRY, action: 'nominations.write' }, ENTRY]);
  const actions = [...document.querySelectorAll('[data-testid="admin-contestant-history-action"]')];
  expect(actions.map(({ textContent }) => textContent)).toEqual([
    'adminApp.contestants.history.actions.nominationsWrite',
    'adminApp.contestants.history.actions.entityUpdate'
  ]);
  await expectNoAxeViolations(document.body);
});

it('says that nothing has been recorded', () => {
  expect(render([])).toEqual([]);
  expect(document.querySelector('[data-testid="admin-contestant-no-history"]')?.textContent).toContain(
    'adminApp.contestants.summary.noHistory'
  );
});
