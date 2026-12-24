import { log, staticSettings } from '@openvaa/app-shared';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { questionWeightState } from './questionWeightState.svelte';
import type { QuestionWeightOption } from '@openvaa/app-shared';
import type { TrackingService } from '../app/tracking';
import type { QuestionWeightState } from './questionWeightState.type';

// `localStorageState` only persists when `browser` is `true`. The default `$app/env` stub sets `browser = false`, so override it here.
vi.mock('$app/env', () => ({
  browser: true,
  dev: true,
  building: false,
  version: 'test'
}));

const KEY = 'VoterContext-questionWeights';
const OPTIONS: ReadonlyArray<QuestionWeightOption> = [{ weight: 0.5 }, { weight: 1 }, { weight: 2 }];

/** The data of the stored payload. */
function stored(): unknown {
  const saved = localStorage.getItem(KEY);
  return saved == null ? undefined : JSON.parse(saved).data;
}

/** Store `data` under the key in the current version envelope. */
function store(data: unknown): void {
  localStorage.setItem(KEY, JSON.stringify({ version: staticSettings.appVersion.version, data }));
}

describe('questionWeightState', () => {
  let cleanup: (() => void) | undefined;
  let track: ReturnType<typeof vi.fn>;
  let options: ReadonlyArray<QuestionWeightOption>;

  beforeEach(() => {
    localStorage.clear();
    track = vi.fn();
    options = OPTIONS;
  });

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    localStorage.clear();
    vi.restoreAllMocks();
  });

  /**
   * Create the state inside an `$effect.root` with a reactive options source, returning the state and a setter of the options.
   */
  function setup(): { state: QuestionWeightState; setOptions: (value: ReadonlyArray<QuestionWeightOption>) => void } {
    let state!: QuestionWeightState;
    const source = $state({ options });
    cleanup = $effect.root(() => {
      state = questionWeightState({
        track: track as unknown as TrackingService['track'],
        options: () => source.options
      });
    });
    flushSync();
    return { state, setOptions: (value) => (source.options = value) };
  }

  it('stores a non-default weight and tracks answer_setWeight', () => {
    const { state } = setup();
    state.setWeight('q1', 2);
    flushSync();
    expect(state.weights).toEqual({ q1: 2 });
    expect(state.getWeight('q1')).toBe(2);
    expect(stored()).toEqual({ q1: 2 });
    expect(track).toHaveBeenCalledWith('answer_setWeight', { questionId: 'q1', weight: 2 });
  });

  it('removes the weight and tracks answer_resetWeight when the default weight is set', () => {
    const { state } = setup();
    state.setWeight('q1', 2);
    track.mockClear();
    state.setWeight('q1', 1);
    flushSync();
    expect(state.weights).toEqual({});
    expect(state.getWeight('q1')).toBe(1);
    expect(stored()).toEqual({});
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('answer_resetWeight', { questionId: 'q1' });
  });

  it('removes a stored weight with resetWeight and tracks answer_resetWeight', () => {
    const { state } = setup();
    state.setWeight('q1', 0.5);
    track.mockClear();
    state.resetWeight('q1');
    flushSync();
    expect(state.weights).toEqual({});
    expect(track).toHaveBeenCalledWith('answer_resetWeight', { questionId: 'q1' });
  });

  it('tracks nothing when no stored weight is removed', () => {
    const { state } = setup();
    state.resetWeight('q2');
    state.setWeight('q2', 1);
    flushSync();
    expect(track).not.toHaveBeenCalled();
    expect(stored()).toEqual({});
  });

  it('refuses a weight that is not an option, logging an error', () => {
    const error = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    const { state } = setup();
    state.setWeight('q1', 3);
    flushSync();
    expect(state.weights).toEqual({});
    expect(stored()).toEqual({});
    expect(track).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('drops stored values that are not current options', () => {
    store({ q1: 3, q2: 'x', q3: 0.5, q4: 1 });
    const { state } = setup();
    expect(state.weights).toEqual({ q3: 0.5 });
    expect(state.getWeight('q1')).toBe(1);
    expect(state.getWeight('q2')).toBe(1);
    expect(state.getWeight('q3')).toBe(0.5);
  });

  it('holds no weights when the stored value is not an object of weights', () => {
    store([2, 0.5]);
    const { state } = setup();
    expect(state.weights).toEqual({});
    state.setWeight('q1', 2);
    flushSync();
    expect(stored()).toEqual({ q1: 2 });
  });

  it('removes a stored value that is not an option without tracking', () => {
    store({ q1: 3 });
    const { state } = setup();
    state.resetWeight('q1');
    flushSync();
    expect(stored()).toEqual({});
    expect(track).not.toHaveBeenCalled();
  });

  it('holds no weights while weights are off, and the stored ones when they are turned on', () => {
    store({ q3: 0.5 });
    options = [];
    const { state, setOptions } = setup();
    expect(state.enabled).toBe(false);
    expect(state.weights).toEqual({});
    expect(state.getWeight('q3')).toBe(1);
    setOptions(OPTIONS);
    flushSync();
    expect(state.enabled).toBe(true);
    expect(state.options).toEqual(OPTIONS);
    expect(state.weights).toEqual({ q3: 0.5 });
  });

  it('clears every weight on reset without tracking', () => {
    const { state } = setup();
    state.setWeight('q1', 2);
    state.setWeight('q2', 0.5);
    track.mockClear();
    state.reset();
    flushSync();
    expect(state.weights).toEqual({});
    expect(stored()).toEqual({});
    expect(track).not.toHaveBeenCalled();
  });

  it('returns frozen weights', () => {
    const { state } = setup();
    state.setWeight('q1', 2);
    flushSync();
    expect(Object.isFrozen(state.weights)).toBe(true);
  });

  it('never writes the answer store', () => {
    const { state } = setup();
    state.setWeight('q1', 2);
    state.resetWeight('q1');
    state.reset();
    flushSync();
    expect(localStorage.getItem('VoterContext-answerStore')).toBeNull();
  });
});
