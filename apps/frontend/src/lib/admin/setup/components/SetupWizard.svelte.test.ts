/**
 * The setup wizard, taken from its first step to its last: each step checks its own answers, keeps those of the others, takes focus on its heading and has no axe violation, and only the last one posts.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import { emptyElection } from '../projectSetup';
import type { SetupAnswers } from '../projectSetup';
import type { SetupWizardProps } from './SetupWizard.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const runCommand = vi.hoisted(() => vi.fn(async (_name: string, _payload: unknown): Promise<unknown> => undefined));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: vi.fn() }) }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ t, locale: 'en', track: vi.fn(), commands: fakeAdminCommands(runCommand) })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false, locale: 'en', locales: ['en'] })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/admin/setup'), state: {} } }));
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn(), refreshAll: vi.fn() }));

const { SetupWizard } = await import('./index');

const ROUTING = { defaultLocale: 'en', locales: ['en'] };

const EMPTY: SetupAnswers = {
  locales: ['en'],
  defaultLocale: 'en',
  elections: [emptyElection(1)],
  arrangement: null,
  groupNames: {},
  registration: {},
  privacy: { controllerName: '', contactEmail: '' }
};

let restoreDialogs: () => void;
let component: ReturnType<typeof mount> | undefined;
const onCreated = vi.fn();

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
beforeEach(() => onCreated.mockClear());
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
});

async function render(answers: SetupAnswers = EMPTY, props: Partial<SetupWizardProps> = {}): Promise<void> {
  component = mount(SetupWizard, {
    target: document.body,
    props: {
      answers,
      options: { pool: ['en', 'fi'], modes: ['email', 'code'] },
      again: false,
      openForVoters: false,
      reply: null,
      cancelHref: '/admin',
      onCreated,
      ...props
    }
  });
  await settle();
}

async function settle(): Promise<void> {
  flushSync();
  await tick();
  flushSync();
}

function byTestId<TElement extends HTMLElement = HTMLElement>(testId: string): TElement {
  return document.querySelector<TElement>(`[data-testid="${testId}"]`)!;
}

async function click(testId: string): Promise<void> {
  byTestId(testId).click();
  await settle();
}

async function type(selector: string, value: string): Promise<void> {
  const input = document.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
}

/** Submit the form as Continue does. Returns the answers its Command was given, or nothing when it was not called. */
async function submit(): Promise<SetupAnswers | undefined> {
  runCommand.mockClear();
  byTestId('admin-setup-form').dispatchEvent(new SubmitEvent('submit', { cancelable: true, bubbles: true }));
  await settle();
  await settle();
  return (runCommand.mock.calls[0]?.[1] as { answers: SetupAnswers } | undefined)?.answers;
}

function heading(): string {
  return byTestId('admin-setup-heading').textContent!;
}

