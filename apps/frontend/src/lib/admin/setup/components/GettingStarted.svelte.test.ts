/**
 * The list of getting started, mounted against fake contexts: which step is open, how a done step and the next one are told, that a setup step waits for those before it, what a step without the setup shows, the mark made by hand, and that answers not saved are known to the Admin App's guard and outlive the reload a save of the languages makes.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import { GETTING_STARTED_STEPS, gettingStartedSteps } from '../gettingStarted';
import { emptyElection } from '../projectSetup';
import type { GettingStartedData, RegistrationStepData } from '#lib/server/admin/projectSetup.ts';
import type { GettingStartedOptions, StepFacts } from '../gettingStarted';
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
  getRoute: {
    current: (to: string | { route: string; group?: string }) =>
      typeof to === 'string' ? `/${to}` : `/${to.route}${to.group ? `?group=${to.group}` : ''}`
  }
};
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ ...context, commands: fakeAdminCommands(runCommand) })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));
const pageData = vi.hoisted((): { permissions?: Array<string>; projectId: string } => ({ projectId: 'p1' }));
vi.mock('$app/state', () => ({
  page: { url: new URL('http://localhost/admin/getting-started'), state: {}, data: pageData }
}));
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn(), refreshAll }));

const { hasUnsavedWork } = await import('#lib/admin/unsaved/index.ts');
const { GettingStarted } = await import('./index');

const OPTIONS: GettingStartedOptions = { pool: ['en', 'fi'], modes: ['email', 'code'] };
const NOTHING: StepFacts = {
  languages: false,
  elections: false,
  constituencies: false,
  registration: false,
  singleArea: false,
  constituencyList: false,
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

/** Who answers the questions in a project that nominates candidates and parties, with nothing chosen. */
const REGISTRATION: RegistrationStepData = {
  answer: {},
  saved: false,
  types: ['candidate', 'organization'],
  notNominated: [],
  open: true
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
  sessionStorage.clear();
  vi.unstubAllGlobals();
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
    registration: { ...REGISTRATION, types: [] },
    closed: false
  };
}

/** A project with content of its own, where the first three steps are done. */
function filled(marks: Array<string> = [], registration: Partial<RegistrationStepData> = {}): GettingStartedData {
  return {
    steps: gettingStartedSteps({ ...NOTHING, languages: true, elections: true, constituencies: true }, marks),
    setup: null,
    registration: { ...REGISTRATION, ...registration },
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

function electionName(index: number): HTMLInputElement {
  return byTestId(`admin-setup-election-${index}-name-en`) as HTMLInputElement;
}

function typeElectionName(index: number, name: string): void {
  const input = electionName(index);
  input.value = name;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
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
    expect(step('registration').getAttribute('aria-current')).toBe('step');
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
    flushSync();
    expect(step('open').querySelector('a')).toBeNull();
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
    expect(runCommand).toHaveBeenCalledWith('markGettingStartedStep', { step: 'look', done: true });
    expect(context.track).toHaveBeenCalledWith('adminProject_stepMarked', { step: 'look', done: true });
  });

  it('says that a mark was not stored, turns its switch back and sends no event', async () => {
    runCommand.mockResolvedValue({ type: 'failure', status: 403, data: { type: 'error', error: '' } });
    render(filled());
    toggle('look').click();
    flushSync();
    (byTestId('getting-started-step-look-mark') as HTMLInputElement).click();
    await vi.waitFor(() => expect(byTestId('getting-started-mark-failed')).toBeTruthy());
    await vi.waitFor(() => expect(refreshAll).toHaveBeenCalled());
    await vi.waitFor(() =>
      expect((byTestId('getting-started-step-look-mark') as HTMLInputElement).checked).toBe(false)
    );
    expect(context.track).not.toHaveBeenCalled();
  });

  it('shows a step marked by hand as done, with its box checked', () => {
    render(filled(['look']));
    expect(step('look').dataset.done).toBe('true');
    toggle('look').click();
    flushSync();
    expect((byTestId('getting-started-step-look-mark') as HTMLInputElement).checked).toBe(true);
  });

  it('moves focus to the heading of a step whose mark is removed while an earlier step is not done', async () => {
    runCommand.mockResolvedValue({ type: 'success', data: { type: 'saved' } });
    render(filled(['look']));
    toggle('look').click();
    flushSync();
    const mark = byTestId('getting-started-step-look-mark') as HTMLInputElement;
    mark.focus();
    mark.click();
    await vi.waitFor(() => expect(document.activeElement).toBe(toggle('look')));
    expect(runCommand).toHaveBeenCalledWith('markGettingStartedStep', { step: 'look', done: false });
    expect(toggle('look').getAttribute('aria-expanded')).toBe('false');
  });

  it('gives focus to the heading of a step that stays open when its switch lost it while the mark was saved', async () => {
    const save = Promise.withResolvers<unknown>();
    runCommand.mockReturnValue(save.promise);
    render(filled(['look']));
    toggle('look').click();
    flushSync();
    const mark = byTestId('getting-started-step-look-mark') as HTMLInputElement;
    mark.focus();
    mark.click();
    // A browser takes the focus off a control that is disabled; jsdom does not.
    mark.blur();
    save.resolve({ type: 'failure', status: 500, data: {} });
    await vi.waitFor(() => expect(document.activeElement).toBe(toggle('look')));
  });

  it('keeps the unsaved elections while a save of the languages loads the page anew', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { assign, origin: 'http://localhost', href: 'http://localhost/admin/getting-started' });
    runCommand.mockResolvedValue({
      type: 'success',
      data: { type: 'saved', routing: { locales: ['en'], defaultLocale: 'en' } }
    });
    render(settingUp(true));
    expect(hasUnsavedWork()).toBe(false);
    byTestId('admin-setup-election-add')!.click();
    flushSync();
    typeElectionName(1, 'Parish election');
    expect(hasUnsavedWork()).toBe(true);

    toggle('languages').click();
    flushSync();
    byTestId('admin-setup-languages-save')!.click();
    await vi.waitFor(() => expect(assign).toHaveBeenCalledOnce());
    expect(hasUnsavedWork()).toBe(false);

    unmount(component!);
    document.body.replaceChildren();
    render(settingUp(true));
    expect(electionName(1).value).toBe('Parish election');
    expect(hasUnsavedWork()).toBe(true);
    expect(sessionStorage.length).toBe(0);

    byTestId('admin-setup-election-add')!.click();
    flushSync();
    byTestId('admin-setup-election-1-remove')!.click();
    flushSync();
    expect(electionName(1).value).toBe('');
  });
});

