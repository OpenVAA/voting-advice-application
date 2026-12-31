/**
 * `TopMatches` in one row: what stands below each match, the buttons' names, and that a match entering the list slides in unless motion is reduced. `ResultsPreview`'s test covers the list layout.
 */

import { OBJECT_TYPE } from '@openvaa/data';
import { Match } from '@openvaa/matching';
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { TopMatchesProps } from './TopMatches.type';

const motion = vi.hoisted(() => ({ reduced: false }));

const context = {
  t: (key: string, params?: Record<string, unknown>) => (params ? Object.values(params).join(' ') : key),
  darkMode: false
};
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));
vi.mock('#lib/utils/motion.ts', () => ({ prefersReducedMotion: () => motion.reduced }));

const TopMatches = (await import('./TopMatches.svelte')).default;

const originalAnimate = Element.prototype.animate;
const animate = vi.fn(
  () => ({ onfinish: null, playState: 'running', cancel() {}, finish() {} }) as unknown as Animation
);
Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
// jsdom has no Web Animations.
Element.prototype.getAnimations = () => [];
afterAll(() => {
  Element.prototype.animate = originalAnimate;
});

function match(name: string, shortName: string, image: string | null, distance: number): MaybeWrappedEntityVariant {
  const entity = { id: name, name, shortName, type: 'candidate', color: null, image: image ? { url: image } : null };
  const target = { id: `nom-${name}`, objectType: OBJECT_TYPE.CandidateNomination, entity };
  return new Match({ distance, target: target as never }) as unknown as MaybeWrappedEntityVariant;
}
const ANN = match('Ann Berg', 'AB', '/ann.jpg', 0.1);
const BOB = match('Bob Lund', 'BL', null, 0.2);
const CID = match('Cid Moor', 'CM', null, 0.05);

let target: HTMLElement;
let component: ReturnType<typeof mount>;
const onOpenEntity = vi.fn();

beforeEach(() => {
  motion.reduced = false;
  animate.mockClear();
  onOpenEntity.mockClear();
});
afterEach(() => {
  unmount(component);
  target.remove();
});

function render(): TopMatchesProps {
  const props: TopMatchesProps = $state({ matches: [ANN, BOB], layout: 'row', onOpenEntity });
  target = document.body.appendChild(document.createElement('div'));
  component = mount(TopMatches, { target, props });
  flushSync();
  return props;
}

function items(): Array<HTMLLIElement> {
  return [...target.querySelectorAll('li')];
}

it('names each match on its button and shows the short name once, below an image only', async () => {
  render();
  expect([...target.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))).toEqual([
    '1 Ann Berg 90',
    '2 Bob Lund 80'
  ]);
  expect(items()[0].querySelector('.truncate')?.textContent).toBe('AB');
  expect(items()[1].querySelector('.truncate')).toBeNull();
  target.querySelectorAll('button')[1].click();
  expect(onOpenEntity).toHaveBeenCalledWith(BOB);
  await expectNoAxeViolations(target);
});

it('slides an entering match in, but not the first ones', () => {
  const props = render();
  expect(animate).not.toHaveBeenCalled();
  props.matches = [CID, ANN];
  flushSync();
  expect(animate).toHaveBeenCalled();
});

it('changes at once with reduced motion', () => {
  motion.reduced = true;
  const props = render();
  props.matches = [CID, ANN];
  flushSync();
  expect(animate).not.toHaveBeenCalled();
  expect(items().map((li) => li.querySelector('button')?.title)).toEqual(['Cid Moor', 'Ann Berg']);
});
