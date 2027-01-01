/**
 * `AiDraftReview.svelte`: how a draft and its buttons are named, what a review sends and tracks, what the page says of its result, and where the focus goes when the reviewed draft leaves the page.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { AiDraftGroup } from '#lib/server/admin/features/aiDrafts.ts';

const mocks = vi.hoisted(() => ({ runCommand: vi.fn(), refreshAll: vi.fn(), track: vi.fn() }));

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key} ${JSON.stringify(params)}` : key;
}

vi.mock('$app/navigation', () => ({ refreshAll: mocks.refreshAll }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ t, locale: 'en', commands: fakeAdminCommands(mocks.runCommand), track: mocks.track })
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, locale: 'en' }) }));

const AiDraftReview = (await import('./AiDraftReview.svelte')).default;

const REVIEWED = { type: 'success', data: { type: 'reviewed' } };
const CHANGED = { type: 'failure', status: 409, data: { type: 'changed' } };

function draft(questionId: string, change: Partial<AiDraftGroup> = {}): AiDraftGroup {
  return {
    questionId,
    version: `version-of-${questionId}`,
    name: { en: `Question ${questionId}` },
    locale: 'fi',
    kind: 'terms',
    items: [{ heading: 'Heading', lines: ['Line'] }],
    ...change
  };
}

let teardown: Array<() => void> = [];

beforeEach(() => {
  mocks.runCommand.mockReset().mockResolvedValue(REVIEWED);
  mocks.refreshAll.mockReset();
  mocks.track.mockReset();
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the review of the drafts, two questions' by default. Each reload of the page takes the first draft away. */
function render(drafts: Array<AiDraftGroup> = [draft('q1'), draft('q2')]): HTMLElement {
  const props = $state({ drafts });
  mocks.refreshAll.mockImplementation(async () => {
    props.drafts = props.drafts.slice(1);
  });
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(AiDraftReview, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/** Focus and press the first draft's Approve button. */
function approve(target: HTMLElement): void {
  const button = target.querySelector<HTMLButtonElement>('[data-testid="admin-ai-draft-approve"]')!;
  button.focus();
  button.click();
  flushSync();
}

function statusOf(target: HTMLElement): string {
  return target.querySelector('[data-testid="admin-ai-drafts-status"]')!.textContent!.trim();
}

describe('AiDraftReview', () => {
  it('reviews the drafts at the version shown and moves the focus to the heading when they leave the page', async () => {
    const target = render();
    approve(target);
    await vi.waitFor(() => expect(document.activeElement).toBe(target.querySelector('h2')));
    expect(mocks.runCommand).toHaveBeenCalledWith('reviewAiDrafts', {
      questionId: 'q1',
      language: 'fi',
      kind: 'terms',
      expectedVersion: 'version-of-q1',
      decision: 'approve'
    });
    expect(target.querySelectorAll('[data-testid="admin-ai-draft"]')).toHaveLength(1);
    expect(statusOf(target)).toContain('adminApp.languageFeatures.review.approved');
    expect(mocks.track).toHaveBeenCalledExactlyOnceWith('adminAiDrafts_reviewed', {
      decision: 'approve',
      kind: 'terms'
    });
    await expectNoAxeViolations(target);
  });

  it('names each button by its question and describes it by the kind, language and time of its drafts', () => {
    const target = render([
      draft('q1', { generatedAt: '2026-01-01T00:00:00.000Z', model: 'm' }),
      draft('q1', { kind: 'infoSections', generatedAt: '2026-01-01T00:00:00.000Z' }),
      draft('q2', { name: null })
    ]);
    const cards = [...target.querySelectorAll('[data-testid="admin-ai-draft"]')];
    const described = cards.map((card) => {
      const button = card.querySelector('[data-testid="admin-ai-draft-discard"]')!;
      const description = target.ownerDocument.getElementById(button.getAttribute('aria-describedby')!)!;
      return [button.getAttribute('aria-label'), description.textContent];
    });
    expect(described[0][0]).toBe('adminApp.languageFeatures.review.discardNamed {"name":"Question q1"}');
    expect(described[0][1]).toContain('adminApp.languageFeatures.review.kind.terms');
    expect(described[0][1]).toContain('adminApp.languageFeatures.review.generated {');
    expect(described[1][1]).toContain('adminApp.languageFeatures.review.kind.infoSections');
    expect(described[1][1]).toContain('adminApp.languageFeatures.review.generatedAt {');
    expect(described[2][0]).toBe(
      'adminApp.languageFeatures.review.discardNamed {"name":"adminApp.questions.question.untitled"}'
    );
    expect(cards[2].querySelector('h3')!.textContent).toBe('adminApp.questions.question.untitled');
    expect(new Set(cards.map((card) => card.querySelector('p')!.id)).size).toBe(3);
  });

  it('titles a group of arguments as the Voter App does, with the choice in the language of the drafts', () => {
    const target = render([
      draft('q1', {
        kind: 'arguments',
        items: [
          { argumentType: 'categoricalPros', option: { fi: 'Kyllä', en: 'Yes' }, lines: ['For'] },
          { argumentType: 'likertCons', lines: ['Against'] },
          { heading: 'other', lines: ['Unknown'] }
        ]
      })
    ]);
    const headings = [...target.querySelectorAll('h4')];
    expect(headings.map((heading) => heading.textContent)).toEqual([
      'questions.arguments.proCategory {"option":"Kyllä"}',
      'questions.arguments.con {"option":""}',
      'other'
    ]);
    expect(headings.map((heading) => heading.getAttribute('lang'))).toEqual(['en', 'en', null]);
  });

  it('empties the status between two approvals', async () => {
    const target = render();
    approve(target);
    await vi.waitFor(() => expect(statusOf(target)).toContain('adminApp.languageFeatures.review.approved'));
    const { promise, resolve: answer } = Promise.withResolvers<unknown>();
    mocks.runCommand.mockReturnValueOnce(promise);
    approve(target);
    expect(statusOf(target)).toBe('');
    answer(REVIEWED);
    await vi.waitFor(() => expect(statusOf(target)).toContain('adminApp.languageFeatures.review.approved'));
  });

  it('loads the current drafts and says so when they have changed', async () => {
    mocks.runCommand.mockResolvedValue(CHANGED);
    const target = render();
    approve(target);
    await vi.waitFor(() => expect(statusOf(target)).toContain('adminApp.languageFeatures.review.changed'));
    expect(mocks.refreshAll).toHaveBeenCalledOnce();
  });

  it('keeps the drafts and the focus when the review fails', async () => {
    mocks.runCommand.mockResolvedValue({ type: 'failure', status: 500, data: { type: 'error' } });
    const target = render();
    approve(target);
    await vi.waitFor(() => expect(statusOf(target)).toContain('adminApp.languageFeatures.review.failed'));
    expect(mocks.refreshAll).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
    expect(document.activeElement?.getAttribute('data-testid')).toBe('admin-ai-draft-approve');
  });
});
