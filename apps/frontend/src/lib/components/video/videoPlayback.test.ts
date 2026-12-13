import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  classifyPlayRejection,
  INITIAL_PLAYBACK_STATE,
  loopEnvironmentAllowed,
  PLAYBACK_PHASES,
  readLoopEnvironment,
  showsLoop,
  showsPlayButton,
  transition
} from './videoPlayback';
import type { VideoStartMode } from '@openvaa/app-shared';
import type { PlaybackEvent, PlaybackPhase, PlaybackState, PlayRejectionKind } from './videoPlayback';

const TOKEN = 3;

function stateIn(phase: PlaybackPhase): PlaybackState {
  return { phase, loadToken: TOKEN };
}

/**
 * Build a table of `[from, to]` rows covering every phase: the phases listed in `moves` go where they say, every other phase stays where it is.
 */
function phaseTable(moves: Partial<Record<PlaybackPhase, PlaybackPhase>>): Array<[PlaybackPhase, PlaybackPhase]> {
  return PLAYBACK_PHASES.map((phase) => [phase, moves[phase] ?? phase]);
}

function loadEvent(overrides: Partial<Extract<PlaybackEvent, { type: 'load' }>> = {}): PlaybackEvent {
  return {
    type: 'load',
    hasLoop: false,
    loopSetting: true,
    loopEnvironmentAllowed: true,
    startMode: 'autoplay',
    loopPausedBySession: false,
    ...overrides
  };
}

describe('transition: phase × event matrix', () => {
  it.each(PLAYBACK_PHASES.map((phase) => [phase, 'loop']))('%s + load (loop allowed) → %s', (from, to) => {
    const next = transition(stateIn(from as PlaybackPhase), loadEvent({ hasLoop: true }));
    expect(next.phase, `load from ${from}`).toBe(to);
  });

  it.each(PLAYBACK_PHASES.map((phase) => [phase, 'idle']))('%s + unload → %s', (from, to) => {
    expect(transition(stateIn(from as PlaybackPhase), { type: 'unload' }).phase).toBe(to);
  });

  it.each(phaseTable({ loop: 'poster', 'loop-paused': 'poster' }))('%s + loopRejected → %s', (from, to) => {
    expect(transition(stateIn(from), { type: 'loopRejected', token: TOKEN }).phase).toBe(to);
  });

  it.each(phaseTable({ loop: 'loop-paused', 'loop-paused': 'loop' }))('%s + toggleLoop → %s', (from, to) => {
    expect(transition(stateIn(from), { type: 'toggleLoop' }).phase).toBe(to);
  });

  it.each(
    phaseTable({
      poster: 'starting-main',
      loop: 'starting-main',
      'loop-paused': 'starting-main',
      paused: 'starting-main',
      ended: 'starting-main'
    })
  )('%s + pressPlay → %s', (from, to) => {
    expect(transition(stateIn(from), { type: 'pressPlay' }).phase).toBe(to);
  });

  it.each(phaseTable({ 'starting-main': 'playing' }))('%s + playResolved → %s', (from, to) => {
    expect(transition(stateIn(from), { type: 'playResolved', token: TOKEN }).phase).toBe(to);
  });

  it.each(phaseTable({ 'starting-main': 'poster' }))('%s + playRejected policy → %s', (from, to) => {
    expect(transition(stateIn(from), { type: 'playRejected', token: TOKEN, kind: 'policy' }).phase).toBe(to);
  });

  it.each(phaseTable({ 'starting-main': 'poster' }))('%s + playRejected other → %s', (from, to) => {
    expect(transition(stateIn(from), { type: 'playRejected', token: TOKEN, kind: 'other' }).phase).toBe(to);
  });

  it.each(phaseTable({}))('%s + playRejected abort → %s', (from, to) => {
    expect(transition(stateIn(from), { type: 'playRejected', token: TOKEN, kind: 'abort' }).phase).toBe(to);
  });

  it.each(phaseTable({ playing: 'paused', 'starting-main': 'paused' }))('%s + paused → %s', (from, to) => {
    expect(transition(stateIn(from), { type: 'paused' }).phase).toBe(to);
  });

  it.each(phaseTable({ paused: 'playing', ended: 'playing' }))('%s + playing → %s', (from, to) => {
    expect(
      transition(stateIn(from), { type: 'playing' }).phase,
      'only the promise starts poster or starting-main'
    ).toBe(to);
  });

  it.each(phaseTable({ playing: 'ended' }))('%s + ended → %s', (from, to) => {
    expect(transition(stateIn(from), { type: 'ended' }).phase).toBe(to);
  });

  it('returns the same reference when nothing changes', () => {
    const state = stateIn('playing');
    expect(transition(state, { type: 'toggleLoop' })).toBe(state);
    expect(transition(state, { type: 'pressPlay' })).toBe(state);
    expect(transition(state, { type: 'playing' })).toBe(state);
  });
});

