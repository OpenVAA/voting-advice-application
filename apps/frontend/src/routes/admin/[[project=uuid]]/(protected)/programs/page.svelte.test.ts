/**
 * The page of the programs that may act for an administrator, mounted in each of its states: every one passes axe, a removal asks first and leaves the focus on the page's heading, and an answer that failed is said above the question.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { Component } from 'svelte';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

type Submit = () => (options: { update: () => Promise<void> }) => Promise<void>;

const mocks = vi.hoisted(() => ({ submits: new Map<HTMLFormElement, unknown>(), track: vi.fn() }));

vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ t, track: mocks.track, getRoute: { current: () => '/admin/programs' } })
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ video: { hasContent: false }, setRouteTitle: () => undefined })
}));
vi.mock('$app/forms', () => ({
  enhance: (form: HTMLFormElement, submit: unknown) => {
    mocks.submits.set(form, submit);
  }
}));

const Page = (await import('./+page.svelte')).default;

const REQUEST = {
  type: 'request',
  authorizationId: 'abc',
  program: { id: 'c-1', name: 'Helper' },
  returnsTo: 'program.example.com'
};
const FIRST = { id: 'p-1', name: 'First' };
const SECOND = { id: 'p-2', name: 'Second' };
const ASKED = { request: REQUEST, choice: { type: 'projects', projects: [FIRST, SECOND] } };
const PROGRAMS = [
  { id: 'c-1', name: 'Helper', access: { projects: [FIRST, SECOND], canChange: true } },
  { id: 'c-2', name: 'Other', access: null }
];

type Props = { data: Record<string, unknown>; form: Record<string, unknown> | null };

let component: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  mocks.submits.clear();
  mocks.track.mockClear();
});

/** Mount the page with one state's data and answer its reactive props. */
function render(data: Record<string, unknown>, form: Props['form'] = null): Props {
  const props: Props = $state({ data: { request: null, choice: null, programs: null, ...data }, form });
  component = mount(Page as Component<never>, { target: document.body, props: props as never });
  flushSync();
  return props;
}

function byTestId(testId: string): HTMLElement | null {
  return document.querySelector(`[data-testid="${testId}"]`);
}

describe('accessibility', () => {
  it.each<[string, Record<string, unknown>, Props['form']]>([
    ['a request', ASKED, null],
    ['a request whose answer failed', ASKED, { answered: false }],
    ['a request allowed with no project', ASKED, { noProjects: true, canChange: true }],
    ['a request the user cannot allow', { request: REQUEST, choice: { type: 'tooWide' } }, null],
    ['a request that is gone', { request: { type: 'gone' } }, null],
    ['a request that could not be read', { request: { type: 'failed' } }, null],
    ['a list', { programs: PROGRAMS }, null],
    ['an empty list', { programs: [] }, null],
    ['a list that could not be read', {}, null],
    ['a removal', { programs: PROGRAMS }, { removed: true }],
    ['a removal that failed', { programs: PROGRAMS }, { removed: false }]
  ])('%s has no axe violation', async (_state, data, form) => {
    render(data, form);
    await expectNoAxeViolations(document.body);
  });
});

