/**
 * The page of the programs that may act for an administrator, mounted in each of its states: every one passes axe, a removal asks first and leaves the focus on the page's heading, an answer that is being sent, failed or was given is said beside the buttons, and one that was given is taken to the program.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { chooseAction, mockLayout } from '#lib/admin/components/popup/popup.testUtils.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { Component } from 'svelte';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const mocks = vi.hoisted(() => ({
  runCommand: vi.fn(),
  refreshAll: vi.fn(async (): Promise<void> => undefined),
  track: vi.fn()
}));

vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    t,
    locale: 'en',
    track: mocks.track,
    getRoute: { current: () => '/admin/programs' },
    commands: fakeAdminCommands(mocks.runCommand)
  })
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en' }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ video: { hasContent: false }, setRouteTitle: () => undefined })
}));
vi.mock('$app/navigation', () => ({ refreshAll: mocks.refreshAll }));

const Page = (await import('./+page.svelte')).default;

const REQUEST = {
  type: 'request',
  authorizationId: 'abc',
  program: { id: 'c-1', name: 'Helper' },
  returnsTo: 'program.example.com'
};
const FIRST = { id: 'p-1', name: 'First', programs_on: true, can_change: true, must_allow_again: false };
const SECOND = { id: 'p-2', name: 'Second', programs_on: true, can_change: true, must_allow_again: false };
const CLOSED = { id: 'p-3', name: 'Third', programs_on: false, can_change: true, must_allow_again: false };
const ASKED = { request: REQUEST, choice: { type: 'projects', projects: [FIRST, SECOND] } };
const PROGRAMS = [
  { id: 'c-1', name: 'Helper', access: { projects: [FIRST, SECOND], canChange: true, mustAllowAgain: false } },
  { id: 'c-2', name: 'Other', access: null }
];

/** An allowed program with some projects chosen for it. */
function allowed(projects: Array<typeof FIRST>, mustAllowAgain = false): object {
  return { id: 'c-1', name: 'Helper', access: { projects, canChange: true, mustAllowAgain } };
}

type Props = { data: Record<string, unknown> };

let component: ReturnType<typeof mount> | undefined;
let restoreDialogs: () => void;
beforeAll(() => {
  mockLayout();
  restoreDialogs = polyfillDialogs();
});
afterAll(() => {
  restoreDialogs();
  vi.unstubAllGlobals();
});
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  mocks.runCommand.mockReset();
  mocks.refreshAll.mockReset();
  mocks.track.mockClear();
});

/** Mount the page with one state's data and answer its reactive props. */
function render(data: Record<string, unknown>): Props {
  const props: Props = $state({ data: { request: null, choice: null, programs: null, ...data } });
  component = mount(Page as Component<never>, { target: document.body, props: props as never });
  flushSync();
  return props;
}

function byTestId(testId: string): HTMLElement | null {
  return document.querySelector(`[data-testid="${testId}"]`);
}

/** Press a button and wait until what follows is on the page. */
async function press(testId: string): Promise<void> {
  byTestId(testId)!.click();
  await settle();
}

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await tick();
  flushSync();
}

/** Tick a project or a mode of the form. */
function choose(value: string): void {
  document.querySelector<HTMLInputElement>(`input[value="${value}"]`)!.click();
  flushSync();
}

/** The menus of the programs in the list. */
function menus(): Array<HTMLElement> {
  return [...document.querySelectorAll<HTMLElement>('[data-testid="programs-row-actions"]')];
}

/** Remove the first program of the list. */
async function removeFirst(): Promise<void> {
  await chooseAction(menus()[0], 'programs-remove');
  await press('programs-remove-confirm');
}

function answeredWith(redirectUrl: string): object {
  return { type: 'success', status: 200, data: { redirectUrl } };
}

const REFUSED = { type: 'failure', status: 500, data: { type: 'error' } };
const REMOVED = { type: 'success', status: 200, data: { type: 'removed' } };

