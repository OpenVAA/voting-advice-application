/**
 * `ResultsPreview`, mounted against a fake voter context, through every state of its open-state table: off, closed, opened before the threshold, open with chips (with and without the score), open and empty, the auto-open that waits for the next question, and the voter's own choice. It also checks the chips' order, accessible names and markup, that a closed strip reads no matches, that nothing in it is a live region, that a re-rank keeps each chip's node, axe in each state, and the four tracking events with their once-per-document latches.
 *
 * The fake context's members are getters over one `$state` box, as the real accessors are. Messages are their keys, followed by their parameters in parentheses. jsdom has no layout or Web Animations, so each list item reports a box from its position in the list and `Element.prototype.animate` is stubbed.
 */

import { OBJECT_TYPE } from '@openvaa/data';
import { Match } from '@openvaa/matching';
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { ResolvedResultsPreview } from '@openvaa/app-shared';

const motion = vi.hoisted(() => ({ reduced: false }));

const ELECTION = { id: 'e1', name: 'Election' };
const ELECTION_2 = { id: 'e2', name: 'Election 2' };

const SETTINGS: ResolvedResultsPreview = {
  entityType: 'candidate',
  numResults: 3,
  minimumAnswers: 2,
  contents: ['score'],
  initiallyOpen: true
};

/** A candidate nomination whose entity has only what the chip reads. */
function nomination(id: string, name: string) {
  return {
    id: `nom-${id}`,
    objectType: OBJECT_TYPE.CandidateNomination,
    electionSymbol: '',
    entity: { id, name, shortName: '', type: 'candidate', color: null, image: null }
  };
}

const NOMINATIONS = {
  ann: nomination('ann', 'Ann'),
  bob: nomination('bob', 'Bob'),
  cid: nomination('cid', 'Cid'),
  dan: nomination('dan', 'Dan')
};

function match(target: ReturnType<typeof nomination>, distance: number): MaybeWrappedEntityVariant {
  return new Match({ distance, target: target as never }) as unknown as MaybeWrappedEntityVariant;
}

/** The cell as matching returns it, sorted by distance: Cid and Bob tie, with Cid first. */
function rankedCell(): Array<MaybeWrappedEntityVariant> {
  return [
    match(NOMINATIONS.ann, 0.18),
    match(NOMINATIONS.cid, 0.3),
    match(NOMINATIONS.bob, 0.3),
    match(NOMINATIONS.dan, 0.5)
  ];
}

const box = $state({
  settings: SETTINGS as ResolvedResultsPreview | undefined,
  choice: null as boolean | null,
  election: ELECTION as typeof ELECTION | undefined,
  count: 0 as number | undefined
});
let cell = $state.raw<Array<MaybeWrappedEntityVariant> | undefined>(undefined);

function t(key: string, params?: Record<string, unknown>): string {
  if (!params) return key;
  return `${key}(${Object.entries(params)
    .map(([name, value]) => `${name}=${value}`)
    .join(',')})`;
}

const getMatches = vi.fn((_electionId: string, _entityType: string) => cell);
const getMatchAnswerCount = vi.fn((_electionId: string, _entityType: string) => box.count);
const track = vi.fn();
const setResultsPreviewOpen = vi.fn((open: boolean) => {
  box.choice = open;
});

const context = {
  t,
  track,
  getMatches,
  getMatchAnswerCount,
  setResultsPreviewOpen,
  get appSettings() {
    return { matching: { minimumAnswers: 1 } };
  },
  get locale() {
    return 'en';
  },
  get selectedElections() {
    return [ELECTION, ELECTION_2];
  },
  get resultsPreviewElection() {
    return box.election;
  },
  get resultsPreview() {
    return box.settings;
  },
  get resultsPreviewOpen() {
    return box.choice;
  }
};

vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: context.t, locale: 'en', darkMode: false })
}));
vi.mock('#lib/utils/motion.ts', () => ({ prefersReducedMotion: () => motion.reduced }));

