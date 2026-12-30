/**
 * The argument condensation page's generate form, mounted for real: it ends in the kit's save row, and whenever Generate is disabled and not busy a visible reason above it says why and describes it.
 */

import { flushSync, mount, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { Component } from 'svelte';

function t(key: string): string {
  return key;
}

const QUESTIONS = [
  { id: 'q1', name: 'First' },
  { id: 'q2', name: 'Second' }
];

const activeJobsByFeature = new SvelteMap<string, unknown>();

const runCommand = vi.fn();

const context = {
  t,
  commands: fakeAdminCommands(runCommand),
  getRoute: { current: ({ route, group }: { route: string; group: string }) => `/${route}/${group}` },
  jobs: { activeJobsByFeature },
  get locale() {
    return 'en';
  },
  dataRoot: {
    elections: [{ id: 'e1', name: 'Election' }],
    getElection: (id: string) => ({ id }),
    findQuestions: () => QUESTIONS
  }
};

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t,
    locale: 'en',
    locales: ['en'],
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: unknown, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
}));
vi.mock('#lib/admin/components/jobs/index.ts', () => ({ FeatureJobs: () => undefined }));
const languageSelector = vi.hoisted(() => vi.fn());
vi.mock('#lib/admin/components/languageFeatures/index.ts', () => ({
  AiDraftReview: () => undefined,
  LanguageSelector: languageSelector
}));

const Page = (await import('./+page.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  activeJobsByFeature.clear();
  languageSelector.mockClear();
});

/**
 * Mount the page.
 * @param languages - The languages the page's load offers.
 */
function render(languages: Array<string> = ['en', 'fi'], noticeOff = false): HTMLElement {
  return renderWith({ data: { languages, noticeOff } });
}

/** Mount the page with the given props, which may be reactive. */
function renderWith(props: { data: { languages: Array<string>; noticeOff?: boolean } }): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target;
}

function generate(target: HTMLElement): HTMLButtonElement {
  return target.querySelector<HTMLButtonElement>('button[type="submit"]')!;
}

/** The text of the element Generate is described by, or `null` when it is described by nothing. */
function reasonOf(target: HTMLElement): string | null {
  const ids = generate(target).getAttribute('aria-describedby');
  if (!ids) return null;
  return ids
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
    .join(' ');
}

function chooseElection(target: HTMLElement): void {
  const select = target.querySelector<HTMLSelectElement>('select')!;
  select.value = 'e1';
  select.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

function chooseSelectedQuestions(target: HTMLElement): void {
  const radio = target.querySelector<HTMLInputElement>('input[type="radio"][value="selectedQuestions"]')!;
  radio.click();
  flushSync();
}

describe('the argument condensation page', () => {
  it('ends the form in the save row with Generate as its primary button', () => {
    const target = render();
    const form = target.querySelector('[data-testid="admin-argument-condensation-form"]')!;
    const row = form.lastElementChild!;
    expect(row.getAttribute('role')).toBe('group');
    expect(row.contains(generate(target))).toBe(true);
    expect(generate(target).textContent).toContain('adminApp.argumentCondensation.generate.button');
  });

  it('says that no project language is supported, and offers no language select, when the list is empty', () => {
    const target = render([]);
    expect(reasonOf(target)).toBe('adminApp.languageFeatures.generate.reasons.noLanguage');
    chooseElection(target);
    expect(generate(target).getAttribute('aria-disabled')).toBe('true');
    expect(reasonOf(target)).toBe('adminApp.languageFeatures.generate.reasons.noLanguage');
    expect(languageSelector).not.toHaveBeenCalled();
  });

  it('says that the notice to candidates is off, with a link to the privacy settings, and keeps Generate disabled', () => {
    const target = render(['en'], true);
    chooseElection(target);
    expect(generate(target).getAttribute('aria-disabled')).toBe('true');
    expect(reasonOf(target)).toContain('adminApp.languageFeatures.generate.reasons.aiProcessingOff');
    const link = target.querySelector('[data-testid="admin-argument-condensation-privacy-settings"]')!;
    expect(link.getAttribute('href')).toBe('/AdminAppSettingsGroup/privacy');
    expect(link.textContent?.trim()).toBe('adminApp.settings.groups.privacy.title');
    generate(target).click();
    expect(runCommand).not.toHaveBeenCalled();
  });

  it('says that an election is needed while none is chosen', () => {
    const target = render();
    expect(languageSelector).toHaveBeenCalledOnce();
    expect(generate(target).getAttribute('aria-disabled')).toBe('true');
    expect(reasonOf(target)).toBe('adminApp.languageFeatures.generate.reasons.noElection');
  });

  it('says that a question is needed while "selected questions" has none ticked', () => {
    const target = render();
    chooseElection(target);
    expect(generate(target).getAttribute('aria-disabled')).toBeNull();
    expect(reasonOf(target)).toBeNull();
    chooseSelectedQuestions(target);
    expect(generate(target).getAttribute('aria-disabled')).toBe('true');
    expect(reasonOf(target)).toBe('adminApp.languageFeatures.generate.reasons.noQuestions');
  });

  it('says that the job could not be started when the action fails', async () => {
    const target = render();
    chooseElection(target);
    runCommand.mockResolvedValueOnce({ type: 'failure', status: 500, data: { type: 'error' } });
    generate(target).click();
    const row = target.querySelector('[data-testid="admin-argument-condensation-form"]')!.lastElementChild!;
    await vi.waitFor(() => expect(row.textContent).toContain('adminApp.argumentCondensation.generate.failed'));
    expect(runCommand).toHaveBeenCalledWith('condenseArguments', {
      electionId: 'e1',
      questionIds: [],
      language: expect.any(String)
    });
  });

  it('keeps a chosen language when the page data is loaded again', async () => {
    const props = $state({ data: { languages: ['en', 'fi'] } });
    const target = renderWith(props);
    chooseElection(target);
    const selector = languageSelector.mock.lastCall![1] as { selected: string };
    expect(selector.selected).toBe('en');
    selector.selected = 'fi';
    props.data = { languages: ['en', 'fi'] };
    flushSync();
    runCommand.mockResolvedValueOnce({ type: 'success', data: { type: 'done' } });
    generate(target).click();
    await vi.waitFor(() =>
      expect(runCommand).toHaveBeenLastCalledWith('condenseArguments', expect.objectContaining({ language: 'fi' }))
    );
  });

  it('says that a job is running while one is', () => {
    activeJobsByFeature.set('ArgumentCondensation', { id: 'job' });
    const target = render();
    expect(generate(target).getAttribute('aria-disabled')).toBe('true');
    expect(reasonOf(target)).toBe('adminApp.jobs.alreadyRunning');
  });

  it('says that a job is running before that no language is supported', () => {
    activeJobsByFeature.set('ArgumentCondensation', { id: 'job' });
    expect(reasonOf(render([]))).toBe('adminApp.jobs.alreadyRunning');
  });
});
