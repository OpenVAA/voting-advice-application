/**
 * The playback state machine of a video: which phase the voter sees, decided by a pure `transition` that reads no DOM, no window and no time.
 *
 * The phases mean, for the voter:
 * - `idle`: no video is loaded.
 * - `loop`: the short waiting loop plays muted, with the play button over it.
 * - `loop-paused`: the waiting loop is shown but paused, with the play button over it.
 * - `poster`: the poster is shown with the play button.
 * - `starting-main`: the main video has been asked to play and its `play()` promise is pending.
 * - `playing`: the main video plays.
 * - `paused`: the main video is paused.
 * - `ended`: the main video has played to its end.
 *
 * Whether the video is buffering or has failed (`normal`, `buffering`, `error-pending`, `error`) is a separate status owned by the stall watchdog, not a phase here.
 *
 * A phase reaches `playing` only from a resolved `play()` promise, or from a media `playing` event on an element that was paused or had ended: a `playing` event during `poster` or `starting-main` is ignored, because a browser can fire it without any playback actually starting. Every asynchronous result carries the load token it was issued under, and a result from an earlier load changes nothing.
 */

import { prefersReducedMotion } from '#lib/utils/motion.ts';
import type { VideoStartMode } from '@openvaa/app-shared';

/**
 * Every phase a video can be in, as seen by the voter.
 */
export const PLAYBACK_PHASES = [
  'idle',
  'loop',
  'loop-paused',
  'poster',
  'starting-main',
  'playing',
  'paused',
  'ended'
] as const;

/**
 * A phase a video can be in, as seen by the voter.
 */
export type PlaybackPhase = (typeof PLAYBACK_PHASES)[number];

/**
 * Why a `play()` call was rejected: `policy` when the browser refused to play without a user gesture, `abort` when a later load or pause interrupted it, `other` for anything else.
 */
export const PLAY_REJECTION_KINDS = ['policy', 'abort', 'other'] as const;

/**
 * Why a `play()` call was rejected.
 */
export type PlayRejectionKind = (typeof PLAY_REJECTION_KINDS)[number];

/**
 * The playback state: the current phase and the token of the current load, which only `load` and `unload` change.
 */
export type PlaybackState = { phase: PlaybackPhase; loadToken: number };

/**
 * The state before any video is loaded.
 */
export const INITIAL_PLAYBACK_STATE: PlaybackState = { phase: 'idle', loadToken: 0 };

/**
 * An event that can move the playback state.
 *
 * `load` carries everything the start decision depends on. `loopRejected`, `playResolved` and `playRejected` carry the load token current when their `play()` call was made. `paused`, `playing` and `ended` mirror the media element's events.
 */
export type PlaybackEvent =
  | {
      type: 'load';
      hasLoop: boolean;
      loopSetting: boolean;
      loopEnvironmentAllowed: boolean;
      startMode: VideoStartMode;
      loopPausedBySession: boolean;
    }
  | { type: 'unload' }
  | { type: 'loopRejected'; token: number }
  | { type: 'toggleLoop' }
  | { type: 'pressPlay' }
  | { type: 'playResolved'; token: number }
  | { type: 'playRejected'; token: number; kind: PlayRejectionKind }
  | { type: 'paused' }
  | { type: 'playing' }
  | { type: 'ended' };

const PRESSABLE: ReadonlySet<PlaybackPhase> = new Set(['poster', 'loop', 'loop-paused', 'paused', 'ended']);
const LOOP_PHASES: ReadonlySet<PlaybackPhase> = new Set(['loop', 'loop-paused']);
const PLAY_BUTTON_PHASES: ReadonlySet<PlaybackPhase> = new Set(['poster', 'loop', 'loop-paused']);

/**
 * Move the playback state by one event.
 *
 * @param state - The current state.
 * @param event - The event.
 * @returns The next state, or `state` itself when the event changes nothing.
 */
export function transition(state: PlaybackState, event: PlaybackEvent): PlaybackState {
  const { phase, loadToken } = state;
  switch (event.type) {
    case 'load':
      return { phase: startPhase(event), loadToken: loadToken + 1 };
    case 'unload':
      return { phase: 'idle', loadToken: loadToken + 1 };
    case 'loopRejected':
      return event.token === loadToken && LOOP_PHASES.has(phase) ? moveTo(state, 'poster') : state;
    case 'toggleLoop':
      if (phase === 'loop') return moveTo(state, 'loop-paused');
      if (phase === 'loop-paused') return moveTo(state, 'loop');
      return state;
    case 'pressPlay':
      return PRESSABLE.has(phase) ? moveTo(state, 'starting-main') : state;
    case 'playResolved':
      return event.token === loadToken && phase === 'starting-main' ? moveTo(state, 'playing') : state;
    case 'playRejected':
      return event.token === loadToken && phase === 'starting-main' && event.kind !== 'abort'
        ? moveTo(state, 'poster')
        : state;
    case 'paused':
      return phase === 'playing' || phase === 'starting-main' ? moveTo(state, 'paused') : state;
    case 'playing':
      return phase === 'paused' || phase === 'ended' ? moveTo(state, 'playing') : state;
    case 'ended':
      return phase === 'playing' ? moveTo(state, 'ended') : state;
  }
}

function moveTo(state: PlaybackState, phase: PlaybackPhase): PlaybackState {
  return { phase, loadToken: state.loadToken };
}

function startPhase(event: Extract<PlaybackEvent, { type: 'load' }>): PlaybackPhase {
  if (event.hasLoop && event.loopSetting) {
    if (!event.loopEnvironmentAllowed) return 'poster';
    return event.loopPausedBySession ? 'loop-paused' : 'loop';
  }
  return event.startMode === 'autoplay' ? 'starting-main' : 'poster';
}

/**
 * Classify the rejection of a `play()` promise by the error's name.
 *
 * @param error - The rejection reason, of any type.
 * @returns `policy` for `NotAllowedError`, `abort` for `AbortError`, `other` for anything else.
 */
export function classifyPlayRejection(error: unknown): PlayRejectionKind {
  const name = errorName(error);
  if (name === 'NotAllowedError') return 'policy';
  if (name === 'AbortError') return 'abort';
  return 'other';
}

function errorName(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { name } = value as { name?: unknown };
  return typeof name === 'string' ? name : undefined;
}

/**
 * The parts of the browser environment that can rule out the waiting loop.
 */
export type LoopEnvironment = { reducedMotion: boolean; saveData: boolean };

/**
 * Read whether the voter prefers reduced motion and whether the browser asks to save data. Both are `false` on the server.
 */
export function readLoopEnvironment(): LoopEnvironment {
  const connection =
    typeof navigator === 'undefined'
      ? undefined
      : (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return { reducedMotion: prefersReducedMotion(), saveData: connection?.saveData === true };
}

/**
 * Whether the waiting loop may play: not when the voter prefers reduced motion or the browser asks to save data.
 *
 * @param env - The environment read by `readLoopEnvironment`.
 */
export function loopEnvironmentAllowed(env: LoopEnvironment): boolean {
  return !env.reducedMotion && !env.saveData;
}

/**
 * Whether the central play button is shown: over the poster and over the waiting loop.
 *
 * @param phase - The current phase.
 */
export function showsPlayButton(phase: PlaybackPhase): boolean {
  return PLAY_BUTTON_PHASES.has(phase);
}

/**
 * Whether the waiting loop is shown, playing or paused.
 *
 * @param phase - The current phase.
 */
export function showsLoop(phase: PlaybackPhase): boolean {
  return LOOP_PHASES.has(phase);
}
