import { ENTITY_TYPE } from '@openvaa/data';
import { flushSync } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { matchState } from './matchState.svelte';
import { fixtureAlgorithm, fixtureTree, referenceMatchTree } from './matchState.testUtils';
import { resolveResultsEntityType } from './resultsEntityType';
import type { Id } from '@openvaa/core';
import type { EntityType } from '@openvaa/data';
import type { AnswerState } from './answerState.type';
import type { MatchStateDeps } from './matchState.svelte';

describe('resolveResultsEntityType', () => {
  const ALL: Array<EntityType> = [ENTITY_TYPE.Candidate, ENTITY_TYPE.Organization, ENTITY_TYPE.Alliance];

  it('returns undefined without entity types', () => {
    expect(resolveResultsEntityType({ availableTypes: undefined, entityTab: 'candidates' })).toBeUndefined();
    expect(resolveResultsEntityType({ availableTypes: [], entityTab: 'candidates' })).toBeUndefined();
  });

  it('returns the type the tab names when it is available', () => {
    expect(resolveResultsEntityType({ availableTypes: ALL, entityTab: 'candidates' })).toBe(ENTITY_TYPE.Candidate);
    expect(resolveResultsEntityType({ availableTypes: ALL, entityTab: 'organizations' })).toBe(
      ENTITY_TYPE.Organization
    );
    expect(resolveResultsEntityType({ availableTypes: ALL, entityTab: 'alliances' })).toBe(ENTITY_TYPE.Alliance);
  });

  it('returns the first type when the tab is absent, unknown or names an unavailable type', () => {
    const types = [ENTITY_TYPE.Organization, ENTITY_TYPE.Candidate];
    expect(resolveResultsEntityType({ availableTypes: types, entityTab: undefined })).toBe(ENTITY_TYPE.Organization);
    expect(resolveResultsEntityType({ availableTypes: types, entityTab: 'nonsense' })).toBe(ENTITY_TYPE.Organization);
    expect(resolveResultsEntityType({ availableTypes: types, entityTab: 'alliances' })).toBe(ENTITY_TYPE.Organization);
  });

  it('resolves from the match state keys as from the whole tree, without matching', () => {
    const source = $state({ answers: { q1: { value: 'l2' }, q2: { value: 'l4' } } as Record<Id, { value: unknown }> });
    const algorithm = fixtureAlgorithm();
    const match = vi.spyOn(algorithm, 'match');
    const deps: MatchStateDeps = {
      answers: {
        get answers() {
          return source.answers;
        }
      } as unknown as AnswerState,
      nominationsAndQuestions: () => fixtureTree(),
      algorithm: () => algorithm,
      minAnswers: () => 2,
      calcSubmatches: () => [],
      organizationMatchingMethod: () => 'impute'
    };
    const TABS = [undefined, 'candidates', 'organizations', 'alliances', 'nonsense'];
    const resolved: Array<Array<EntityType | undefined>> = [];
    const cleanup = $effect.root(() => {
      const state = matchState(deps);
      $effect(() => {
        resolved.push(
          TABS.map((entityTab) => resolveResultsEntityType({ availableTypes: state.entityTypes('e1'), entityTab }))
        );
      });
    });
    flushSync();
    const changes: Array<Record<Id, { value: unknown }>> = [
      { q3: { value: 'l1' } },
      { q4: { value: 'l5' } },
      { q1: { value: 'l5' } }
    ];
    for (const change of changes) {
      source.answers = { ...source.answers, ...change };
      flushSync();
    }
    expect(match).not.toHaveBeenCalled();
    const referenceTypes = Object.keys(referenceMatchTree(deps).e1!) as Array<EntityType>;
    expect(resolved.at(-1)).toEqual(
      TABS.map((entityTab) => resolveResultsEntityType({ availableTypes: referenceTypes, entityTab }))
    );
    expect(resolved.at(-1)).toEqual([
      ENTITY_TYPE.Candidate,
      ENTITY_TYPE.Candidate,
      ENTITY_TYPE.Organization,
      ENTITY_TYPE.Alliance,
      ENTITY_TYPE.Candidate
    ]);
    cleanup();
  });
});
