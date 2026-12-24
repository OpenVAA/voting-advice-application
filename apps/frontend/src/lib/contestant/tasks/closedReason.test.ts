import { describe, expect, it } from 'vitest';
import { closedReasonOf } from './closedReason';
import type { ClosedReason } from './closedReason';
import type { Task, TaskState } from './taskState';

/** A task of the given id and status, on its own page. */
function task(id: Task['id'], status: Task['status']): Task {
  const route =
    id === 'nomination'
      ? ({ route: 'ContestantAppNominations' } as const)
      : id === 'profile'
        ? ({ route: 'ContestantAppProfile' } as const)
        : ({ route: 'ContestantAppQuestions' } as const);
  return { id, status, route };
}

/** A task state holding the given tasks, known and with the preview closed unless stated otherwise. */
function state(tasks: Array<Task>, overrides: Partial<TaskState> = {}): TaskState {
  return { tasks, nextStep: undefined, previewOpen: false, known: true, allComplete: false, ...overrides };
}

describe('closedReasonOf', () => {
  it.each<[string, TaskState, 'candidate' | 'organization', ClosedReason | undefined]>([
    [
      'a candidate with no nomination',
      state([task('nomination', 'incomplete'), task('profile', 'blocked'), task('questions', 'blocked')]),
      'candidate',
      { reason: 'noNomination', key: 'contestantApp.common.closedReason.noNomination.candidate' }
    ],
    [
      'an organization with no nomination',
      state([task('nomination', 'incomplete'), task('profile', 'blocked'), task('questions', 'blocked')]),
      'organization',
      { reason: 'noNomination', key: 'contestantApp.common.closedReason.noNomination.organization' }
    ],
    [
      'a closed preview of an entity asked opinion questions',
      state([task('nomination', 'complete'), task('profile', 'incomplete'), task('questions', 'incomplete')]),
      'candidate',
      { reason: 'previewNotReady', key: 'contestantApp.common.closedReason.preview' }
    ],
    [
      'a closed preview of an entity asked no opinion question',
      state([task('nomination', 'complete'), task('profile', 'incomplete')]),
      'organization',
      { reason: 'previewNotReady', key: 'contestantApp.common.closedReason.previewNoQuestions' }
    ],
    [
      'a state that is not known',
      state([task('nomination', 'complete'), task('profile', undefined), task('questions', undefined)], {
        known: false
      }),
      'candidate',
      undefined
    ],
    [
      'an open preview',
      state([task('nomination', 'complete'), task('profile', 'complete'), task('questions', 'complete')], {
        previewOpen: true,
        allComplete: true
      }),
      'candidate',
      undefined
    ]
  ])('gives %s its reason', (_case, taskState, entityType, expected) => {
    expect(closedReasonOf(taskState, entityType)).toEqual(expected);
  });

  it('is exported through the directory barrel', async () => {
    const barrel = await import('./index');
    expect(barrel.closedReasonOf).toBe(closedReasonOf);
  });
});
