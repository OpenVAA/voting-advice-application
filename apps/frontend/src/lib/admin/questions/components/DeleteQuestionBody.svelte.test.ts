/**
 * `DeleteQuestionBody.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the consequence with the answer counts and their total, the counts-unknown sentence under the given id, the offer to unpublish with its button for a published question, the already-draft sentence for a draft, the offer without a button when the caller places it elsewhere, the button disabled while pending, and no axe violation.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { DeleteQuestionBodyProps } from './DeleteQuestionBody.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false })
}));

const { DeleteQuestionBody } = await import('./index');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: Partial<DeleteQuestionBodyProps> = {}): HTMLElement {
  const target = document.createElement('div');
  document.body.append(target);
  const component = mount(DeleteQuestionBody, {
    target,
    props: {
      counts: { candidates: 0, organizations: 0 },
      isDraft: true,
      reasonId: 'q1-counts-unknown',
      onUnpublishInstead: () => undefined,
      ...props
    }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

const D = 'adminApp.questions.delete';
const UNPUBLISH_TEST_ID = '[data-testid="admin-questions-delete-unpublish-instead"]';

describe('DeleteQuestionBody', () => {
  it('says no one has answered a question with no answers, and that a draft is already hidden', async () => {
    const target = render({ counts: { candidates: 0, organizations: 0 }, isDraft: true });
    const paragraphs = [...target.querySelectorAll('p')].map((p) => p.textContent?.trim());
    expect(paragraphs).toEqual([
      `${D}.questionAnswers${JSON.stringify({ total: 0, candidates: 0, parties: 0 })}`,
      `${D}.alreadyDraft`
    ]);
    expect(target.querySelector('button')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('names the total and the candidate and party answers, and offers Unpublish instead for a published question', async () => {
    const onUnpublishInstead = vi.fn();
    const target = render({ counts: { candidates: 3, organizations: 1 }, isDraft: false, onUnpublishInstead });
    const paragraphs = [...target.querySelectorAll('p')].map((p) => p.textContent?.trim());
    expect(paragraphs).toEqual([
      `${D}.questionAnswers${JSON.stringify({ total: 4, candidates: 3, parties: 1 })}`,
      `${D}.unpublishOffer`
    ]);
    const button = target.querySelector<HTMLButtonElement>(UNPUBLISH_TEST_ID);
    expect(button).not.toBeNull();
    expect(button?.textContent?.trim()).toBe(`${D}.unpublishInstead`);
    button?.click();
    expect(onUnpublishInstead).toHaveBeenCalledTimes(1);
    await expectNoAxeViolations(target);
  });

  it('says the counts could not be read, under the given id, when they are unknown', async () => {
    const target = render({ counts: null, isDraft: true });
    const reason = target.querySelector<HTMLElement>('#q1-counts-unknown');
    expect(reason?.textContent?.trim()).toBe(`${D}.questionCountsUnknown`);
    expect(target.textContent).not.toContain(`${D}.questionAnswers`);
    await expectNoAxeViolations(target);
  });

  it('with unknown counts, still offers Unpublish instead for a published question', async () => {
    const target = render({ counts: null, isDraft: false });
    expect(target.querySelector('#q1-counts-unknown')).not.toBeNull();
    expect(target.textContent).toContain(`${D}.unpublishOffer`);
    expect(target.querySelector(UNPUBLISH_TEST_ID)).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it('renders the offer without its button when showUnpublishButton is false', () => {
    const target = render({ counts: null, isDraft: false, showUnpublishButton: false });
    expect(target.textContent).toContain(`${D}.unpublishOffer`);
    expect(target.querySelector(UNPUBLISH_TEST_ID)).toBeNull();
    expect(target.querySelector('button')).toBeNull();
  });

  it('disables Unpublish instead while pending', () => {
    const onUnpublishInstead = vi.fn();
    const target = render({ isDraft: false, pending: true, onUnpublishInstead });
    const button = target.querySelector<HTMLButtonElement>(UNPUBLISH_TEST_ID);
    expect(button?.disabled).toBe(true);
    button?.click();
    expect(onUnpublishInstead).not.toHaveBeenCalled();
  });
});
