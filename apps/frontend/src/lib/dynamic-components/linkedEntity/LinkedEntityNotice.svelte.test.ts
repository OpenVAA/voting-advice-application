/**
 * `LinkedEntityNotice` against a fake voter context: what it says for each case, what it offers, and what taking or leaving the offer does.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { NominationPlace } from '#lib/api/base/dataTypes.ts';
import type { VoterContext } from '#lib/contexts/voter/index.ts';

const ENTITY = { type: 'candidate', id: 'c-1' } as const;
const NAMES: Record<string, string> = { south: 'Uusimaa South', north: 'Uusimaa North' };
const PLACE: NominationPlace = { nominationId: 'n1', electionId: 'e2', constituencyId: 'south' };

const read = { places: [] as Array<NominationPlace>, name: 'Ada Lovelace' as string | undefined };
const dismissed = new Set<string>();
const chooseSelection = vi.fn();
const onChosen = vi.fn();
const onLeave = vi.fn();

const voterContext = {
  t: (key: string, params?: object) => (params ? `${key}:${JSON.stringify(params)}` : key),
  chooseSelection,
  chosenSelection: { electionId: ['e1'], constituencyId: ['north'] },
  selectedConstituencies: [{ id: 'north', name: NAMES.north }],
  dataRoot: {
    getConstituency: (id: string) => {
      if (!NAMES[id]) throw new Error('unknown');
      return { name: NAMES[id] };
    }
  },
  flow: {
    readLinked: async () => read,
    linkedNoticeDismissed: ({ id }: { id: string }) => dismissed.has(id),
    dismissLinkedNotice: ({ id }: { id: string }) => void dismissed.add(id)
  }
} as unknown as VoterContext;

vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => voterContext }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { LinkedEntityNotice } = await import('.');

let teardown: Array<() => void> = [];

beforeEach(() => {
  Object.assign(read, { places: [PLACE], name: 'Ada Lovelace' });
  dismissed.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

async function render(at: 'results' | 'step'): Promise<HTMLElement> {
  teardown.push(polyfillDialogs());
  const target = document.body.appendChild(document.createElement('div'));
  const instance = mount(LinkedEntityNotice, { target, props: { entity: ENTITY, at, onChosen, onLeave } });
  teardown.push(() => {
    unmount(instance);
    target.remove();
  });
  await vi.waitFor(() => {
    flushSync();
    expect(read.places.length === 0 && at === 'step' ? true : !!notice(target)?.open).toBe(true);
  });
  return target;
}

function notice(target: ParentNode): HTMLDialogElement | null {
  return target.querySelector<HTMLDialogElement>('[data-testid="voter-linked-entity-notice"]');
}

function buttons(target: ParentNode, id: 'choose' | 'leave'): Array<HTMLElement> {
  return [...target.querySelectorAll<HTMLElement>(`[data-testid="voter-linked-entity-${id}"]`)];
}

describe('LinkedEntityNotice', () => {
  it('says at the results where the candidate is nominated, and offers that constituency or staying', async () => {
    const target = await render('results');
    expect(notice(target)!.textContent).toContain('results.linkedEntity.elsewhereTitle');
    expect(notice(target)!.textContent).toContain(
      'results.linkedEntity.elsewhere:{"name":"Ada Lovelace","current":"Uusimaa North","place":"Uusimaa South"}'
    );
    expect(buttons(target, 'choose').map((b) => b.textContent?.trim())).toEqual([
      'results.linkedEntity.switchTo:{"place":"Uusimaa South"}'
    ]);
    expect(buttons(target, 'leave')[0].textContent).toContain('results.linkedEntity.stay:{"current":"Uusimaa North"}');
    await expectNoAxeViolations(target);
  });

  it('keeps the chosen elections, adds the place and tells the page when the offer is taken', async () => {
    const target = await render('results');
    buttons(target, 'choose')[0].click();
    await vi.waitFor(() => expect(onChosen).toHaveBeenCalledOnce());
    expect(chooseSelection).toHaveBeenCalledExactlyOnceWith({ electionId: ['e1', 'e2'], constituencyId: ['south'] });
    flushSync();
    expect(notice(target)).toBeNull();
  });

  it('stays closed for the same candidate once it is left', async () => {
    const target = await render('results');
    buttons(target, 'leave')[0].click();
    flushSync();
    expect(onLeave).toHaveBeenCalledOnce();
    expect(chooseSelection).not.toHaveBeenCalled();
    expect(notice(target)).toBeNull();
  });

  it('says that a candidate nominated nowhere was not found, and offers no constituency', async () => {
    read.places = [];
    const target = await render('results');
    expect(notice(target)!.textContent).toContain('results.linkedEntity.missingTitle');
    expect(buttons(target, 'choose')).toEqual([]);
    expect(buttons(target, 'leave')[0].textContent).toContain('results.linkedEntity.backToResults');
  });

  it("offers the link's constituency at a selection step, and the name the project gives when none is read", async () => {
    read.name = undefined;
    const target = await render('step');
    expect(notice(target)!.textContent).toContain('results.linkedEntity.suggestTitle');
    expect(notice(target)!.textContent).toContain('"name":"results.linkedEntity.fallbackName"');
    expect(buttons(target, 'choose')[0].textContent).toContain('results.linkedEntity.choose:{"place":"Uusimaa South"}');
    expect(buttons(target, 'leave')[0].textContent).toContain('results.linkedEntity.chooseOther');
  });

  it('shows nothing at a selection step for a candidate nominated nowhere', async () => {
    read.places = [];
    const target = await render('step');
    expect(notice(target)).toBeNull();
  });
});