describe('accessibility', () => {
  it.each<[string, Record<string, unknown>]>([
    ['a request', ASKED],
    ['a request with a closed project', { ...ASKED, choice: { type: 'projects', projects: [FIRST, CLOSED] } }],
    ['a request the user cannot allow', { request: REQUEST, choice: { type: 'tooWide' } }],
    ['a request that is gone', { request: { type: 'gone' } }],
    ['a request that could not be read', { request: { type: 'failed' } }],
    ['a list', { programs: PROGRAMS }],
    ['a list with a closed project', { programs: [allowed([FIRST, CLOSED])] }],
    ['an empty list', { programs: [] }],
    ['a list that could not be read', {}]
  ])('%s has no axe violation', async (_state, data) => {
    render(data);
    await expectNoAxeViolations(document.body);
  });

  it.each([
    ['a request allowed with no project', ASKED, () => press('programs-allow')],
    ['a request whose answer failed', ASKED, () => press('programs-deny')],
    ['a removal that failed', { programs: PROGRAMS }, removeFirst]
  ])('%s has no axe violation', async (_state, data, act) => {
    mocks.runCommand.mockResolvedValue(REFUSED);
    render(data);
    await act();
    await expectNoAxeViolations(document.body);
  });

  it('a request that was answered has no axe violation', async () => {
    mocks.runCommand.mockResolvedValue(answeredWith('#answered'));
    render(ASKED);
    await press('programs-deny');
    await expectNoAxeViolations(document.body);
  });

  it('a removal has no axe violation', async () => {
    mocks.runCommand.mockResolvedValue(REMOVED);
    render({ programs: PROGRAMS });
    await removeFirst();
    await expectNoAxeViolations(document.body);
  });
});

