/**
 * The nomination dialog and an alliance's nominations on its page: what must be filled before anything is posted, the refusals in words, and a remove that others' nominations block.
 */
import { ENTITY_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { chooseAction, mockLayout } from '#lib/admin/components/popup/popup.testUtils.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import { draftOf } from '../nominationDraft';
import type { NominationPanelElement } from '@openvaa/app-shared';
import type { NominationChoices, NominationDraft } from '../nominationDraft';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}
const mocks = vi.hoisted(() => ({ runCommand: vi.fn(), refreshAll: vi.fn(async () => undefined) }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en' }) }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ commands: fakeAdminCommands(mocks.runCommand), t, locale: 'en' })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, locale: 'en' }) }));
vi.mock('$app/navigation', () => ({ refreshAll: mocks.refreshAll }));
vi.mock('$app/forms', () => ({ enhance: () => ({ destroy: () => undefined }) }));

const { EntityNominations, NominationFields } = await import('./index');
const { ALLIANCES } = await import('#lib/admin/entities/entities.ts');

const CHOICES: NominationChoices = {
  elections: [
    {
      id: 'e1',
      name: { en: 'Council' },
      shape: 'organization_list',
      constituencies: ['c1', 'c2'],
      round: 1,
      multipleRounds: false
    }
  ],
  constituencies: { c1: { en: 'North' }, c2: { en: 'South' } },
  parents: []
};
const STORED = {
  id: 'n1',
  updated_at: 'v1',
  election_id: 'e1',
  election_name: { en: 'Council' },
  constituency_id: 'c1',
  constituency_name: { en: 'North' },
  election_round: 1,
  election_symbol: null,
  confirmed: false,
  parent: null,
  parent_status: 'none',
  listed_under: 0
} as unknown as NominationPanelElement;

let restoreDialogs: () => void;
let component: ReturnType<typeof mount> | undefined;
beforeAll(() => {
  mockLayout();
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  mocks.runCommand.mockReset();
  mocks.refreshAll.mockClear();
});

function render(
  nominations: Array<NominationPanelElement>,
  mayEdit = true,
  choices: NominationChoices | null = CHOICES,
  mayConfirm = true
): void {
  component = mount(EntityNominations, {
    target: document.body,
    props: {
      data: { nominations, choices, mayEdit, mayConfirm },
      collection: ALLIANCES,
      row: { id: 'a1', external_id: 'a-1', updated_at: 'v0', name: { en: 'Trees' }, confirmed: true }
    }
  });
  flushSync();
}
function byTestId<TElement extends HTMLElement = HTMLElement>(testId: string): TElement | null {
  return document.querySelector<TElement>(`[data-testid="${testId}"]`);
}
async function press(testId: string): Promise<void> {
  byTestId<HTMLButtonElement>(testId)!.click();
  await vi.waitFor(() => flushSync());
}

/** Choose an action in the menu of the first nomination. */
function choose(testId: string): Promise<void> {
  return chooseAction(byTestId('admin-contestant-nomination-actions')!, testId);
}

/** Press the confirm button of the remove dialog. */
function confirmRemove(): void {
  const buttons = [...byTestId('admin-nomination-remove-dialog')!.querySelectorAll('button')];
  buttons.find((button) => button.textContent?.trim() === 'adminApp.nominations.remove')!.click();
}

describe("an alliance's nominations", () => {
  it('posts nothing before the election and the constituency are chosen', async () => {
    render([]);
    await press('admin-nomination-add');
    await expectNoAxeViolations(document.body);
    await press('admin-nomination-save');
    await vi.waitFor(() => expect(document.body.textContent).toContain('adminApp.nominations.errors.election'));
    const election = byTestId<HTMLSelectElement>('admin-nomination-election')!;
    election.value = 'e1';
    election.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    await press('admin-nomination-save');
    await vi.waitFor(() => expect(document.body.textContent).toContain('adminApp.nominations.errors.constituency'));
    expect(mocks.runCommand).not.toHaveBeenCalled();
    expect(byTestId('admin-nomination-parent')).toBeNull();
  });

  it('saves a stored one over its version, reads the page again and says so', async () => {
    render([STORED]);
    await choose('admin-nomination-edit');
    mocks.runCommand.mockResolvedValueOnce({ type: 'failure', data: { reason: 'shape' } });
    await press('admin-nomination-save');
    await vi.waitFor(() => expect(document.body.textContent).toContain('adminApp.nominations.refusals.shape'));
    mocks.runCommand.mockResolvedValueOnce({ type: 'success', data: { type: 'saved', parentsCreated: 0 } });
    await press('admin-nomination-save');
    await vi.waitFor(() =>
      expect(byTestId('admin-nominations-status')?.textContent).toContain('adminApp.nominations.saved')
    );
    expect(mocks.runCommand).toHaveBeenLastCalledWith(
      'saveNomination',
      expect.objectContaining({ stored: { id: 'n1', version: 'v1' } })
    );
    expect(mocks.refreshAll).toHaveBeenCalledOnce();
  });

  it.each([
    [0, 'adminApp.nominations.savedUnconfirmed'],
    [1, 'adminApp.nominations.savedUnconfirmedWithParents']
  ])(
    'says before and after a save by a caller who may not confirm that it takes the confirmation away, with %i parents added',
    async (parentsCreated, message) => {
      render([{ ...STORED, confirmed: true }], true, CHOICES, false);
      await choose('admin-nomination-edit');
      expect(byTestId('admin-nomination-unconfirms')!.textContent).toBe('adminApp.nominations.editUnconfirms');
      mocks.runCommand.mockResolvedValueOnce({ type: 'success', data: { type: 'saved', parentsCreated } });
      await press('admin-nomination-save');
      await vi.waitFor(() => expect(byTestId('admin-nominations-status')?.textContent).toContain(message));
    }
  );

  it.each([
    ['an unconfirmed one', STORED, false],
    ['a caller who may confirm', { ...STORED, confirmed: true }, true]
  ])('says nothing of a lost confirmation for %s', async (_, nomination, mayConfirm) => {
    render([nomination], true, CHOICES, mayConfirm);
    await choose('admin-nomination-edit');
    expect(byTestId('admin-nomination-unconfirms')).toBeNull();
  });

  /** Mount the fields of a nomination to be confirmed under a party, editing `stored`. */
  function renderFields(draft: Partial<NominationDraft>, stored?: NominationPanelElement): { draft: NominationDraft } {
    const state = $state({ draft: { ...draftOf(stored ?? STORED), ...draft } });
    component = mount(NominationFields, {
      target: document.body,
      props: {
        choices: CHOICES,
        type: ENTITY_TYPE.Candidate,
        get draft() {
          return state.draft;
        },
        set draft(value) {
          state.draft = value;
        },
        stored,
        mayConfirm: true,
        id: 'fields',
        testId: 'fields'
      }
    });
    flushSync();
    return state;
  }

  it('offers to confirm what a nomination is under, while that is not known to be confirmed', () => {
    const state = renderFields({ parent: 'organization:p1', confirmed: true });
    const box = byTestId<HTMLInputElement>('fields-confirm-parents')!;
    expect(box.checked).toBe(false);
    box.click();
    flushSync();
    expect(state.draft.confirmParents).toBe(true);
    byTestId<HTMLInputElement>('fields-confirmed')!.click();
    flushSync();
    expect(byTestId('fields-confirm-parents')).toBeNull();
  });

  it('says how many lose their confirmation when it is taken from what they are under', () => {
    renderFields({ confirmed: false }, { ...STORED, confirmed: true, confirmed_under: 3 });
    expect(byTestId('fields-also-unconfirms')!.textContent).toContain('adminApp.nominations.alsoUnconfirms{"count":3}');
  });

  it('removes one, and not while others are listed under it', async () => {
    render([STORED]);
    await choose('admin-nomination-remove');
    expect(byTestId('admin-nomination-listed')).toBeNull();
    expect(byTestId('admin-nomination-remove-dialog')!.textContent).toContain('"contestant":"Trees"');
    mocks.runCommand.mockResolvedValueOnce({ type: 'success', data: { type: 'deleted' } });
    confirmRemove();
    await vi.waitFor(() =>
      expect(byTestId('admin-nominations-status')?.textContent).toContain('adminApp.nominations.removed')
    );
    expect(mocks.runCommand).toHaveBeenCalledExactlyOnceWith('deleteNomination', { id: 'n1', version: 'v1' });
    expect(mocks.refreshAll).toHaveBeenCalledOnce();

    unmount(component!);
    document.body.replaceChildren();
    mocks.refreshAll.mockClear();
    render([{ ...STORED, listed_under: 2 }]);
    await choose('admin-nomination-remove');
    expect(byTestId('admin-nomination-listed')!.textContent).toContain('"count":2');
    mocks.runCommand.mockResolvedValueOnce({ type: 'failure', data: { reason: 'listed' } });
    confirmRemove();
    await vi.waitFor(() =>
      expect(byTestId('admin-nomination-remove-dialog')!.textContent).toContain('adminApp.nominations.refusals.listed')
    );
    expect(mocks.refreshAll).not.toHaveBeenCalled();
  });

  it('say that they cannot be changed now when what they are made of could not be read', () => {
    render([STORED], true, null);
    expect(byTestId('admin-nomination-choices-failed')!.textContent).toContain('adminApp.nominations.choicesFailed');
    expect(byTestId('admin-nomination-add')).toBeNull();
  });

  it('are for a round that is asked for only in an election with several', async () => {
    render([STORED]);
    await choose('admin-nomination-edit');
    expect(byTestId('admin-nomination-round')).toBeNull();
    unmount(component!);
    document.body.replaceChildren();
    const [election] = CHOICES.elections;
    render([{ ...STORED, election_round: 2 }], true, {
      ...CHOICES,
      elections: [{ ...election, round: 2, multipleRounds: true }]
    });
    expect(byTestId('admin-nomination-row-round')!.textContent).toBe('2');
    await choose('admin-nomination-edit');
    const round = byTestId<HTMLInputElement>('admin-nomination-round')!;
    expect(round.value).toBe('2');
    round.value = '0';
    round.dispatchEvent(new Event('input', { bubbles: true }));
    await press('admin-nomination-save');
    await vi.waitFor(() => expect(document.body.textContent).toContain('adminApp.nominations.errors.round'));
    expect(mocks.runCommand).not.toHaveBeenCalled();
    expect(round.getAttribute('aria-invalid')).toBe('true');
    round.value = '3';
    round.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(round.getAttribute('aria-invalid')).not.toBe('true'));
  });

  it('are only shown to a caller who may not edit them', () => {
    render([STORED], false);
    for (const id of ['add', 'edit', 'remove']) expect(byTestId(`admin-nomination-${id}`)).toBeNull();
    expect(byTestId('admin-nomination-choices-failed')).toBeNull();
  });
});