describe('SetupWizard', () => {
  it('goes from the languages to the summary, and posts the answers', async () => {
    await render();
    expect(heading()).toContain('adminApp.setup.steps.languages');
    await expectNoAxeViolations(document.body);
    expect(await submit()).toBeUndefined();

    expect(heading()).toContain('adminApp.setup.steps.elections');
    expect(document.activeElement).toBe(byTestId('admin-setup-heading'));
    await type('#setup-election-0-name-en', 'Region');
    await click('admin-setup-election-add');
    expect(document.activeElement?.id).toBe('setup-election-1-name-en');
    await type('#setup-election-1-name-en', 'Municipality');
    await expectNoAxeViolations(document.body);
    await submit();

    expect(heading()).toContain('adminApp.setup.steps.types');
    await click('admin-setup-shape-0-candidate_only');
    await click('admin-setup-shape-1-candidate_only');
    await expectNoAxeViolations(document.body);
    await submit();

    expect(heading()).toContain('adminApp.setup.steps.constituencies');
    await click('admin-setup-arrangement-nested');
    await type('#setup-group-larger-areas-en', 'Regions');
    await type('#setup-group-smaller-areas-en', 'Municipalities');
    await click('admin-setup-level-0-larger');
    await expectNoAxeViolations(document.body);
    await submit();

    expect(heading()).toContain('adminApp.setup.steps.registration');
    expect(byTestId('admin-setup-registration-organization')).toBeNull();
    await click('admin-setup-registration-candidate');
    await click('admin-setup-registration-candidate-email');
    await expectNoAxeViolations(document.body);
    await submit();

    expect(heading()).toContain('adminApp.setup.steps.privacy');
    await type('#setup-privacy-contactEmail', 'nobody');
    await submit();
    expect(byTestId('admin-setup-errors').textContent).toContain('adminApp.settings.errors.email');
    await type('#setup-privacy-contactEmail', 'privacy@example.org');
    await type('#setup-privacy-controllerName', 'City of Oak');
    await expectNoAxeViolations(document.body);
    await submit();

    expect(byTestId('admin-setup-summary').textContent).toContain('Regions');
    expect(byTestId('admin-setup-summary').textContent).toContain('City of Oak');
    await expectNoAxeViolations(document.body);
    runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'created', routing: ROUTING } });
    expect(await submit()).toMatchObject({
      elections: [
        { name: { en: 'Region' }, shape: 'candidate_only', level: 'larger' },
        { name: { en: 'Municipality' }, shape: 'candidate_only', level: 'smaller' }
      ],
      arrangement: 'nested',
      groupNames: { 'larger-areas': { en: 'Regions' }, 'smaller-areas': { en: 'Municipalities' } },
      registration: { candidate: { registrationModes: ['email'] } },
      privacy: { controllerName: 'City of Oak', contactEmail: 'privacy@example.org' }
    });
    expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ arrangement: 'nested' }), ROUTING);
  });

  it('stays on a step with a missing answer, says what is missing, and lets go once it is given', async () => {
    await render();
    await submit();
    await submit();
    expect(heading()).toContain('adminApp.setup.steps.elections');
    expect(byTestId('admin-setup-errors').textContent).toContain('missingLanguage');
    expect(document.querySelector('a[href="#setup-election-0-name-en"]')).not.toBeNull();
    await type('#setup-election-0-name-en', 'Council');
    expect(byTestId('admin-setup-errors')).toBeNull();
    await submit();
    expect(heading()).toContain('adminApp.setup.steps.types');
  });

  it('keeps the answers on the way back, and drops an arrangement that needs several elections', async () => {
    const elections = ['A', 'B'].map((en, i) => ({ ...emptyElection(i + 1), name: { en } }));
    await render({ ...EMPTY, elections, arrangement: 'separate' });
    await submit();
    await click('admin-setup-election-0-remove');
    expect(document.querySelector('#setup-election-1-name-en')).toBeNull();
    expect(document.querySelector<HTMLInputElement>('#setup-election-0-name-en')!.value).toBe('B');
    await click('admin-setup-back');
    expect(heading()).toContain('adminApp.setup.steps.languages');
    await submit();
    expect(document.querySelector<HTMLInputElement>('#setup-election-0-name-en')!.value).toBe('B');
    for (let i = 0; i < 3; i += 1) await submit();
    expect(heading()).toContain('adminApp.setup.steps.constituencies');
    expect(byTestId('admin-setup-errors')).not.toBeNull();
  });

  it('gives a new election a number that no removed one has had, also after the step was left', async () => {
    const elections = ['A', 'B'].map((en, i) => ({ ...emptyElection(i + 1), name: { en } }));
    await render({ ...EMPTY, elections, arrangement: 'single', groupNames: { 'whole-area': { en: 'City' } } });
    await submit();
    await click('admin-setup-election-1-remove');
    await click('admin-setup-back');
    await submit();
    await click('admin-setup-election-add');
    await type('#setup-election-1-name-en', 'C');
    await submit();
    for (let i = 0; i < 4; i += 1) await submit();
    expect(byTestId('admin-setup-summary')).not.toBeNull();
    expect((await submit())?.elections.map(({ number }) => number)).toEqual([1, 3]);
  });

  it('shows the names as they will be saved, marked with the language they are in', async () => {
    const elections: SetupAnswers['elections'] = [
      { ...emptyElection(1), name: { en: 'Council', fi: ' Valtuusto ' } },
      { ...emptyElection(2), name: { fi: 'Alue' } }
    ];
    const groupNames = { 'whole-area': { en: 'City', fi: 'Kaupunki' } };
    await render({ ...EMPTY, locales: ['fi'], defaultLocale: 'fi', elections, arrangement: 'single', groupNames });
    for (let i = 0; i < 2; i += 1) await submit();
    expect([...document.querySelectorAll('legend')].map(({ textContent, lang }) => [textContent, lang])).toEqual([
      ['Valtuusto', 'fi'],
      ['Alue', 'fi']
    ]);
    for (let i = 0; i < 4; i += 1) await submit();
    const summary = byTestId('admin-setup-summary');
    expect(summary.querySelector('h3[lang="fi"]')?.textContent).toBe('Valtuusto');
    expect(summary.querySelector('dd[lang="fi"]')?.textContent).toBe('Kaupunki');
    expect(summary.textContent).not.toContain('Council');
  });

  it('takes focus on its heading when mounted only if it is asked to', async () => {
    await render();
    expect(document.activeElement).toBe(document.body);
    unmount(component!);
    await render(EMPTY, { focusOnMount: true });
    expect(document.activeElement).toBe(byTestId('admin-setup-heading'));
  });

  it.each([
    ['ties the note on bank ID to the choices it explains', ['email'], true],
    ['has no note on bank ID where it is offered', ['email', 'identity_provider'], false]
  ] as const)('%s', async (_, modes, noted) => {
    const elections = [{ ...emptyElection(1), name: { en: 'A' } }];
    const groupNames = { 'whole-area': { en: 'City' } };
    const answers: SetupAnswers = { ...EMPTY, elections, arrangement: 'single', groupNames };
    await render(answers, { options: { pool: ['en'], modes } });
    for (let i = 0; i < 4; i += 1) await submit();
    expect(heading()).toContain('adminApp.setup.steps.registration');
    const note = document.getElementById('setup-registration-no-bank-id');
    expect(note !== null).toBe(noted);
    expect(document.querySelector('[aria-describedby~="setup-registration-no-bank-id"]') !== null).toBe(noted);
  });

  it('goes to the step the server refused', async () => {
    const elections = [{ ...emptyElection(1), name: { en: 'A' } }];
    await render({ ...EMPTY, elections, arrangement: 'single', groupNames: { 'whole-area': { en: 'City' } } });
    for (let i = 0; i < 6; i += 1) await submit();
    const errors = [{ step: 'constituencies', field: 'arrangement', code: 'missing' }];
    runCommand.mockResolvedValueOnce({ type: 'failure', status: 400, data: { type: 'invalid', errors } });
    await submit();
    expect(heading()).toContain('adminApp.setup.steps.constituencies');
  });
});
