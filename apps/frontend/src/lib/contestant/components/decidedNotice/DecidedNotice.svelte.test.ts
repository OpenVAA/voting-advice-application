/**
 * `DecidedNotice`, mounted for real against a fake component context whose `t` returns its key: the sentence, the reason as text, Dismiss and its states, and the failure region rendered before a failure.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DecidedNoticeProps } from './DecidedNotice.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { DecidedNotice } = await import('.');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

const PREFIX = 'notice';

function render(props: Partial<DecidedNoticeProps> = {}) {
  const onDismiss = vi.fn();
  const target = document.createElement('div');
  document.body.appendChild(target);
  let current = $state<Partial<DecidedNoticeProps>>(props);
  const component = mount(DecidedNotice, {
    target,
    props: {
      get message() {
        return current.message ?? 'Decided.';
      },
      get reason() {
        return current.reason;
      },
      reasonLabel: 'Reason',
      dismissText: 'Dismiss',
      get canDismiss() {
        return current.canDismiss ?? true;
      },
      get dismissing() {
        return current.dismissing ?? false;
      },
      get loading() {
        return current.loading ?? false;
      },
      onDismiss,
      get failure() {
        return current.failure;
      },
      testIdPrefix: PREFIX,
      class: 'bg-base-200',
      'data-testid': 'decided-notice'
    }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return {
    target,
    onDismiss,
    update(next: Partial<DecidedNoticeProps>) {
      current = { ...current, ...next };
      flushSync();
    }
  };
}

function query(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

describe('DecidedNotice', () => {
  it('shows the sentence and the reason as text, wrapping anywhere, in a card with the caller’s class', () => {
    const { target } = render({ message: 'Not accepted.', reason: '<b>No</b>\nsuch party' });

    const card = query(target, 'decided-notice')!;
    expect(card.classList).toContain('bg-base-200');
    expect(card.classList).toContain('rounded-md');
    expect(card.querySelector('p')!.textContent).toBe('Not accepted.');
    expect(card.querySelector('dt')!.textContent).toBe('Reason');
    const reason = query(card, `${PREFIX}-reason`)!;
    expect(reason.textContent).toBe('<b>No</b>\nsuch party');
    expect(reason.querySelector('b')).toBeNull();
    expect(reason.classList).toContain('wrap-anywhere');
    expect(reason.classList).toContain('whitespace-pre-line');
  });

  it('shows no reason list without a reason', () => {
    const { target } = render({ reason: null });

    expect(target.querySelector('dl')).toBeNull();
  });

  it('calls onDismiss on a press of Dismiss', () => {
    const { target, onDismiss } = render();

    query(target, `${PREFIX}-dismiss`)!.click();

    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('renders no Dismiss when the user may not dismiss', () => {
    const { target } = render({ canDismiss: false });

    expect(query(target, `${PREFIX}-dismiss`)).toBeNull();
  });

  it('disables Dismiss while any dismissal runs', () => {
    const { target } = render({ dismissing: true });

    expect((query(target, `${PREFIX}-dismiss`) as HTMLButtonElement).disabled).toBe(true);
  });

  it('says a failure in the assertive region rendered before it', () => {
    const { target, update } = render();
    const region = target.querySelector('[aria-live="assertive"]');
    expect(region).not.toBeNull();
    expect(region!.childElementCount).toBe(0);

    update({ failure: 'Could not dismiss.' });

    const failure = query(target, `${PREFIX}-dismiss-failed`)!;
    expect(failure.parentElement).toBe(region);
    expect(failure.textContent).toContain('Could not dismiss.');
  });
});
