/**
 * The nomination dialog and an alliance's nominations on its page: what must be filled before anything is posted, the refusals in words, and a remove that others' nominations block.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { NominationPanelElement } from '@openvaa/app-shared';
import type { NominationChoices } from '../nominationDraft';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}
const mocks = vi.hoisted(() => ({ postAction: vi.fn(), refreshAll: vi.fn(async () => undefined) }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en' }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, locale: 'en' }) }));
vi.mock('#lib/admin/utils/postAction.ts', () => ({ postAction: mocks.postAction }));
vi.mock('$app/navigation', () => ({ refreshAll: mocks.refreshAll }));
vi.mock('$app/forms', () => ({ enhance: () => ({ destroy: () => undefined }) }));

const { EntityNominations } = await import('./index');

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
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  mocks.postAction.mockReset();
  mocks.refreshAll.mockClear();
});

function render(nominations: Array<NominationPanelElement>, mayEdit = true, choices = CHOICES): void {
  component = mount(EntityNominations, {
    target: document.body,
    props: {
      data: { nominations, choices, mayEdit, mayConfirm: true },
      type: 'alliance',
      name: 'Trees',
      confirmed: true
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
    expect(mocks.postAction).not.toHaveBeenCalled();
    expect(byTestId('admin-nomination-parent')).toBeNull();
  });

  it('saves a stored one over its version, reads the page again and says so', async () => {
    render([STORED]);
    await press('admin-nomination-edit');
    mocks.postAction.mockResolvedValueOnce({ type: 'failure', data: { reason: 'shape' } });
    await press('admin-nomination-save');
    await vi.waitFor(() => expect(document.body.textContent).toContain('adminApp.nominations.refusals.shape'));
    mocks.postAction.mockResolvedValueOnce({ type: 'success', data: { type: 'saved', parentsCreated: 0 } });
    await press('admin-nomination-save');
    await vi.waitFor(() =>
      expect(byTestId('admin-nominations-status')?.textContent).toContain('adminApp.nominations.saved')
    );
    expect(mocks.postAction).toHaveBeenLastCalledWith(
      'saveNomination',
      expect.objectContaining({ nominationId: 'n1', version: 'v1' })
    );
    expect(mocks.refreshAll).toHaveBeenCalledOnce();
  });

  it('removes one, and not while others are listed under it', async () => {
    render([STORED]);
    await press('admin-nomination-remove');
    expect(byTestId('admin-nomination-listed')).toBeNull();
    unmount(component!);
    document.body.replaceChildren();
    render([{ ...STORED, listed_under: 2 }]);
    await press('admin-nomination-remove');
    expect(byTestId('admin-nomination-listed')!.textContent).toContain('"count":2');
  });

  it('are for a round that is asked for only in an election with several', async () => {
    render([STORED]);
    await press('admin-nomination-edit');
    expect(byTestId('admin-nomination-round')).toBeNull();
    unmount(component!);
    document.body.replaceChildren();
    const [election] = CHOICES.elections;
    render([{ ...STORED, election_round: 2 }], true, {
      ...CHOICES,
      elections: [{ ...election, round: 2, multipleRounds: true }]
    });
    expect(byTestId('admin-nomination-row-round')!.textContent).toBe('2');
    await press('admin-nomination-edit');
    const round = byTestId<HTMLInputElement>('admin-nomination-round')!;
    expect(round.value).toBe('2');
    round.value = '0';
    round.dispatchEvent(new Event('input', { bubbles: true }));
    await press('admin-nomination-save');
    await vi.waitFor(() => expect(document.body.textContent).toContain('adminApp.nominations.errors.round'));
    expect(mocks.postAction).not.toHaveBeenCalled();
    expect(round.getAttribute('aria-invalid')).toBe('true');
    round.value = '3';
    round.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(round.getAttribute('aria-invalid')).not.toBe('true'));
  });

  it('are only shown to a caller who may not edit them', () => {
    render([STORED], false);
    for (const id of ['add', 'edit', 'remove']) expect(byTestId(`admin-nomination-${id}`)).toBeNull();
  });
});
