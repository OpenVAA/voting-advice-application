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
const PROGRAMS = [
  { id: 'c-1', name: 'Helper' },
  { id: 'c-2', name: 'Other' }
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
  const props: Props = $state({ data: { request: null, programs: null, ...data }, form });
  component = mount(Page as Component<never>, { target: document.body, props: props as never });
  flushSync();
  return props;
}

function byTestId(testId: string): HTMLElement | null {
  return document.querySelector(`[data-testid="${testId}"]`);
}

describe('accessibility', () => {
  it.each<[string, Record<string, unknown>, Props['form']]>([
    ['a request', { request: REQUEST }, null],
    ['a request whose answer failed', { request: REQUEST }, { answered: false }],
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
    render({ request: REQUEST });
    expect(byTestId('programs-allow')?.getAttribute('formaction')).toBe('/admin/programs?/allow&authorization_id=abc');
    expect(byTestId('programs-deny')?.getAttribute('formaction')).toBe('/admin/programs?/deny&authorization_id=abc');
    expect(byTestId('programs-answer-failed')).toBeNull();
  });

  it('says that the answer failed, and still asks', () => {
    render({ request: REQUEST }, { answered: false });
    expect(byTestId('programs-answer-failed')?.textContent).toContain('adminApp.programs.request.failed');
    expect(byTestId('programs-allow')).not.toBeNull();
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
    render({ request: REQUEST });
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