describe('a program’s request', () => {
  it('is allowed with the projects and the mode chosen, and the answer is taken to the program', async () => {
    render(ASKED);
    choose('p-2');
    choose('change');
    mocks.runCommand.mockResolvedValueOnce(answeredWith('#allowed'));
    await press('programs-allow');
    expect(mocks.runCommand.mock.calls).toEqual([
      ['allowProgram', { authorizationId: 'abc', projectIds: ['p-2'], canChange: true }]
    ]);
    expect(window.location.hash).toBe('#allowed');
  });

  it('is denied, and the answer is taken to the program', async () => {
    render(ASKED);
    mocks.runCommand.mockResolvedValueOnce(answeredWith('#denied'));
    await press('programs-deny');
    expect(mocks.runCommand.mock.calls).toEqual([['denyProgram', { authorizationId: 'abc' }]]);
    expect(window.location.hash).toBe('#denied');
  });

  it('is still asked when the answer failed, which is said', async () => {
    render(ASKED);
    expect(byTestId('programs-answer-failed')).toBeNull();
    mocks.runCommand.mockResolvedValue(REFUSED);
    await press('programs-deny');
    expect(byTestId('programs-answer-failed')?.textContent).toContain('adminApp.programs.request.failed');
    expect(byTestId('programs-allow')).not.toBeNull();
    expect(byTestId('programs-answer-status')?.textContent?.trim()).toBe('');
    await press('programs-answer-failed-dismiss');
    expect(document.activeElement).toBe(byTestId('programs-deny'));
  });

  it('says that the answer is being sent, keeping the focus and taking no second one', async () => {
    render(ASKED);
    const status = byTestId('programs-answer-status')!;
    expect(status.textContent?.trim()).toBe('');
    mocks.runCommand.mockReturnValue(new Promise(() => undefined));
    byTestId('programs-deny')!.focus();
    await press('programs-deny');
    expect(status.textContent).toContain('common.loading');
    expect(document.activeElement).toBe(byTestId('programs-deny'));
    await press('programs-deny');
    expect(mocks.runCommand).toHaveBeenCalledTimes(1);
  });

  it('says that the answer was given in place of the buttons, with the focus on the heading', async () => {
    render(ASKED);
    const status = byTestId('programs-answer-status')!;
    mocks.runCommand.mockResolvedValueOnce(answeredWith('#given'));
    byTestId('programs-deny')!.focus();
    await press('programs-deny');
    expect(status.isConnected).toBe(true);
    expect(status.textContent).toContain('adminApp.programs.request.answered');
    expect(byTestId('programs-allow')).toBeNull();
    expect(byTestId('programs-deny')).toBeNull();
    expect(document.activeElement).toBe(document.querySelector('h1'));
  });

  it('is read again when it is gone by the time it is answered', async () => {
    const props = render(ASKED);
    mocks.runCommand.mockResolvedValue({ type: 'failure', status: 410, data: { type: 'gone' } });
    mocks.refreshAll.mockImplementationOnce(async () => {
      props.data = { ...props.data, request: { type: 'gone' } };
    });
    byTestId('programs-deny')!.focus();
    await press('programs-deny');
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
    expect(byTestId('programs-answer-failed')).toBeNull();
    expect(byTestId('programs-deny')).toBeNull();
    expect(document.activeElement).toBe(document.querySelector('h1'));
  });

  /** The values ticked in the form. */
  function choices(): Array<string> {
    return [...document.querySelectorAll<HTMLInputElement>('input:checked')].map(({ value }) => value);
  }

  it('starts from reading only and no project, or the only one there is', () => {
    const props = render(ASKED);
    expect(choices()).toEqual(['read']);
    props.data = { ...props.data, choice: { type: 'projects', projects: [FIRST] } };
    flushSync();
    expect(choices()).toEqual(['p-1', 'read']);
  });

  it('asks for a project, keeping the mode, until one is chosen', async () => {
    render(ASKED);
    choose('change');
    await press('programs-allow');
    expect(mocks.runCommand).not.toHaveBeenCalled();
    const group = byTestId('programs-projects')!;
    expect(group.textContent).toContain('adminApp.programs.request.projectsMissing');
    expect(document.activeElement).toBe(group.querySelector('input[value="p-1"]'));
    choose('p-2');
    expect(group.textContent).not.toContain('adminApp.programs.request.projectsMissing');
    expect(choices()).toEqual(['p-2', 'change']);
  });

  it.each([
    ['whose access is to the whole deployment', { type: 'tooWide' }, 'tooWide'],
    ['with no project', { type: 'projects', projects: [] }, 'noProjects']
  ])('can only be refused by a user %s, who is told why', (_who, choice, key) => {
    render({ request: REQUEST, choice });
    expect(byTestId('programs-not-allowed')?.textContent).toContain(`adminApp.programs.request.${key}`);
    expect(byTestId('programs-allow')).toBeNull();
    expect(byTestId('programs-deny')).not.toBeNull();
  });

  it('names the projects that are closed to programs, and offers the others', () => {
    render({ request: REQUEST, choice: { type: 'projects', projects: [FIRST, CLOSED] } });
    expect(byTestId('programs-closed')?.textContent).toContain('{"projects":"Third"}');
    expect(byTestId('programs-projects')?.textContent).toContain('First');
    expect(byTestId('programs-projects')?.textContent).not.toContain('Third');
    expect(choices()).toEqual(['p-1', 'read']);
  });

  it('can only be refused when every project is closed to programs', () => {
    render({ request: REQUEST, choice: { type: 'projects', projects: [CLOSED] } });
    expect(byTestId('programs-closed')).not.toBeNull();
    expect(byTestId('programs-not-allowed')).toBeNull();
    expect(byTestId('programs-allow')).toBeNull();
  });

  it('tells a request that could not be read from one that is gone', () => {
    const props = render({ request: { type: 'failed' } });
    expect(byTestId('programs-unreadable')).not.toBeNull();
    expect(byTestId('programs-gone')).toBeNull();
    props.data = { request: { type: 'gone' }, programs: null };
    flushSync();
    expect(byTestId('programs-unreadable')).toBeNull();
    expect(byTestId('programs-gone')).not.toBeNull();
  });
});