const { ResultsPreview } = await import('./index');
const { resetPreviewEventsForTests } = await import('./previewEvents');

const originalAnimate = Element.prototype.animate;
const originalRect = Element.prototype.getBoundingClientRect;
const animate = vi.fn(function () {
  return { onfinish: null, playState: 'finished', cancel() {}, finish() {} } as unknown as Animation;
});

beforeAll(() => {
  Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const index = this.tagName === 'LI' && this.parentElement ? [...this.parentElement.children].indexOf(this) : 0;
    const top = index * 52;
    return { left: 0, right: 300, top, bottom: top + 44, width: 300, height: 44, x: 0, y: top } as DOMRect;
  };
});

afterAll(() => {
  Element.prototype.animate = originalAnimate;
  Element.prototype.getBoundingClientRect = originalRect;
});

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;
const onOpenEntity = vi.fn();
const props = $state({ questionId: 'q1', onOpenEntity });

function render(): void {
  target = document.body.appendChild(document.createElement('div'));
  props.questionId = 'q1';
  component = mount(ResultsPreview, { target, props });
  flushSync();
}

function q(testId: string): HTMLElement | null {
  return target.querySelector(`[data-testid="${testId}"]`);
}

function toggle(): HTMLButtonElement {
  return q('voter-questions-preview-toggle') as HTMLButtonElement;
}

function chips(): Array<HTMLButtonElement> {
  return [...target.querySelectorAll<HTMLButtonElement>('[data-testid="voter-questions-preview-chip"]')];
}

function chipLabels(): Array<string | null> {
  return chips().map((chip) => chip.getAttribute('aria-label'));
}

function scoreLabel(distance: number): string {
  return t('components.matchScore.score', { score: Math.round((1 - distance) * 100) });
}

beforeEach(() => {
  box.settings = SETTINGS;
  box.choice = null;
  box.election = ELECTION;
  box.count = 0;
  cell = rankedCell();
  motion.reduced = false;
  getMatches.mockReset().mockImplementation(() => cell);
  track.mockClear();
  resetPreviewEventsForTests();
  setResultsPreviewOpen.mockClear();
  onOpenEntity.mockClear();
  animate.mockClear();
});

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
  sessionStorage.clear();
});

