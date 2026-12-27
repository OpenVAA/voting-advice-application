/**
 * The setup wizard, taken from its first step to its last: each step checks its own answers, keeps those of the others, takes focus on its heading and has no axe violation, and only the last one posts.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { emptyElection } from '../projectSetup';
import type { SubmitFunction } from '$app/forms';
import type { SetupAnswers } from '../projectSetup';
import type { SetupWizardProps } from './SetupWizard.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: vi.fn() }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false, locale: 'en', locales: ['en'] })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/admin/setup'), state: {} } }));
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn(), refreshAll: vi.fn() }));
const submission = vi.hoisted(() => ({ submit: undefined as SubmitFunction | undefined }));
vi.mock('$app/forms', () => ({
  enhance: (_form: HTMLFormElement, submit: SubmitFunction) => {
    submission.submit = submit;
    return { destroy: () => undefined };
  }
}));

const { SetupWizard } = await import('./index');

const EMPTY: SetupAnswers = {
  locales: ['en'],
  defaultLocale: 'en',
  elections: [emptyElection(1)],
  area: null,
  groupNames: {},
  registration: {}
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

/** Submit the form as Continue does. Returns whether it was posted, and what handles the answer. */
async function submit() {
  const cancel = vi.fn();
  const handle = await submission.submit!({ cancel } as never);
  await settle();
  return { posted: cancel.mock.calls.length === 0, handle };
}

function heading(): string {
  return byTestId('admin-setup-heading').textContent!;
}

function posted(): SetupAnswers {
  return JSON.parse(document.querySelector<HTMLInputElement>('input[name="answers"]')!.value);
}

describe('SetupWizard', () => {
  it('goes from the languages to the summary, and posts the answers', async () => {
    await render();
    expect(heading()).toContain('adminApp.setup.steps.languages');
    await expectNoAxeViolations(document.body);
    expect((await submit()).posted).toBe(false);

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

    expect(heading()).toContain('adminApp.setup.steps.areas');
    await click('admin-setup-area-nested');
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

    expect(byTestId('admin-setup-summary').textContent).toContain('Regions');
    await expectNoAxeViolations(document.body);
    const { posted: sent, handle } = await submit();
    expect(sent).toBe(true);
    expect(posted()).toMatchObject({
      elections: [
        { name: { en: 'Region' }, shape: 'candidate_only', level: 'larger' },
        { name: { en: 'Municipality' }, shape: 'candidate_only', level: 'smaller' }
      ],
      area: 'nested',
      groupNames: { 'larger-areas': { en: 'Regions' }, 'smaller-areas': { en: 'Municipalities' } },
      registration: { candidate: { registrationModes: ['email'] } }
    });
    const result = { type: 'success', data: { type: 'created', href: '/admin/setup' } };
    await (handle as (options: unknown) => Promise<void>)({ result, update: vi.fn() });
    expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ area: 'nested' }), '/admin/setup');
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
    await render({ ...EMPTY, elections, area: 'separate' });
    await submit();
    await click('admin-setup-election-0-remove');
    expect(posted()).toMatchObject({ elections: [{ name: { en: 'B' } }], area: null });
    expect(document.querySelector<HTMLInputElement>('#setup-election-0-name-en')!.value).toBe('B');
    await click('admin-setup-back');
    expect(heading()).toContain('adminApp.setup.steps.languages');
    await submit();
    expect(document.querySelector<HTMLInputElement>('#setup-election-0-name-en')!.value).toBe('B');
  });

  it('gives a new election a number that no removed one has had, also after the step was left', async () => {
    const elections = ['A', 'B'].map((en, i) => ({ ...emptyElection(i + 1), name: { en } }));
    await render({ ...EMPTY, elections });
    await submit();
    await click('admin-setup-election-1-remove');
    await click('admin-setup-back');
    await submit();
    await click('admin-setup-election-add');
    expect(posted().elections.map(({ number }) => number)).toEqual([1, 3]);
  });

  it('goes to the step the server refused', async () => {
    const elections = [{ ...emptyElection(1), name: { en: 'A' } }];
    await render({ ...EMPTY, elections, area: 'single', groupNames: { 'whole-area': { en: 'City' } } });
    for (let i = 0; i < 5; i += 1) await submit();
    const { handle } = await submit();
    const errors = [{ step: 'areas', field: 'area', code: 'missing' }];
    const result = { type: 'failure', data: { type: 'invalid', errors } };
    await (handle as (options: unknown) => Promise<void>)({ result, update: vi.fn() });
    await settle();
    expect(heading()).toContain('adminApp.setup.steps.areas');
  });
});