describe('transition: load decisions', () => {
  const ROWS: Array<[string, boolean, boolean, boolean, VideoStartMode, boolean, PlaybackPhase]> = [
    ['loop on, allowed, not paused, autoplay', true, true, true, 'autoplay', false, 'loop'],
    ['loop on, allowed, not paused, click', true, true, true, 'click', false, 'loop'],
    ['loop on, allowed, paused by session, autoplay', true, true, true, 'autoplay', true, 'loop-paused'],
    ['loop on, allowed, paused by session, click', true, true, true, 'click', true, 'loop-paused'],
    ['loop on, environment disallows, autoplay', true, true, false, 'autoplay', false, 'poster'],
    ['loop on, environment disallows, click', true, true, false, 'click', false, 'poster'],
    ['loop on, environment disallows, paused by session', true, true, false, 'autoplay', true, 'poster'],
    ['loop but setting off, autoplay', true, false, true, 'autoplay', false, 'starting-main'],
    ['loop but setting off, click', true, false, true, 'click', false, 'poster'],
    ['loop but setting off, environment disallows, autoplay', true, false, false, 'autoplay', false, 'starting-main'],
    ['loop but setting off, paused by session, click', true, false, true, 'click', true, 'poster'],
    ['no loop, autoplay', false, true, true, 'autoplay', false, 'starting-main'],
    ['no loop, click', false, true, true, 'click', false, 'poster'],
    ['no loop, environment disallows, autoplay', false, true, false, 'autoplay', false, 'starting-main'],
    ['no loop, setting off, click', false, false, true, 'click', true, 'poster']
  ];

  it.each(ROWS)(
    '%s',
    (_label, hasLoop, loopSetting, loopEnvironmentAllowed, startMode, loopPausedBySession, expected) => {
      const next = transition(
        INITIAL_PLAYBACK_STATE,
        loadEvent({ hasLoop, loopSetting, loopEnvironmentAllowed, startMode, loopPausedBySession })
      );
      expect(next.phase).toBe(expected);
    }
  );
});

describe('transition: stale tokens', () => {
  const STALE: Array<[PlaybackPhase, PlaybackEvent]> = [
    ['starting-main', { type: 'playResolved', token: TOKEN - 1 }],
    ['starting-main', { type: 'playRejected', token: TOKEN - 1, kind: 'policy' }],
    ['starting-main', { type: 'playRejected', token: TOKEN - 1, kind: 'other' }],
    ['loop', { type: 'loopRejected', token: TOKEN - 1 }],
    ['loop-paused', { type: 'loopRejected', token: TOKEN - 1 }]
  ];

  it.each(STALE)('%s ignores a stale %o', (phase, event) => {
    const state = stateIn(phase);
    expect(transition(state, event), 'a result from an earlier load').toBe(state);
  });
});

describe('transition: load token', () => {
  it.each([['load', loadEvent()] as const, ['unload', { type: 'unload' } as const]])(
    '%s increments it',
    (_l, event) => {
      expect(transition(stateIn('playing'), event).loadToken).toBe(TOKEN + 1);
    }
  );

  const OTHERS: Array<[PlaybackPhase, PlaybackEvent]> = [
    ['loop', { type: 'toggleLoop' }],
    ['loop', { type: 'loopRejected', token: TOKEN }],
    ['poster', { type: 'pressPlay' }],
    ['starting-main', { type: 'playResolved', token: TOKEN }],
    ['starting-main', { type: 'playRejected', token: TOKEN, kind: 'policy' }],
    ['playing', { type: 'paused' }],
    ['paused', { type: 'playing' }],
    ['playing', { type: 'ended' }]
  ];

  it.each(OTHERS)('%s + %o keeps it', (phase, event) => {
    expect(transition(stateIn(phase), event).loadToken).toBe(TOKEN);
  });

  it('starts at idle with token 0', () => {
    expect(INITIAL_PLAYBACK_STATE).toEqual({ phase: 'idle', loadToken: 0 });
  });
});