describe('ResultsPreview', () => {
  it('renders nothing when the setting is off', () => {
    box.settings = undefined;
    box.count = 5;
    render();
    expect(q('voter-questions-preview')).toBeNull();
  });

  it('renders nothing when the election has no section for the entity type', () => {
    box.count = undefined;
    render();
    expect(q('voter-questions-preview')).toBeNull();
  });

  it('renders nothing when no selected election has a list', () => {
    box.election = undefined;
    box.count = 5;
    render();
    expect(q('voter-questions-preview')).toBeNull();
  });

  it('lists the matches of the preview election when another election is selected first, and follows a change of it', () => {
    box.election = ELECTION_2;
    box.count = 2;
    getMatches.mockImplementation((electionId) =>
      electionId === 'e2'
        ? [match(NOMINATIONS.dan, 0.1), match(NOMINATIONS.ann, 0.2)]
        : [match(NOMINATIONS.ann, 0.1), match(NOMINATIONS.dan, 0.2)]
    );
    render();
    expect(chips().map((chip) => chip.textContent?.trim())).toEqual(['Dan', 'Ann']);
    box.election = ELECTION;
    flushSync();
    expect(chips().map((chip) => chip.textContent?.trim())).toEqual(['Ann', 'Dan']);
  });

  it('stays closed below the threshold at mount and reads no matches', async () => {
    box.count = 1;
    render();
    const root = q('voter-questions-preview')!;
    expect(root.getAttribute('style')).toContain('view-transition-name: results-preview');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().hasAttribute('aria-controls')).toBe(false);
    expect(toggle().textContent).toContain('questions.resultsPreview.title');
    expect(q('voter-questions-preview-panel')).toBeNull();
    expect(getMatches).not.toHaveBeenCalled();
    await expectNoAxeViolations(target);
  });

  it('opens at mount at the threshold, listing the top matches with ties ordered as on the results page', async () => {
    box.count = 2;
    render();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    const panel = q('voter-questions-preview-panel')!;
    expect(panel.tagName).toBe('SECTION');
    expect(toggle().getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.getAttribute('aria-labelledby')).toBe(toggle().id);
    expect(chipLabels()).toEqual([
      t('questions.resultsPreview.chipLabelWithScore', { rank: 1, name: 'Ann', score: scoreLabel(0.18) }),
      t('questions.resultsPreview.chipLabelWithScore', { rank: 2, name: 'Bob', score: scoreLabel(0.3) }),
      t('questions.resultsPreview.chipLabelWithScore', { rank: 3, name: 'Cid', score: scoreLabel(0.3) })
    ]);
    expect(target.querySelectorAll('[data-testid="match-score"]')).toHaveLength(3);
    expect(getMatches).toHaveBeenCalledWith('e1', 'candidate');
    await expectNoAxeViolations(target);
  });

  it('caps the list at numResults, breaking a tie at the cut by name', () => {
    box.settings = { ...SETTINGS, numResults: 2 };
    box.count = 2;
    render();
    expect(chips().map((chip) => chip.textContent?.trim())).toEqual(['Ann', 'Bob']);
  });

  it('shows only the matches there are when they are fewer than numResults', () => {
    box.settings = { ...SETTINGS, numResults: 10 };
    box.count = 2;
    cell = [match(NOMINATIONS.dan, 0.5), NOMINATIONS.ann as unknown as MaybeWrappedEntityVariant];
    render();
    expect(chips().map((chip) => chip.textContent?.trim())).toEqual(['Dan']);
  });

  it('names each chip without the score and renders no score when contents is empty', async () => {
    box.settings = { ...SETTINGS, contents: [] };
    box.count = 2;
    render();
    expect(chipLabels()).toEqual([
      t('questions.resultsPreview.chipLabel', { rank: 1, name: 'Ann' }),
      t('questions.resultsPreview.chipLabel', { rank: 2, name: 'Bob' }),
      t('questions.resultsPreview.chipLabel', { rank: 3, name: 'Cid' })
    ]);
    expect(target.querySelector('[data-testid="match-score"]')).toBeNull();
    expect(target.textContent).not.toContain('components.matchScore.score');
    await expectNoAxeViolations(target);
  });

  it('puts no div or figure inside a chip button and shows the rank in each item', () => {
    box.count = 2;
    render();
    for (const chip of chips()) {
      expect(chip.querySelector('div, figure')).toBeNull();
      expect(chip.getAttribute('type')).toBe('button');
    }
    const items = target.querySelectorAll('[data-testid="voter-questions-preview-item"]');
    expect(items[0].textContent).toContain(t('questions.resultsPreview.rank', { rank: 1 }));
    expect(q('voter-questions-preview-list')!.tagName).toBe('OL');
  });

  it('opens the entity of a clicked chip', () => {
    box.count = 2;
    render();
    chips()[1].click();
    expect(onOpenEntity).toHaveBeenCalledTimes(1);
    expect(onOpenEntity.mock.calls[0][0]).toBe(cell![2]);
  });

  it('waits for the next question before opening by itself', () => {
    box.count = 1;
    render();
    box.count = 2;
    flushSync();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(getMatches).not.toHaveBeenCalled();
    props.questionId = 'q2';
    flushSync();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(chips()).toHaveLength(3);
  });

  it('stays closed at the threshold when the voter closed it, and opens on the toggle', () => {
    box.choice = false;
    box.count = 3;
    render();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    toggle().click();
    flushSync();
    expect(setResultsPreviewOpen).toHaveBeenCalledWith(true);
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(chips()).toHaveLength(3);
  });

  it('closes on the toggle and stores the choice', () => {
    box.count = 2;
    render();
    toggle().click();
    flushSync();
    expect(setResultsPreviewOpen).toHaveBeenCalledWith(false);
    expect(q('voter-questions-preview-panel')).toBeNull();
  });

  it('shows how many answers are missing when opened early, and the list in its place at the threshold', async () => {
    box.settings = { ...SETTINGS, minimumAnswers: 3, initiallyOpen: false };
    box.count = 1;
    render();
    toggle().click();
    flushSync();
    expect(q('voter-questions-preview-placeholder')!.textContent).toBe(
      t('questions.resultsPreview.answerMore', { numQuestions: 2 })
    );
    expect(q('voter-questions-preview-list')).toBeNull();
    await expectNoAxeViolations(target);
    box.count = 2;
    flushSync();
    expect(q('voter-questions-preview-placeholder')!.textContent).toBe(
      t('questions.resultsPreview.answerMore', { numQuestions: 1 })
    );
    box.count = 3;
    flushSync();
    expect(q('voter-questions-preview-placeholder')).toBeNull();
    expect(chips()).toHaveLength(3);
  });

  it('never opens by itself when initiallyOpen is off', () => {
    box.settings = { ...SETTINGS, initiallyOpen: false };
    box.count = 2;
    render();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    box.count = 3;
    props.questionId = 'q2';
    flushSync();
    props.questionId = 'q3';
    flushSync();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(getMatches).not.toHaveBeenCalled();
  });

  it.each([
    ['only plain nominations', () => [NOMINATIONS.ann as unknown as MaybeWrappedEntityVariant]],
    ['no cell', () => undefined]
  ])('shows the empty text when the cell holds %s', async (_name, makeCell) => {
    box.count = 2;
    cell = makeCell();
    render();
    expect(q('voter-questions-preview-empty')!.textContent).toBe('questions.resultsPreview.empty');
    expect(q('voter-questions-preview-list')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('has no live region in any state', () => {
    const live = '[aria-live], [role="status"], [role="alert"], [aria-busy]';
    box.count = 1;
    render();
    expect(target.querySelector(live)).toBeNull();
    toggle().click();
    flushSync();
    expect(target.querySelector(live)).toBeNull();
    box.count = 2;
    flushSync();
    expect(chips()).toHaveLength(3);
    expect(target.querySelector(live)).toBeNull();
    cell = [];
    flushSync();
    expect(q('voter-questions-preview-empty')).not.toBeNull();
    expect(target.querySelector(live)).toBeNull();
  });

  it('keeps each item across a re-rank and animates the move', () => {
    box.count = 2;
    render();
    const before = [...target.querySelectorAll('[data-testid="voter-questions-preview-item"]')];
    cell = [match(NOMINATIONS.cid, 0.1), match(NOMINATIONS.ann, 0.18), match(NOMINATIONS.bob, 0.3)];
    flushSync();
    const after = [...target.querySelectorAll('[data-testid="voter-questions-preview-item"]')];
    expect(chips().map((chip) => chip.textContent?.trim())).toEqual(['Cid', 'Ann', 'Bob']);
    expect(after[0]).toBe(before[2]);
    expect(after[1]).toBe(before[0]);
    expect(after[2]).toBe(before[1]);
    expect(animate).toHaveBeenCalled();
  });

  it('does not animate a re-rank under reduced motion', () => {
    motion.reduced = true;
    box.count = 2;
    render();
    cell = [match(NOMINATIONS.cid, 0.1), match(NOMINATIONS.ann, 0.18), match(NOMINATIONS.bob, 0.3)];
    flushSync();
    expect(chips().map((chip) => chip.textContent?.trim())).toEqual(['Cid', 'Ann', 'Bob']);
    expect(animate).not.toHaveBeenCalled();
  });

  describe('tracking events', () => {
    /** The calls of `track` for one event name, as their data arguments. */
    function tracked(name: string): Array<unknown> {
      return track.mock.calls.filter(([n]) => n === name).map(([, data]) => data);
    }

    function remount(): void {
      if (component) unmount(component);
      target.remove();
      render();
    }

    it('sends an open by the voter before storing the choice, and a close', () => {
      box.choice = false;
      box.count = 3;
      render();
      toggle().click();
      flushSync();
      expect(tracked('resultsPreview_open')).toEqual([{ trigger: 'voter' }]);
      const openCall = track.mock.calls.findIndex(([n]) => n === 'resultsPreview_open');
      expect(track.mock.invocationCallOrder[openCall]).toBeLessThan(setResultsPreviewOpen.mock.invocationCallOrder[0]);
      toggle().click();
      flushSync();
      expect(track).toHaveBeenCalledWith('resultsPreview_close');
      expect(tracked('resultsPreview_close')).toHaveLength(1);
      expect(tracked('resultsPreview_open')).toHaveLength(1);
    });

    it('sends one open by itself, and none again on a question change or a remount', () => {
      box.count = 2;
      render();
      expect(tracked('resultsPreview_open')).toEqual([{ trigger: 'auto' }]);
      props.questionId = 'q2';
      flushSync();
      remount();
      expect(toggle().getAttribute('aria-expanded')).toBe('true');
      expect(tracked('resultsPreview_open')).toEqual([{ trigger: 'auto' }]);
    });

    it('sends no open by itself while the strip stays closed', () => {
      box.count = 1;
      render();
      box.count = 2;
      flushSync();
      expect(tracked('resultsPreview_open')).toEqual([]);
    });

    it('sends nothing and reads no matches when the strip is closed at the threshold', () => {
      box.settings = { ...SETTINGS, initiallyOpen: false };
      box.count = 2;
      render();
      box.count = 3;
      flushSync();
      expect(track).not.toHaveBeenCalled();
      expect(getMatches).not.toHaveBeenCalled();
    });

    it('sends one shown with the answer count when the voter opens a strip with matches', () => {
      box.settings = { ...SETTINGS, initiallyOpen: false };
      box.count = 3;
      render();
      toggle().click();
      flushSync();
      expect(tracked('resultsPreview_shown')).toEqual([{ answerCount: 3 }]);
      box.count = 4;
      flushSync();
      toggle().click();
      flushSync();
      toggle().click();
      flushSync();
      props.questionId = 'q2';
      flushSync();
      remount();
      expect(tracked('resultsPreview_shown')).toEqual([{ answerCount: 3 }]);
    });

    it('sends shown when the strip opens by itself with matches', () => {
      box.count = 2;
      render();
      expect(tracked('resultsPreview_shown')).toEqual([{ answerCount: 2 }]);
    });

    it('sends no shown below the threshold or without matches, and sends it when the first matches appear', () => {
      box.settings = { ...SETTINGS, minimumAnswers: 3, initiallyOpen: false };
      box.count = 1;
      cell = [];
      render();
      toggle().click();
      flushSync();
      box.count = 3;
      flushSync();
      expect(q('voter-questions-preview-empty')).not.toBeNull();
      expect(tracked('resultsPreview_shown')).toEqual([]);
      box.count = 4;
      cell = rankedCell();
      flushSync();
      expect(tracked('resultsPreview_shown')).toEqual([{ answerCount: 4 }]);
    });

    it.each([
      ['shown', ['score']],
      ['hidden', []]
    ] as const)(
      'sends the entity type and score, and nothing else, before opening a chip with the score %s',
      (_name, contents) => {
        box.settings = { ...SETTINGS, contents: [...contents] };
        box.count = 2;
        render();
        chips()[1].click();
        const data = tracked('resultsPreview_entity');
        expect(data).toEqual([{ entityType: 'candidate', score: Math.round((1 - 0.3) * 100) }]);
        expect(Object.keys(data[0] as object).sort()).toEqual(['entityType', 'score']);
        const entityCall = track.mock.calls.findIndex(([n]) => n === 'resultsPreview_entity');
        expect(track.mock.invocationCallOrder[entityCall]).toBeLessThan(onOpenEntity.mock.invocationCallOrder[0]);
        expect(onOpenEntity.mock.calls[0][0]).toBe(cell![2]);
      }
    );
  });
});
