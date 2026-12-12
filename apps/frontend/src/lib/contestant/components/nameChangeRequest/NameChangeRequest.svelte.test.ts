/**
 * `NameChangeRequest.svelte`, mounted for real with the real `EntityProfileFields` and `Modal` below it, against a fake app context whose `t` returns its key with its parameters and whose data root formats a candidate's name as `Last, First`, and a fake notices state: which name state offers a request, what the dialog sends and shows for each answer, the pending request, the decided notices and their dismissal, act-as, and the `nameChange_requested` event.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import type { EntityNotice, EntityNotices } from '@openvaa/app-shared';
import type { RequestNameChangeResult } from '#lib/api/base/dataWriter.type.ts';
import type { EntityNoticesState } from '#lib/contestant/utils/entityNotices.svelte.ts';
import type { EntityProfileFieldValues } from '#lib/dynamic-components/entityProfileFields/index.ts';
import type { NameChangeRequestProps } from './NameChangeRequest.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const { track } = vi.hoisted(() => ({ track: vi.fn() }));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    track,
    get locale() {
      return 'en';
    },
    get dataRoot() {
      return {
        formatCandidateName: ({ object }: { object: { firstName: string; lastName: string } }) =>
          `${object.lastName}, ${object.firstName}`
      };
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t,
    locale: 'en',
    locales: ['en', 'fi', 'sv'],
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

vi.mock('#lib/i18n/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDefaultLocale: () => 'en'
}));

const { NameChangeRequest } = await import('./index');

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  track.mockClear();
});

const CANDIDATE_NAMES: EntityProfileFieldValues = { text: { firstName: 'Ada', lastName: 'Alpha' }, byLocale: {} };
const PARTY_NAMES: EntityProfileFieldValues = {
  text: {},
  byLocale: { name: { en: 'Example Party' }, shortName: { en: 'EP' } }
};

const REJECTED: EntityNotice = {
  kind: 'name',
  id: 'notice-1',
  status: 'rejected',
  nomination_id: null,
  details: { first_name: 'Ada', last_name: 'King' },
  reason: '<b>Not</b> a legal name',
  decided_at: '2026-12-01T10:00:00Z'
};
const APPROVED: EntityNotice = { ...REJECTED, id: 'notice-2', status: 'approved', reason: null };
const PARENT: EntityNotice = {
  kind: 'parent',
  id: 'notice-3',
  status: 'rejected',
  nomination_id: 'nom-1',
  details: { requested: 'Party' },
  reason: null,
  decided_at: '2026-12-01T10:00:00Z'
};

/** A notices state whose members are reactive, as `createEntityNotices`'s are, with spies for its calls. */
function fakeNotices(initial: EntityNotices | undefined) {
  let current = $state(initial);
  let failed = $state<'load' | 'dismiss' | undefined>();
  const state = {
    get current() {
      return current;
    },
    get failed() {
      return failed;
    },
    dismissing: undefined,
    load: vi.fn(async () => undefined),
    dismiss: vi.fn(async (_id: string) => true)
  } satisfies EntityNoticesState;
  return {
    state,
    set(next: EntityNotices | undefined) {
      current = next;
    },
    fail(next: 'load' | 'dismiss' | undefined) {
      failed = next;
    }
  };
}