describe('a program’s request', () => {
  it('posts each answer with the id of the request', () => {
    render(ASKED);
    expect(byTestId('programs-allow')?.getAttribute('formaction')).toBe('/admin/programs?/allow&authorization_id=abc');
    expect(byTestId('programs-deny')?.getAttribute('formaction')).toBe('/admin/programs?/deny&authorization_id=abc');
    expect(byTestId('programs-answer-failed')).toBeNull();
  });

  it('says that the answer failed, and still asks', () => {
    render(ASKED, { answered: false });
    expect(byTestId('programs-answer-failed')?.textContent).toContain('adminApp.programs.request.failed');
    expect(byTestId('programs-allow')).not.toBeNull();
  });

  /** What the form would post for an answer. */
  function choices() {
    const posted = new FormData((byTestId('programs-allow') as HTMLButtonElement).form!);
    return { projects: posted.getAll('projectId'), mode: posted.get('mode') };
  }

  it('starts from reading only and no project, or the only one there is', () => {
    const props = render(ASKED);
    expect(choices()).toEqual({ projects: [], mode: 'read' });
    props.data = { ...props.data, choice: { type: 'projects', projects: [FIRST] } };
    flushSync();
    expect(choices()).toEqual({ projects: ['p-1'], mode: 'read' });
  });

  it('asks for a project, keeping the mode, until one is chosen', () => {
    render(ASKED, { noProjects: true, canChange: true });
    expect(choices()).toEqual({ projects: [], mode: 'change' });
    const group = byTestId('programs-projects')!;
    expect(group.textContent).toContain('adminApp.programs.request.projectsMissing');
    group.querySelector<HTMLInputElement>('input[value="p-2"]')!.click();
    flushSync();
    expect(group.textContent).not.toContain('adminApp.programs.request.projectsMissing');
    expect(choices()).toEqual({ projects: ['p-2'], mode: 'change' });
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
  it.each(['allow', 'deny'] as const)('names the answer %s as it is posted', (action) => {
    render(ASKED);
    const button = byTestId(`programs-${action}`) as HTMLButtonElement;
    expect(button.name).toBe('');
    const submitted = new SubmitEvent('submit', { submitter: button, cancelable: true });
    button.form!.dispatchEvent(submitted);
    expect(mocks.track.mock.calls).toEqual([['adminProgram_answered', { action }]]);
  });

  it('counts every removal that landed, and none that failed', () => {
    const props = render({ programs: PROGRAMS }, { removed: true });
    for (const removed of [false, true]) {
      props.form = { removed };
      flushSync();
    }
    expect(mocks.track.mock.calls).toEqual(Array(2).fill(['adminProgram_answered', { action: 'remove' }]));
  });
});

describe('the list', () => {
  it('says what each program may do, and that one without a choice reaches nothing', () => {
    render({ programs: PROGRAMS });
    const [first, second] = byTestId('programs-list')!.querySelectorAll('li');
    expect(first.textContent).toContain('adminApp.programs.list.canChange{"projects":"First and Second"}');
    expect(second.textContent).toContain('adminApp.programs.list.noAccess');
  });
});

describe('a removal', () => {
  it('asks first, posts the program’s own form and leaves the focus on the heading', async () => {
    const props = render({ programs: PROGRAMS });
    const requestSubmit = vi.spyOn(HTMLFormElement.prototype, 'requestSubmit').mockImplementation(() => undefined);
    const trigger = byTestId('programs-remove')!;
    trigger.focus();
    trigger.click();
    await tick();
    await tick();
    expect(requestSubmit).not.toHaveBeenCalled();
    expect(byTestId('programs-remove-prompt')?.textContent).toContain('adminApp.programs.list.removeConfirm');
    byTestId('programs-remove-confirm')!.click();
    expect(requestSubmit).toHaveBeenCalledTimes(1);
    const form = requestSubmit.mock.contexts[0] as HTMLFormElement;
    expect(new FormData(form).get('id')).toBe('c-1');
    requestSubmit.mockRestore();

    const settle = (mocks.submits.get(form) as Submit)();
    await settle({
      update: async () => {
        props.data = { request: null, programs: PROGRAMS.slice(1) };
        props.form = { removed: true };
      }
    });
    expect(document.activeElement).toBe(document.querySelector('h1'));
    expect(byTestId('programs-status')?.textContent).toContain('adminApp.programs.list.removed');
    expect(byTestId('programs-list')?.querySelectorAll('li')).toHaveLength(1);
  });

  it('leaves the focus where the user has moved it', async () => {
    render({ programs: PROGRAMS });
    const buttons = document.querySelectorAll<HTMLElement>('[data-testid="programs-remove"]');
    buttons[1].focus();
    await ([...mocks.submits.values()][0] as Submit)()({ update: async () => undefined });
    expect(document.activeElement).toBe(buttons[1]);
  });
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