describe('who answers the questions', () => {
  function box(id: string): HTMLInputElement {
    return byTestId(`admin-setup-registration-${id}`) as HTMLInputElement;
  }

  function press(...ids: Array<string>): void {
    for (const id of ids) {
      box(id).click();
      flushSync();
    }
  }

  it('waits for the elections', () => {
    render(settingUp(true));
    toggle('registration').click();
    flushSync();
    expect(byTestId('admin-setup-registration-form')).toBeNull();
    expect(byTestId('getting-started-step-registration-waits')!.textContent).toContain(
      'adminApp.setup.steps.elections.title'
    );
  });

  it('asks for an answer, then for a way to register, and saves both', async () => {
    runCommand.mockResolvedValue({ type: 'success', data: { type: 'saved' } });
    render(filled());
    expect(step('registration').textContent).toContain('adminApp.setup.registration.noBankId');
    press('save');
    await vi.waitFor(() => expect(document.activeElement).toBe(box('candidate')));
    expect(byTestId('admin-setup-registration-answer-error')).not.toBeNull();

    press('organization');
    expect(byTestId('admin-setup-registration-answer-error')).toBeNull();
    expect(hasUnsavedWork()).toBe(true);
    press('save');
    await vi.waitFor(() => expect(document.activeElement).toBe(box('organization-email')));
    await expectNoAxeViolations(document.body);
    expect(runCommand).not.toHaveBeenCalled();

    press('organization-code', 'save');
    await vi.waitFor(() => expect(refreshAll).toHaveBeenCalled());
    expect(runCommand).toHaveBeenCalledWith('saveRegistrationStep', {
      answer: { organization: { registrationModes: ['code'] } }
    });
    expect(context.track).toHaveBeenCalledWith('adminSettings_saved', { group: 'access' });
    await vi.waitFor(() => expect(hasUnsavedWork()).toBe(false));
  });

  it('takes nobody as an answer that excludes the others', async () => {
    runCommand.mockResolvedValue({ type: 'success', data: { type: 'saved' } });
    render(filled([], { answer: { candidate: { registrationModes: ['email'] } } }));
    press('nobody');
    expect(box('candidate').checked).toBe(false);
    press('save');
    await vi.waitFor(() => expect(runCommand).toHaveBeenCalledWith('saveRegistrationStep', { answer: null }));
  });

  it('says that the Contestant App stays closed, with the way to open it', () => {
    render(filled([], { answer: null, saved: true, open: false }));
    expect(byTestId('admin-setup-registration-app-closed')).toBeNull();
    press('candidate');
    expect(
      byTestId('admin-setup-registration-app-closed')!.querySelector('a[href="/AdminAppSettings?group=access"]')
    ).not.toBeNull();
  });

  it('says what the plan refused', async () => {
    runCommand.mockResolvedValue({ type: 'failure', status: 422, data: { type: 'contestant-limit' } });
    render(filled([], { answer: { candidate: { registrationModes: ['email'] } } }));
    press('save');
    await vi.waitFor(() =>
      expect(byTestId('admin-setup-registration-refused')!.textContent).toContain(
        'adminApp.settings.errors.contestantLimit'
      )
    );
  });

  it('names whom no election nominates any more, on the folded card too', () => {
    const data = filled([], { saved: true, notNominated: ['candidate'] });
    data.steps = data.steps.map((state) => (state.step === 'registration' ? { ...state, done: true } : state));
    render(data);
    expect(toggle('registration').getAttribute('aria-expanded')).toBe('false');
    expect(toggle('registration').textContent).toContain('adminApp.setup.registration.check');
    toggle('registration').click();
    flushSync();
    expect(byTestId('admin-setup-registration-not-nominated-candidate')).not.toBeNull();
  });

  it('is opened from the step that collects the answers', async () => {
    const data = filled();
    data.steps = data.steps.map((state) => (state.step === 'registration' ? { ...state, done: true } : state));
    render(data);
    toggle('answers').click();
    flushSync();
    byTestId('getting-started-show-registration')!.click();
    await vi.waitFor(() => expect(document.activeElement).toBe(toggle('registration')));
    expect(byTestId('admin-setup-registration-form')).not.toBeNull();
  });

  it('is left to others without the right to the settings of access', () => {
    render({ ...filled(), registration: null });
    expect(byTestId('admin-setup-registration-form')).toBeNull();
    expect(step('registration').textContent).toContain('adminApp.setup.noRight');
  });
});