function render(props: Partial<NameChangeRequestProps> & { notices: EntityNoticesState }) {
  const requestNameChange = vi.fn(async (): Promise<RequestNameChangeResult> => ({
    type: 'success',
    id: 'r1',
    version: 'v1'
  }));
  const onStale = vi.fn();
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(NameChangeRequest, {
    target,
    props: {
      type: 'candidate',
      currentNames: CANDIDATE_NAMES,
      nameState: 'locked-confirmed',
      editingLocked: false,
      requestNameChange,
      onStale,
      ...props
    }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { target, requestNameChange, onStale };
}

function query(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

function one(root: ParentNode, testId: string): HTMLElement {
  const element = query(root, testId);
  if (!element) throw new Error(`No element has the test id ${testId}`);
  return element;
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    flushSync();
    await tick();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

function commit(field: HTMLInputElement, value: string): void {
  field.value = value;
  field.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

function dialogOf(target: HTMLElement): HTMLDialogElement {
  return one(target, 'profile-name-request-dialog') as HTMLDialogElement;
}

function submitOf(target: HTMLElement): HTMLButtonElement {
  return one(target, 'profile-name-request-submit') as HTMLButtonElement;
}

async function openDialog(target: HTMLElement): Promise<HTMLDialogElement> {
  one(target, 'profile-name-request-open').click();
  await settle();
  const dialog = dialogOf(target);
  expect(dialog.hasAttribute('open')).toBe(true);
  return dialog;
}

const NO_NOTICES: EntityNotices = { pending: null, notices: [] };

describe('NameChangeRequest — what a name state offers', () => {
  it('offers a request for a confirmed entity', () => {
    const { target } = render({ notices: fakeNotices(NO_NOTICES).state });

    expect(one(target, 'profile-name-request-open').textContent).toContain('contestantApp.basicInfo.nameRequest.open');
  });

  it.each(['editable', 'locked-answers', 'locked-act-as'] as const)('offers none in %s', (nameState) => {
    const { target } = render({ nameState, notices: fakeNotices(NO_NOTICES).state });

    expect(query(target, 'profile-name-request-open')).toBeNull();
  });

  it('offers none while contestant editing is locked', () => {
    const { target } = render({ editingLocked: true, notices: fakeNotices(NO_NOTICES).state });

    expect(query(target, 'profile-name-request-open')).toBeNull();
  });
});

describe('NameChangeRequest — the dialog', () => {
  it('opens with the current names, sends the edited ones, then reads the notices again', async () => {
    const notices = fakeNotices(NO_NOTICES);
    const { target, requestNameChange } = render({ notices: notices.state });

    expect(query(target, 'name-request-profile-first-name')).toBeNull();
    const dialog = await openDialog(target);

    const firstName = one(dialog, 'name-request-profile-first-name') as HTMLInputElement;
    const lastName = one(dialog, 'name-request-profile-last-name') as HTMLInputElement;
    expect(firstName.value).toBe('Ada');
    expect(lastName.value).toBe('Alpha');
    expect(firstName.disabled).toBe(false);
    expect(submitOf(target).getAttribute('aria-disabled')).toBe('true');
    const unchangedReason = one(target, 'profile-name-request-submit-reason');
    expect(unchangedReason.textContent?.trim()).toBe('contestantApp.basicInfo.nameRequest.blocked.unchanged');
    expect(submitOf(target).getAttribute('aria-describedby')).toBe(unchangedReason.id);

    commit(lastName, '  King ');
    expect(submitOf(target).hasAttribute('aria-disabled')).toBe(false);
    expect(query(target, 'profile-name-request-submit-reason')).toBeNull();
    submitOf(target).click();
    await settle();

    expect(requestNameChange).toHaveBeenCalledWith({ first_name: 'Ada', last_name: 'King' });
    expect(notices.state.load).toHaveBeenCalled();
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(track.mock.calls).toEqual([['nameChange_requested']]);
  });

  it('sends on Enter in a field typed in and not yet committed', async () => {
    const { target, requestNameChange } = render({ notices: fakeNotices(NO_NOTICES).state });
    const dialog = await openDialog(target);
    const lastName = one(dialog, 'name-request-profile-last-name') as HTMLInputElement;

    lastName.value = 'King';
    lastName.dispatchEvent(new Event('input', { bubbles: true }));
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    lastName.dispatchEvent(enter);
    await settle();

    expect(enter.defaultPrevented).toBe(true);
    expect(requestNameChange).toHaveBeenCalledWith({ first_name: 'Ada', last_name: 'King' });
  });

  it('sends nothing on Enter while the names are unchanged', async () => {
    const { target, requestNameChange } = render({ notices: fakeNotices(NO_NOTICES).state });
    const dialog = await openDialog(target);
    const firstName = one(dialog, 'name-request-profile-first-name') as HTMLInputElement;

    firstName.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await settle();

    expect(requestNameChange).not.toHaveBeenCalled();
  });

  it('refuses to send a blank required name', async () => {
    const { target, requestNameChange } = render({ notices: fakeNotices(NO_NOTICES).state });
    const dialog = await openDialog(target);

    const firstName = one(dialog, 'name-request-profile-first-name') as HTMLInputElement;
    commit(firstName, '   ');

    expect(submitOf(target).getAttribute('aria-disabled')).toBe('true');
    expect(one(target, 'profile-name-request-submit-reason').textContent?.trim()).toBe(
      'contestantApp.basicInfo.nameRequest.blocked.nameMissing'
    );
    submitOf(target).click();
    await settle();
    expect(requestNameChange).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(firstName);
  });

  it.each([
    ['locked', 'contestantApp.basicInfo.nameRequest.refused.locked', true],
    ['notConfirmed', 'contestantApp.basicInfo.nameRequest.refused.notConfirmed', true],
    ['forbidden', 'contestantApp.basicInfo.nameRequest.refused.failure', false],
    ['failure', 'contestantApp.basicInfo.nameRequest.refused.failure', false]
  ] as const)('stays open with its values and says why on %s', async (type, key, stale) => {
    const { target, requestNameChange, onStale } = render({ notices: fakeNotices(NO_NOTICES).state });
    requestNameChange.mockResolvedValue({ type });
    const dialog = await openDialog(target);
    const lastName = one(dialog, 'name-request-profile-last-name') as HTMLInputElement;
    commit(lastName, 'King');
    const region = dialog.querySelector('form > [aria-live="assertive"]');
    expect(region).not.toBeNull();
    expect(region!.childElementCount).toBe(0);

    submitOf(target).click();
    await settle();

    expect(dialog.hasAttribute('open')).toBe(true);
    const problem = one(dialog, 'profile-name-request-problem');
    expect(problem.parentElement).toBe(region);
    expect(problem.textContent?.trim().endsWith(key)).toBe(true);
    expect((one(dialog, 'name-request-profile-last-name') as HTMLInputElement).value).toBe('King');
    expect(onStale).toHaveBeenCalledTimes(stale ? 1 : 0);
    expect(track).not.toHaveBeenCalled();
  });

  it('sends an organization’s names by locale, trimmed, with its short name', async () => {
    const { target, requestNameChange } = render({
      type: 'organization',
      currentNames: PARTY_NAMES,
      notices: fakeNotices(NO_NOTICES).state
    });
    const dialog = await openDialog(target);

    const nameField = one(dialog, 'name-request-profile-name').querySelector<HTMLInputElement>('input[type="text"]')!;
    expect(nameField.value).toBe('Example Party');
    commit(nameField, ' Renamed Party ');
    submitOf(target).click();
    await settle();

    expect(requestNameChange).toHaveBeenCalledWith({ name: { en: 'Renamed Party' }, short_name: { en: 'EP' } });
  });

  it('asks for the held short name to be cleared when its field is emptied', async () => {
    const { target, requestNameChange } = render({
      type: 'organization',
      currentNames: PARTY_NAMES,
      notices: fakeNotices(NO_NOTICES).state
    });
    const dialog = await openDialog(target);

    const shortField = one(dialog, 'name-request-profile-short-name').querySelector<HTMLInputElement>(
      'input[type="text"]'
    )!;
    expect(shortField.value).toBe('EP');
    commit(shortField, ' ');
    expect(submitOf(target).disabled).toBe(false);
    submitOf(target).click();
    await settle();

    expect(requestNameChange).toHaveBeenCalledWith({ name: { en: 'Example Party' }, short_name: null });
  });

  it('sends no short name for an organization that holds none and asks for none', async () => {
    const { target, requestNameChange } = render({
      type: 'organization',
      currentNames: { text: {}, byLocale: { name: { en: 'Example Party' } } },
      notices: fakeNotices(NO_NOTICES).state
    });
    const dialog = await openDialog(target);

    const nameField = one(dialog, 'name-request-profile-name').querySelector<HTMLInputElement>('input[type="text"]')!;
    commit(nameField, 'Renamed Party');
    submitOf(target).click();
    await settle();

    expect(requestNameChange).toHaveBeenCalledWith({ name: { en: 'Renamed Party' } });
  });
});

describe('NameChangeRequest — a pending request', () => {
  const PENDING: EntityNotices = {
    pending: { id: 'p1', updated_at: 'v1', requested: { first_name: 'Ada', last_name: 'King' } },
    notices: []
  };

  it('shows the requested names, formatted by the data root, as waiting, and opens the dialog with them to replace the request', async () => {
    const { target } = render({ notices: fakeNotices(PENDING).state });

    expect(one(target, 'profile-name-request-pending').textContent).toBe(
      'contestantApp.basicInfo.nameRequest.pending{"names":"King, Ada"}'
    );
    expect(one(target, 'profile-name-request-open').textContent).toContain(
      'contestantApp.basicInfo.nameRequest.openReplace'
    );
    const dialog = await openDialog(target);
    expect((one(dialog, 'name-request-profile-last-name') as HTMLInputElement).value).toBe('King');
    expect(dialog.textContent).toContain('contestantApp.basicInfo.nameRequest.replaceNote');
  });

  it('shows an organization’s requested name in the UI locale with its short name', () => {
    const { target } = render({
      type: 'organization',
      currentNames: PARTY_NAMES,
      notices: fakeNotices({
        pending: {
          id: 'p1',
          updated_at: 'v1',
          requested: { name: { en: 'New Party', fi: 'Uusi' }, short_name: { en: 'NP' } }
        },
        notices: []
      }).state
    });

    expect(one(target, 'profile-name-request-pending').textContent).toBe(
      t('contestantApp.basicInfo.nameRequest.pending', {
        names: t('contestantApp.basicInfo.nameRequest.nameWithShortName', { name: 'New Party', shortName: 'NP' })
      })
    );
  });

  it('puts a request that lands into the status region rendered before it', () => {
    const notices = fakeNotices(NO_NOTICES);
    const { target } = render({ notices: notices.state });
    const region = target.querySelector('[role="status"]');
    expect(region).not.toBeNull();
    expect(region!.childElementCount).toBe(0);

    notices.set(PENDING);
    flushSync();

    expect(one(target, 'profile-name-request-pending').parentElement).toBe(region);
  });
});

describe('NameChangeRequest — decided notices', () => {
  it('shows a rejection with its reason as text, an approval, and no parent notice', () => {
    const { target } = render({ notices: fakeNotices({ pending: null, notices: [REJECTED, APPROVED, PARENT] }).state });

    const shown = target.querySelectorAll('[data-testid="profile-name-request-notice"]');
    expect(shown).toHaveLength(2);
    expect(shown[0].textContent).toContain('contestantApp.basicInfo.nameRequest.rejected{"names":"King, Ada"}');
    const reason = one(shown[0], 'profile-name-request-reason');
    expect(reason.textContent).toContain('<b>Not</b> a legal name');
    expect(reason.querySelector('b')).toBeNull();
    expect(shown[1].textContent).toContain('contestantApp.basicInfo.nameRequest.approved{"names":"King, Ada"}');
    expect(query(shown[1], 'profile-name-request-reason')).toBeNull();
  });

  it('dismisses a notice through the notices state', async () => {
    const notices = fakeNotices({ pending: null, notices: [REJECTED] });
    const { target } = render({ notices: notices.state });

    one(target, 'profile-name-request-dismiss').click();
    await settle();

    expect(notices.state.dismiss).toHaveBeenCalledWith('notice-1');
  });

  it('says a dismissal failed in the live region rendered before the failure', () => {
    const notices = fakeNotices({ pending: null, notices: [REJECTED] });
    const { target } = render({ notices: notices.state });
    const region = target.firstElementChild!.querySelector(':scope > [aria-live="assertive"]');
    expect(region).not.toBeNull();
    expect(region!.childElementCount).toBe(0);

    notices.fail('dismiss');
    flushSync();

    const failure = one(target, 'profile-name-request-dismiss-failed');
    expect(failure.parentElement).toBe(region);
    expect(failure.textContent).toContain('contestantApp.basicInfo.nameRequest.dismissFailed');
  });

  it('shows the notices in every name state', () => {
    const { target } = render({
      nameState: 'editable',
      notices: fakeNotices({ pending: null, notices: [APPROVED] }).state
    });

    expect(query(target, 'profile-name-request-notice')).not.toBeNull();
  });
});

describe('NameChangeRequest — an administrator acting as the entity', () => {
  it('shows the pending request and the notices with no request and no dismissal', () => {
    const { target } = render({
      nameState: 'locked-act-as',
      notices: fakeNotices({
        pending: { id: 'p1', updated_at: 'v1', requested: { first_name: 'Ada', last_name: 'King' } },
        notices: [REJECTED]
      }).state
    });

    expect(query(target, 'profile-name-request-pending')).not.toBeNull();
    expect(query(target, 'profile-name-request-notice')).not.toBeNull();
    expect(query(target, 'profile-name-request-reason')).not.toBeNull();
    expect(query(target, 'profile-name-request-open')).toBeNull();
    expect(query(target, 'profile-name-request-dismiss')).toBeNull();
    expect(query(target, 'profile-name-request-dialog')).toBeNull();
  });
});

describe('NameChangeRequest — notices that could not be read', () => {
  it('says so and still offers a request', () => {
    const notices = fakeNotices(undefined);
    notices.fail('load');
    const { target } = render({ notices: notices.state });

    expect(one(target, 'profile-name-request-load-failed').textContent).toBe(
      'contestantApp.basicInfo.nameRequest.loadFailed'
    );
    expect(query(target, 'profile-name-request-open')).not.toBeNull();
  });
});