describe('transition: a scenario', () => {
  it('walks a rejected autoplay through to a replay', () => {
    let state = transition(INITIAL_PLAYBACK_STATE, loadEvent({ hasLoop: false, startMode: 'autoplay' }));
    expect(state.phase).toBe('starting-main');
    const token = state.loadToken;
    const steps: Array<[PlaybackEvent, PlaybackPhase]> = [
      [{ type: 'playRejected', token, kind: 'policy' }, 'poster'],
      [{ type: 'pressPlay' }, 'starting-main'],
      [{ type: 'playResolved', token }, 'playing'],
      [{ type: 'paused' }, 'paused'],
      [{ type: 'playing' }, 'playing'],
      [{ type: 'ended' }, 'ended'],
      [{ type: 'pressPlay' }, 'starting-main']
    ];
    for (const [event, expected] of steps) {
      state = transition(state, event);
      expect(state.phase, `after ${event.type}`).toBe(expected);
    }
  });
});

describe('classifyPlayRejection', () => {
  const ROWS: Array<[string, unknown, PlayRejectionKind]> = [
    ['NotAllowedError', new DOMException('blocked', 'NotAllowedError'), 'policy'],
    ['AbortError', new DOMException('interrupted', 'AbortError'), 'abort'],
    ['NotSupportedError', new DOMException('no source', 'NotSupportedError'), 'other'],
    ['TypeError', new TypeError('bad'), 'other'],
    ['a string', 'NotAllowedError', 'other'],
    ['null', null, 'other'],
    ['undefined', undefined, 'other']
  ];

  it.each(ROWS)('%s → %s', (_label, error, expected) => {
    expect(classifyPlayRejection(error)).toBe(expected);
  });
});

describe('loopEnvironmentAllowed', () => {
  it.each([
    [false, false, true],
    [true, false, false],
    [false, true, false],
    [true, true, false]
  ])('reducedMotion %s, saveData %s → %s', (reducedMotion, saveData, expected) => {
    expect(loopEnvironmentAllowed({ reducedMotion, saveData })).toBe(expected);
  });
});

describe('showsPlayButton and showsLoop', () => {
  it.each(phaseTable({}).map(([phase]) => [phase, ['poster', 'loop', 'loop-paused'].includes(phase)]))(
    'showsPlayButton(%s) → %s',
    (phase, expected) => {
      expect(showsPlayButton(phase as PlaybackPhase)).toBe(expected);
    }
  );

  it.each(phaseTable({}).map(([phase]) => [phase, ['loop', 'loop-paused'].includes(phase)]))(
    'showsLoop(%s) → %s',
    (phase, expected) => {
      expect(showsLoop(phase as PlaybackPhase)).toBe(expected);
    }
  );
});

describe('readLoopEnvironment', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubMatchMedia(reduce: boolean): void {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({ matches: reduce && query === '(prefers-reduced-motion: reduce)' }) as MediaQueryList)
    );
  }

  it('reads reduced motion from the media query', () => {
    stubMatchMedia(true);
    vi.stubGlobal('navigator', {});
    expect(readLoopEnvironment()).toEqual({ reducedMotion: true, saveData: false });
  });

  it('reads data saving from the connection', () => {
    stubMatchMedia(false);
    vi.stubGlobal('navigator', { connection: { saveData: true } });
    expect(readLoopEnvironment()).toEqual({ reducedMotion: false, saveData: true });
  });

  it('treats a missing connection as no data saving', () => {
    stubMatchMedia(false);
    vi.stubGlobal('navigator', {});
    expect(readLoopEnvironment()).toEqual({ reducedMotion: false, saveData: false });
  });

  it('treats a missing navigator as no data saving', () => {
    stubMatchMedia(false);
    vi.stubGlobal('navigator', undefined);
    expect(readLoopEnvironment().saveData).toBe(false);
  });
});
