import type { DynamicSettings } from './dynamicSettings.type';

/**
 * How the voter is asked whether to save their answers on the device: `beforeQuestions` asks on a page before the first question page, `popup` in a popup over the question pages that leaves the page usable, and `never` does not ask.
 */
export const ANSWER_SAVING_PROMPT_MODES = ['beforeQuestions', 'popup', 'never'] as const;

/**
 * How the voter is asked whether to save their answers on the device.
 */
export type AnswerSavingPromptMode = (typeof ANSWER_SAVING_PROMPT_MODES)[number];

/**
 * What the days until saved answers are removed are counted from: the project's last election date, or the voter's last change.
 */
export const ANSWER_EXPIRY_STARTS = ['lastElection', 'lastChange'] as const;

/**
 * What the days until saved answers are removed are counted from.
 */
export type AnswerExpiryStart = (typeof ANSWER_EXPIRY_STARTS)[number];

/**
 * When answers saved on the device expire: never, on a day, or a number of days after the last change.
 */
export type AnswerExpiry = { type: 'never' } | { type: 'onDate'; date: Date } | { type: 'afterDays'; days: number };

/**
 * What the expiry of saved answers is resolved from.
 */
export interface AnswerExpiryOptions {
  settings: DynamicSettings['answerSaving'];
  /** The project's election dates as `YYYY-MM-DD`. */
  electionDates: ReadonlyArray<string>;
  /** The current time, in milliseconds. */
  now: number;
}

/**
 * When answers that change now expire.
 */
export function answerExpiry(options: AnswerExpiryOptions): AnswerExpiry {
  const { expireAfterDays, expireFrom } = options.settings;
  if (expireAfterDays === 0) return { type: 'never' };
  if (expireFrom === 'lastChange') return { type: 'afterDays', days: expireAfterDays };
  const date = expiryDay(options);
  return date && date.getTime() > options.now
    ? { type: 'onDate', date }
    : { type: 'afterDays', days: FALLBACK_EXPIRY_DAYS };
}

/**
 * The days after the last change at which answers expire when the project has no election date, or the day of expiry has passed.
 */
export const FALLBACK_EXPIRY_DAYS = 30;

/**
 * The time at which answers last changed at `changedAt` expire, in milliseconds, or `null` for never.
 */
export function answerExpiryTime({
  changedAt,
  ...options
}: Omit<AnswerExpiryOptions, 'now'> & { changedAt: number }): number | null {
  const expiry = answerExpiry({ ...options, now: changedAt });
  if (expiry.type === 'never') return null;
  return expiry.type === 'onDate' ? expiry.date.getTime() : changedAt + expiry.days * DAY_MS;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whether answers last changed at `changedAt` have expired by now.
 */
export function isAnswerExpired({ now, ...options }: AnswerExpiryOptions & { changedAt: number }): boolean {
  const time = answerExpiryTime(options);
  return time !== null && now >= time;
}

/** The start, in local time, of the day that is `expireAfterDays` after the project's last election date. */
function expiryDay({ settings, electionDates }: AnswerExpiryOptions): Date | undefined {
  const last = [...electionDates].sort().at(-1);
  if (!last) return undefined;
  const [year, month, day] = last.slice(0, 10).split('-').map(Number);
  const date = new Date(year, month - 1, day + settings.expireAfterDays);
  return Number.isNaN(date.getTime()) ? undefined : date;
}
