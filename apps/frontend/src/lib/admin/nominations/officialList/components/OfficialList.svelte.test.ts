/**
 * The page of an official list: nothing is written before a confirmation, a refusal names its row, nothing of a person is remembered, a choice is announced and leaves focus in place, and choices that are not written hold a navigation.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import type { OfficialListData } from '@openvaa/app-shared';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const mocks = vi.hoisted(() => ({
  track: vi.fn(),
  runCommand: vi.fn(),
  refreshAll: vi.fn(async () => undefined),
  navigationGuards: [] as Array<(navigation: unknown) => void>
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: vi.fn() }) }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    commands: fakeAdminCommands(mocks.runCommand),
    t,
    locale: 'en',
    track: mocks.track,
    getRoute: { current: ({ entityId }: { entityId: string }) => `/contestants/${entityId}` }
  })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false, locale: 'en', locales: ['en'] })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));
vi.mock('$app/env', async (original) => ({ ...(await original<object>()), browser: true }));
vi.mock('$app/navigation', () => ({
  beforeNavigate: (guard: (navigation: unknown) => void) => mocks.navigationGuards.push(guard),
  goto: vi.fn(),
  refreshAll: mocks.refreshAll
}));

installResizeObserver();

const { OfficialList } = await import('./index');

const NORTH = { id: 'north', name: { en: 'North' }, short_name: null, external_id: null };
const RED = { id: 'red', name: { en: 'Red' }, short_name: null, external_id: null };

function nominated(id: string, first_name: string, confirmed: boolean) {
  return {
    candidate: { id, first_name, last_name: 'Oak', external_id: `candidate-${id}` },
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
const CSV = 'Name;Identifier;Party\r\nAnn Oak;010190-901A;Red\r\nBo Oak;020290-902B;Red\r\n';

let restoreDialogs: () => void;
let component: ReturnType<typeof mount> | undefined;
const props = $state({ data: DATA, storageKey: 'list' });
beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
beforeEach(() => {
  localStorage.clear();
  props.data = DATA;
  mocks.navigationGuards.length = 0;
  mocks.refreshAll.mockReset();
  mocks.runCommand.mockReset();
  mocks.runCommand.mockResolvedValueOnce({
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
  component = mount(OfficialList, { target: document.body, props });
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

/** What the project holds: the stored nominations, with some of its fields replaced. */
function dataOf(stored: Array<ReturnType<typeof nominated>>, rest: Partial<OfficialListData> = {}): OfficialListData {
  return {
    ...DATA,
    candidates: stored.map(({ candidate }) => candidate),
    nominations: stored.map(({ nomination }) => nomination),
    ...rest
  };
}

/** Navigate away, and say whether the navigation was held. */
function leave(): boolean {
  const cancel = vi.fn();
  mocks.navigationGuards.at(-1)!({ type: 'link', to: { url: new URL('/away', window.location.href) }, cancel });
  return cancel.mock.calls.length > 0;
}

function openDialog(): HTMLDialogElement {
  return document.querySelector<HTMLDialogElement>('dialog[open]')!;
}

function choose(select: HTMLElement, value: string): Promise<void> {
  (select as HTMLSelectElement).value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return settle();
}

