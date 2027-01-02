/**
 * The list of getting started, mounted against fake contexts: which step is open, how a done step and the next one are told, that a setup step waits for those before it, what a step without the setup shows, and the mark made by hand.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import { GETTING_STARTED_STEPS, gettingStartedSteps } from '../gettingStarted';
import { emptyElection } from '../projectSetup';
import type { GettingStartedData } from '#lib/server/admin/projectSetup.ts';
import type { StepFacts } from '../gettingStarted';
import type { SetupAnswers } from '../projectSetup';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const runCommand = vi.hoisted(() => vi.fn(async (_name: string, _payload: unknown): Promise<unknown> => undefined));
const refreshAll = vi.hoisted(() => vi.fn(async () => undefined));
const context = {
  t,
  locale: 'en',
  locales: ['en'],
  darkMode: false,
  track: vi.fn(),
  translate: (value: unknown) => (typeof value === 'string' ? value : ''),
  getRoute: { current: (route: string | { route: string }) => `/${typeof route === 'string' ? route : route.route}` }
};
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ ...context, commands: fakeAdminCommands(runCommand) })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));
const pageData = vi.hoisted((): { permissions?: Array<string> } => ({}));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://localhost/admin/getting-started'), state: {}, data: pageData }
}));
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn(), refreshAll }));

const { GettingStarted } = await import('./index');

const OPTIONS = { pool: ['en', 'fi'] };
const NOTHING: StepFacts = {
  languages: false,
  elections: false,
  constituencies: false,
  singleArea: false,
  districts: false,
  questions: false,
  contestants: false,
  answers: false,
  open: false
};
const ANSWERS: SetupAnswers = {
  locales: ['en'],
  defaultLocale: 'en',
  elections: [emptyElection(1)],
  arrangement: null,
  groupNames: {}
};

let restoreDialogs: () => void;
let component: ReturnType<typeof mount> | undefined;

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  delete pageData.permissions;
  vi.clearAllMocks();
});

function render(data: GettingStartedData): void {
  component = mount(GettingStarted, { target: document.body, props: { data, options: OPTIONS } });
  flushSync();
}

/** A project whose setup is answered on the list, with the languages saved or not. */
function settingUp(languages: boolean): GettingStartedData {
  return {
    steps: gettingStartedSteps({ ...NOTHING, languages }, []),
    setup: { answers: ANSWERS, saved: { languages, elections: false, constituencies: false } },
    closed: false
  };
}

/** A project with content of its own, where the first three steps are done. */
function filled(marks: Array<string> = []): GettingStartedData {
  return {
    steps: gettingStartedSteps({ ...NOTHING, languages: true, elections: true, constituencies: true }, marks),
    setup: null,
    closed: true
  };
}

function step(id: string): HTMLElement {
  return document.querySelector<HTMLElement>(`[data-testid="getting-started-step-${id}"]`)!;
}

function toggle(id: string): HTMLButtonElement {
  return document.querySelector<HTMLButtonElement>(`[data-testid="getting-started-step-${id}-toggle"]`)!;
}

function byTestId(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
}

describe('GettingStarted', () => {
  it('opens only the first step that is not done, and tells it as the current one', async () => {
    render(settingUp(false));
    expect(toggle('languages').getAttribute('aria-expanded')).toBe('true');
    expect(step('languages').getAttribute('aria-current')).toBe('step');
    expect(toggle('elections').getAttribute('aria-expanded')).toBe('false');
    expect(byTestId('admin-setup-languages-form')).not.toBeNull();
    expect(byTestId('getting-started-count')!.textContent).toContain(
      JSON.stringify({ done: 0, total: GETTING_STARTED_STEPS.length })
    );
    await expectNoAxeViolations(document.body);
  });

  it('ticks a saved step and moves on to the next', () => {
    render(settingUp(true));
    expect(step('languages').dataset.done).toBe('true');
    expect(toggle('languages').textContent).toContain('adminApp.setup.stepDone');
    expect(step('elections').getAttribute('aria-current')).toBe('step');
    expect(byTestId('admin-setup-elections-form')).not.toBeNull();
  });

  it('asks for the step before to be saved first', () => {
    render(settingUp(false));
    toggle('elections').click();
    flushSync();
    expect(byTestId('admin-setup-elections-form')).toBeNull();
    expect(byTestId('getting-started-step-elections-waits')!.textContent).toContain(
      'adminApp.setup.steps.languages.title'
    );
  });

  it('asks for a changed step before to be saved again', () => {
    const data = settingUp(true);
    data.setup!.answers = { ...ANSWERS, locales: ['en', 'fi'] };
    render(data);
    expect(byTestId('admin-setup-elections-form')).not.toBeNull();
    toggle('languages').click();
    flushSync();
    const remove = step('languages').querySelector<HTMLButtonElement>('[data-ranked-item] button')!;
    remove.click();
    flushSync();
    expect(byTestId('admin-setup-elections-form')).toBeNull();
    expect(byTestId('getting-started-step-elections-waits')).not.toBeNull();
  });

  it('offers the import only while the setup is answered on the list', () => {
    render(filled());
    expect(byTestId('getting-started-import')).toBeNull();
  });

  it('says where the setup is changed once the project has content of its own', () => {
    render(filled());
    toggle('elections').click();
    flushSync();
    expect(byTestId('admin-setup-elections-form')).toBeNull();
    expect(step('elections').textContent).toContain('adminApp.setup.moved');
    expect(step('districts').getAttribute('aria-current')).toBe('step');
  });

  it('links a step to a settings group only for a user who may edit the group', () => {
    render(filled());
    toggle('open').click();
    flushSync();
    expect(step('open').querySelector('a[href="/AdminAppSettings?group=project"]')).not.toBeNull();
    unmount(component!);
    document.body.replaceChildren();

    pageData.permissions = ['project.edit_app_settings'];
    render(filled());
    toggle('open').click();
    toggle('answers').click();
    flushSync();
    expect(step('open').querySelector('a')).toBeNull();
    expect(step('answers').querySelector('a[href="/AdminAppSettings?group=access"]')).not.toBeNull();
  });

  it('marks a step by hand through the Command, and reads the list again', async () => {
    runCommand.mockResolvedValue({ type: 'success', data: { type: 'saved' } });
    render(filled());
    toggle('look').click();
    flushSync();
    const mark = byTestId('getting-started-step-look-mark') as HTMLInputElement;
    expect(mark.checked).toBe(false);
    mark.click();
    await tick();
    await vi.waitFor(() => expect(refreshAll).toHaveBeenCalled());
    expect(runCommand).toHaveBeenCalledWith('markStep', { step: 'look', done: true });
  });

  it('shows a step marked by hand as done, with its box checked', () => {
    render(filled(['look']));
    expect(step('look').dataset.done).toBe('true');
    toggle('look').click();
    flushSync();
    expect((byTestId('getting-started-step-look-mark') as HTMLInputElement).checked).toBe(true);
  });
});
