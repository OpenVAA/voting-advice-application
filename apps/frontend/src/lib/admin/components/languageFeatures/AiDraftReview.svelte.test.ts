/**
 * `AiDraftReview.svelte`: what a review sends, what the page says of its result, and where the focus goes when the reviewed draft leaves the page.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { AiDraftGroup } from '#lib/server/admin/features/aiDrafts.ts';

const mocks = vi.hoisted(() => ({ runCommand: vi.fn(), refreshAll: vi.fn() }));

function t(key: string): string {
  return key;
}

vi.mock('$app/navigation', () => ({ refreshAll: mocks.refreshAll }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ t, locale: 'en', commands: fakeAdminCommands(mocks.runCommand) })
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, locale: 'en' }) }));

const AiDraftReview = (await import('./AiDraftReview.svelte')).default;

const REVIEWED = { type: 'success', data: { type: 'reviewed' } };
const CHANGED = { type: 'failure', status: 409, data: { type: 'changed' } };

function draft(questionId: string): AiDraftGroup {
  return {
    questionId,
    version: `version-of-${questionId}`,
    questionName: `Question ${questionId}`,
    locale: 'fi',
    kind: 'terms',
    items: [{ heading: 'Heading', lines: ['Line'] }]
  };
}

let teardown: Array<() => void> = [];

beforeEach(() => {
  mocks.runCommand.mockReset().mockResolvedValue(REVIEWED);
  mocks.refreshAll.mockReset();
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the review of two questions' drafts. Each reload of the page takes the first draft away. */
function render(): HTMLElement {
  const props = $state({ drafts: [draft('q1'), draft('q2')] });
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
    await expectNoAxeViolations(target);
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
    expect(document.activeElement?.getAttribute('data-testid')).toBe('admin-ai-draft-approve');
  });
});