describe('OfficialList', () => {
  it('compares once asked, and writes the rows only after the confirmation', async () => {
    await upload(CSV);
    expect(mocks.runCommand).not.toHaveBeenCalled();
    await press(byTestId('admin-list-compare'));
    expect(mocks.runCommand.mock.calls).toEqual([
      ['matchIdentifiers', { kind: 'other', values: ['010190-901A', '020290-902B'] }]
    ]);
    const section = byTestId('admin-list-section-confirmable');
    expect(section.querySelectorAll('[data-testid="admin-list-row"]')).toHaveLength(2);
    expect(byTestId('admin-list-absent-row').textContent).toContain('Cy Oak');
    await expectNoAxeViolations(document.body);

    await press(byTestId('admin-list-write', section));
    expect(mocks.runCommand).toHaveBeenCalledTimes(1);

    mocks.runCommand.mockResolvedValueOnce({ type: 'failure', data: { type: 'refused', index: 1, reason: 'changed' } });
    const dialog = openDialog();
    const confirm = [...dialog.querySelectorAll('button')].find(({ textContent }) =>
      textContent.includes('actions.confirm{')
    )!;
    await press(confirm);
    expect(mocks.runCommand.mock.calls[1]).toEqual([
      'applyOfficialList',
      {
        changes: [
          { action: 'confirm', id: 'n-ann', version: 'v1' },
          { action: 'confirm', id: 'n-bo', version: 'v1' }
        ]
      }
    ]);
    expect(dialog.textContent).toContain('"name":"Bo Oak","reason":"adminApp.nominations.refusals.changed"');
    expect(mocks.track).not.toHaveBeenCalled();
  });

  it('remembers the headers and nothing of the people', async () => {
    await upload(CSV);
    await press(byTestId('admin-list-compare'));
    const kept = JSON.stringify({ ...localStorage });
    expect(kept).toContain('identifier');
    expect(kept).not.toMatch(/oak|901A/i);
  });

  it('remembers nothing of a file without a header, whose first row is a person', async () => {
    await upload('Di Oak;040490-904D;Red Party\r\nAnn Oak;010190-901A;Red\r\nBo Oak;020290-902B;Red\r\n');
    await choose(byTestId('admin-list-field-other'), '1');
    await choose(byTestId('admin-list-field-name'), '0');
    await press(byTestId('admin-list-compare'));
    expect(byTestId('admin-list-summary').textContent).toContain('"rows":"2"');
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/oak|904D|red party/i);
  });

  it('announces where a choice took its row, and moves focus to the row now at its place', async () => {
    await upload('Name;Party\r\nAnn Oak;Red\r\nBo Oak;Red\r\n');
    await press(byTestId('admin-list-compare'));
    const first = byTestId('admin-list-choose');
    first.focus();
    await press(first);
    expect(byTestId('admin-list-moved').textContent).toBe(
      'adminApp.officialList.choose.moved{"name":"Ann Oak","section":"adminApp.officialList.statuses.confirmable"}'
    );
    const next = byTestId('admin-list-section-choose').querySelector('tbody tr')!;
    expect(next.textContent).toContain('Bo Oak');
    expect(document.activeElement).toBe(next.querySelector('button'));

    // The last row takes its section with it.
    await press(document.activeElement as HTMLElement);
    expect(document.querySelector('[data-testid="admin-list-section-choose"]')).toBeNull();
    expect(document.activeElement).toBe(byTestId('admin-list-summary').parentElement);
  });

  it('announces how many likely candidates were accepted at once', async () => {
    await upload('Name;Party\r\nAnn Oak;Red\r\nBo Oak;Red\r\n');
    await press(byTestId('admin-list-compare'));
    await press(byTestId('admin-list-accept-all'));
    expect(byTestId('admin-list-moved').textContent).toBe('adminApp.officialList.choose.movedMany{"count":"2"}');
    expect(document.activeElement).not.toBe(document.body);
  });

  it('gives focus a place after a candidate is created in the picker, which names a row by its person', async () => {
    await upload('Name;Party\r\nNew Elm;Red\r\nNew Ash;Red\r\n');
    await press(byTestId('admin-list-compare'));
    const opener = byTestId('admin-list-pick');
    opener.focus();
    await press(opener);
    expect(openDialog().getAttribute('aria-label')).toContain('"name":"New Elm"');
    await press(byTestId('admin-list-create'));
    expect(byTestId('admin-list-section-not_nominated').textContent).toContain('New Elm');
    expect(document.activeElement).toBe(byTestId('admin-list-pick'));
  });

  it('holds a navigation from the first choice until its row is published', async () => {
    await upload('Name;Party\r\nAnn Oak;Red\r\n');
    await press(byTestId('admin-list-compare'));
    expect(leave()).toBe(false);
    await press(byTestId('admin-list-choose'));
    expect(leave()).toBe(true);
    await settle();
    await press(
      [...openDialog().querySelectorAll('button')].find(({ textContent }) => textContent.includes('cancel'))!
    );
    expect(document.activeElement).toBe(byTestId('admin-list-summary').parentElement);

    mocks.runCommand.mockReset();
    mocks.runCommand.mockResolvedValueOnce({ type: 'success', data: { type: 'applied', written: 1, created: [] } });
    mocks.refreshAll.mockImplementationOnce(async () => {
      props.data = dataOf([nominated('ann', 'Ann', true)]);
    });
    await press(byTestId('admin-list-write'));
    await press(byTestId('admin-list-write-confirm'));
    expect(byTestId('admin-list-section-published').textContent).toContain('Ann Oak');
    expect(document.activeElement).not.toBe(document.body);
    expect(leave()).toBe(false);
  });

  it('keeps a decided text listed, and asks about its rows again once the choice is dropped', async () => {
    await upload('Name;Identifier;Party\r\nAnn Oak;010190-901A;Crimson\r\nBo Oak;020290-902B;Red\r\n');
    await press(byTestId('admin-list-compare'));
    byTestId('admin-list-section-unknown_value');
    await choose(byTestId('admin-list-value-party'), 'red');
    expect(byTestId('admin-list-section-confirmable').textContent).toContain('Ann Oak');
    expect((byTestId('admin-list-value-party') as HTMLSelectElement).value).toBe('red');
    await choose(byTestId('admin-list-value-party'), 'unset');
    byTestId('admin-list-section-unknown_value');
  });

  it('leaves a candidate who waits for a party out of the rows to confirm, and says so', async () => {
    const waiting = nominated('bo', 'Bo', false);
    Object.assign(waiting.nomination, { organization_id: null, waiting: true });
    props.data = dataOf([nominated('ann', 'Ann', false), waiting], {
      election: { ...DATA.election, parent_required: false }
    });
    await upload('Name;Identifier\r\nAnn Oak;010190-901A\r\nBo Oak;020290-902B\r\n');
    await press(byTestId('admin-list-compare'));
    expect(byTestId('admin-list-write').textContent).toContain('{"count":1}');
    expect(byTestId('admin-list-waiting').closest('tr')!.textContent).toContain('Bo Oak');
  });

  it('offers nothing to confirm for a candidate whose party waits for an alliance, and says so', async () => {
    const waiting = nominated('ann', 'Ann', true);
    Object.assign(waiting.nomination, { public: false, waiting: true });
    props.data = dataOf([waiting, nominated('bo', 'Bo', true)]);
    await upload(CSV);
    await press(byTestId('admin-list-compare'));
    const section = byTestId('admin-list-section-confirmable');
    expect(byTestId('admin-list-waiting', section).textContent).toContain('adminApp.officialList.partyWaiting');
    expect(section.querySelector('[data-testid="admin-list-write"]')).toBeNull();
  });

  it('lets the list of candidates without an identifier be scrolled by keyboard', async () => {
    await upload(CSV);
    await press(byTestId('admin-list-compare'));
    await press(byTestId('admin-list-unidentified-other').querySelector('button')!);
    const region = byTestId('admin-list-unidentified-other').querySelector<HTMLElement>('[role="region"]')!;
    expect(region.tabIndex).toBe(0);
    await expectNoAxeViolations(document.body);
  });

  it('ties the candidates it created to their rows', async () => {
    await upload('Name;Party\r\nNew Elm;Red\r\nNew Ash;Red\r\n');
    await press(byTestId('admin-list-compare'));
    for (let count = 0; count < 2; count++) {
      await press(byTestId('admin-list-pick'));
      await press(byTestId('admin-list-create'));
    }
    mocks.runCommand.mockReset();
    mocks.runCommand.mockResolvedValueOnce({
      type: 'success',
      data: { type: 'applied', written: 2, created: ['x', 'y'] }
    });
    const [x, y] = [nominated('x', 'New', false), nominated('y', 'New', false)];
    x.candidate.last_name = 'Elm';
    y.candidate.last_name = 'Ash';
    mocks.refreshAll.mockImplementationOnce(async () => {
      props.data = dataOf([...STORED, x, y]);
    });
    await press(byTestId('admin-list-write', byTestId('admin-list-section-not_nominated')));
    await press(byTestId('admin-list-write-confirm'));
    const rows = byTestId('admin-list-section-confirmable').querySelectorAll('[data-testid="admin-list-row"]');
    expect([...rows].map((row) => row.querySelector('a')!.getAttribute('href'))).toEqual([
      '/contestants/x',
      '/contestants/y'
    ]);
    expect(document.querySelector('[data-testid="admin-list-section-not_nominated"]')).toBeNull();
  });

  it('stops at the first refused batch, and says how many rows were saved before it', async () => {
    const people = Array.from({ length: 501 }, (_, index) => `p${index}`);
    props.data = dataOf(people.map((id) => nominated(id, id, false)));
    mocks.runCommand.mockReset();
    mocks.runCommand
      .mockResolvedValueOnce({
        type: 'success',
        data: { type: 'matched', matches: people.map((id, index) => ({ index, ids: [id] })), unidentified: [] }
      })
      .mockResolvedValueOnce({ type: 'success', data: { type: 'applied', written: 500, created: [] } })
      .mockResolvedValueOnce({ type: 'failure', data: { type: 'refused', index: 0, reason: 'changed' } });
    await upload(`Name;Identifier;Party\r\n${people.map((id) => `${id} Oak;${id};Red`).join('\r\n')}`);
    await press(byTestId('admin-list-compare'));
    await press(byTestId('admin-list-write'));
    await press(byTestId('admin-list-write-confirm'));
    const sent = mocks.runCommand.mock.calls.filter(([name]) => name === 'applyOfficialList');
    expect(sent.map(([, { changes }]) => changes.length)).toEqual([500, 1]);
    const notice = byTestId('admin-list-notice').textContent;
    expect(notice).toContain('adminApp.officialList.partlyWritten{"count":500');
    expect(notice).toContain('p500 Oak');
    expect(mocks.track.mock.calls).toEqual([['adminOfficialList_saved', { written: 500 }]]);
  });

  it('cannot compare a list that does not say who its people are', async () => {
    await upload('Party\r\nRed\r\n');
    expect(byTestId('admin-list-problem').textContent).toBe('adminApp.officialList.mapping.problems.people');
    await press(byTestId('admin-list-compare'));
    expect(mocks.runCommand).not.toHaveBeenCalled();
  });

  it('says why a file cannot be read', async () => {
    await upload('x', 'list.pdf');
    expect(document.body.textContent).toContain('adminApp.officialList.file.wrongType');
  });
});