describe('the analytics event', () => {
  it.each([
    ['allow', 'read', { action: 'allow', access: 'read' }],
    ['allow', 'change', { action: 'allow', access: 'change' }],
    ['deny', 'change', { action: 'deny' }]
  ])('names the answer %s as it is sent, with the mode %s only when allowed', async (action, mode, attributes) => {
    render({ ...ASKED, choice: { type: 'projects', projects: [FIRST] } });
    choose(mode);
    await press(`programs-${action}`);
    expect(mocks.track.mock.calls).toEqual([['adminProgram_answered', attributes]]);
  });

  it('counts every removal that landed, and none that failed', async () => {
    render({ programs: PROGRAMS });
    for (const answer of [REMOVED, REFUSED, REMOVED]) {
      mocks.runCommand.mockResolvedValueOnce(answer);
      await removeFirst();
    }
    expect(mocks.track.mock.calls).toEqual(Array(2).fill(['adminProgram_answered', { action: 'remove' }]));
  });
});

describe('the list', () => {
  it('says what each program may do, and that one without a choice reaches nothing', () => {
    render({ programs: PROGRAMS });
    const [first, second] = byTestId('programs-list')!.querySelectorAll('[data-testid="programs-row"]');
    expect(first.textContent).toContain('adminApp.programs.list.canChange{"projects":"First and Second"}');
    expect(second.textContent).toContain('adminApp.programs.list.noAccess');
  });

  it('claims no access in a project that has connected programs switched off', () => {
    const props = render({ programs: [allowed([FIRST, CLOSED])] });
    function text(): string {
      return byTestId('programs-list')!.textContent;
    }
    expect(text()).toContain('adminApp.programs.list.canChange{"projects":"First"}');
    expect(text()).toContain('adminApp.programs.request.closed{"projects":"Third"}');
    props.data = { ...props.data, programs: [allowed([CLOSED])] };
    flushSync();
    expect(text()).not.toContain('adminApp.programs.list.canChange');
    expect(text()).toContain('adminApp.programs.request.closed{"projects":"Third"}');
    expect(text()).not.toContain('adminApp.programs.list.noAccess');
  });

  it('says that it is empty', () => {
    render({ programs: [] });
    expect(byTestId('programs-empty')?.textContent).toContain('adminApp.programs.list.empty');
    expect(menus()).toHaveLength(0);
  });

  it('says that a program must be allowed again in place of what it may do', async () => {
    render({ programs: [allowed([FIRST, CLOSED], true)] });
    const { textContent } = byTestId('programs-list')!;
    expect(textContent).toContain('adminApp.programs.list.mustAllowAgain');
    expect(textContent).not.toContain('adminApp.programs.list.canChange');
    expect(textContent).toContain('adminApp.programs.request.closed{"projects":"Third"}');
    await expectNoAxeViolations(document.body);
  });
});

describe('a removal', () => {
  it('asks first, removes the program and leaves the focus on the heading', async () => {
    const props = render({ programs: PROGRAMS });
    await chooseAction(menus()[0], 'programs-remove');
    expect(mocks.runCommand).not.toHaveBeenCalled();
    expect(byTestId('programs-remove-prompt')?.textContent).toContain(
      'adminApp.programs.list.removeConfirm{"name":"Helper"}'
    );
    mocks.runCommand.mockResolvedValueOnce(REMOVED);
    mocks.refreshAll.mockImplementationOnce(async () => {
      props.data = { request: null, programs: PROGRAMS.slice(1) };
    });
    await press('programs-remove-confirm');
    expect(mocks.runCommand.mock.calls).toEqual([['removeProgram', { id: 'c-1' }]]);
    expect(document.activeElement).toBe(document.querySelector('h1'));
    expect(byTestId('programs-status')?.textContent).toContain('adminApp.programs.list.removed');
    expect(menus()).toHaveLength(1);
  });

  it('leaves the focus where the user has moved it', async () => {
    render({ programs: PROGRAMS });
    const other = menus()[1];
    mocks.runCommand.mockResolvedValueOnce(REMOVED);
    mocks.refreshAll.mockImplementationOnce(async () => other.focus());
    await removeFirst();
    expect(document.activeElement).toBe(other);
  });
});
