import { answerExpiry, answerExpiryTime, isAnswerExpired } from '@openvaa/app-shared';
import { VOTER_DATA } from './voterData';
import { localStorageState, sessionStorageState } from '../contexts/utils/persistedState.svelte';
import type { AnswerExpiry, DynamicSettings } from '@openvaa/app-shared';
import type { EventAttributes } from '#lib/analytics/events.schema.ts';
import type { TrackingService } from '../contexts/app/tracking';
import type { PersistedState } from '../contexts/utils/persistedState.svelte';

/** Where the voter's answers are kept: on the device, or until the tab is closed. */
export type AnswerSavingChoice = 'device' | 'session';

/**
 * Where the voter's answers are kept, and the voter's choice of it.
 */
export interface AnswerSavingState {
  /** The voter's choice, or `undefined` while they have not made one. A choice to save made in another tab does not count while this tab holds answers of its own. */
  readonly choice: AnswerSavingChoice | undefined;
  /** Whether the answers are kept on the device now. */
  readonly savesToDevice: boolean;
  /** When answers saved on the device expire, unless the voter changes them again. */
  readonly expiry: AnswerExpiry;
  /**
   * Record the voter's choice, also for later visits, and move what is already answered to where it says.
   * @param from - Where the voter chose.
   */
  choose: (choice: AnswerSavingChoice, from: EventAttributes<'answerSaving_chosen'>['from']) => void;
}

/**
 * Create the state that decides where the voter's answers are kept. Expired data is removed from the device as its handle is created, before anything reads it.
 * @param deps - See {@link AnswerSavingDeps}.
 */
export function answerSavingState(deps: AnswerSavingDeps): AnswerSavingStateImpl {
  return new AnswerSavingStateImpl(deps);
}

interface AnswerSavingDeps {
  /** A getter for the project's `answerSaving` settings. */
  settings: () => DynamicSettings['answerSaving'];
  /** A getter for the dates of all the project's elections, as `YYYY-MM-DD`. It is read before any data is, so it cannot depend on data provided later. */
  electionDates: () => ReadonlyArray<string>;
  /** A getter for whether the project is closed for voters. Its own settings and elections are unknown then. */
  isClosed: () => boolean;
  /** The function that records an analytics event. */
  track: TrackingService['track'];
}

class AnswerSavingStateImpl implements AnswerSavingState {
  #deps: AnswerSavingDeps;
  #handles: Array<SwitchableState<unknown>> = [];
  #deviceChoice: PersistedState<AnswerSavingChoice | null>;
  #sessionChoice: PersistedState<'session' | null>;
  #lastChange: PersistedState<LastChange | null>;
  /** Whether the device held answers when the visit began. They stay there until the voter chooses otherwise, or another tab removes them. */
  #foundOnDevice = $state(false);

  constructor(deps: AnswerSavingDeps) {
    this.#deps = deps;
    this.#deviceChoice = localStorageState<AnswerSavingChoice | null>(CHOICE_KEY, null, { persistDefault: false });
    this.#sessionChoice = sessionStorageState<'session' | null>(CHOICE_KEY, null, { persistDefault: false });
    this.#lastChange = localStorageState<LastChange | null>(LAST_CHANGE_KEY, null, { persistDefault: false });
  }

  get choice(): AnswerSavingChoice | undefined {
    if (this.#sessionChoice.current) return this.#sessionChoice.current;
    const choice = this.#deviceChoice.current ?? undefined;
    return choice === 'device' && this.#holdsTabData ? undefined : choice;
  }

  get savesToDevice(): boolean {
    if (this.choice) return this.choice === 'device';
    if (this.#holdsTabData) return false;
    return (
      this.#deps.settings().saveByDefault ||
      (this.#foundOnDevice && this.#handles.some((handle) => handle.hasDeviceValue))
    );
  }

  get expiry(): AnswerExpiry {
    return answerExpiry(this.#expiryOptions);
  }

  /**
   * Create a handle for one item of the voter's data, kept where the voter's choice says.
   */
  persisted<TValue>(key: string, defaultValue: TValue): PersistedState<TValue> {
    const handle = new SwitchableState(key, defaultValue, this);
    // The time of the last change stays, because the voter's other data is checked against it too.
    if (this.#hasExpired) {
      handle.clearDevice();
      this.#deviceChoice.clear();
    }
    this.#handles.push(handle as unknown as SwitchableState<unknown>);
    if (handle.isOnDevice) {
      this.#foundOnDevice = true;
      // Data stored before its time of change was recorded expires counted from now.
      if (this.#lastChange.current === null && !this.#deps.isClosed()) this.touch();
    }
    return handle;
  }

  choose: AnswerSavingState['choose'] = (choice, from) => {
    const isMove = this.savesToDevice !== (choice === 'device');
    if (isMove) for (const handle of this.#handles) handle.moveTo(choice);
    // What the device holds then belongs to another tab, and so does the choice stored there.
    if (choice === 'device' || isMove) this.#forgetChoice();
    if (choice === 'device') {
      this.#deviceChoice.set('device');
      this.touch();
    } else {
      this.#sessionChoice.set('session');
      // For the tabs opened later, unless the device holds what another tab saves there.
      const isUsedByAnother =
        this.#deviceChoice.current === 'device' || this.#handles.some((handle) => handle.hasDeviceValue);
      if (!isUsedByAnother) this.#deviceChoice.set('session');
    }
    this.#deps.track('answerSaving_chosen', { choice, from });
  };

  /**
   * Remove the voter's data from both storages. A choice the voter has made stays, so that they are not asked again.
   * @param kept - The handles from `persisted` whose data stays.
   */
  clear(kept: ReadonlyArray<object> = []): void {
    const hasChoice = !!this.choice;
    for (const handle of this.#handles) if (!kept.includes(handle)) handle.clear();
    if (!kept.length && !hasChoice) this.#forgetChoice();
  }

  /** Record that the data kept on the device changed now. */
  touch(): void {
    if (!this.savesToDevice) return;
    const { now: changedAt, ...options } = this.#expiryOptions;
    this.#lastChange.set({ changedAt, expiresAt: answerExpiryTime({ ...options, changedAt }) });
  }

  /** Whether this tab holds data that is not on the device. */
  get #holdsTabData(): boolean {
    return this.#handles.some((handle) => handle.hasTabValue);
  }

  #forgetChoice(): void {
    this.#foundOnDevice = false;
    this.#deviceChoice.clear();
    this.#sessionChoice.clear();
    this.#lastChange.clear();
  }

  get #expiryOptions() {
    return { settings: this.#deps.settings(), electionDates: this.#deps.electionDates(), now: Date.now() };
  }

  /** Whether the data on the device has expired: by the project's settings, or while it is closed by the time recorded with the last change. */
  get #hasExpired(): boolean {
    const lastChange = this.#lastChange.current;
    if (!lastChange) return false;
    const { changedAt, expiresAt } = lastChange;
    if (this.#deps.isClosed()) return expiresAt !== null && Date.now() >= expiresAt;
    return isAnswerExpired({ ...this.#expiryOptions, changedAt });
  }
}

/** The storage key of the voter's choice. It is kept on the device, and a choice not to save in the tab too, where it holds whatever other tabs choose. */
const CHOICE_KEY = VOTER_DATA.answerSavingChoice.key;

/** The storage key of the last change of the data kept on the device. */
const LAST_CHANGE_KEY = VOTER_DATA.answersChangedAt.key;

/** The last change of the data kept on the device, in milliseconds. */
interface LastChange {
  changedAt: number;
  /** When the data expires as the settings were at the change, or `null` for never. */
  expiresAt: number | null;
}

/** A persisted value that is kept in `localStorage` or `sessionStorage` as the voter's choice says. */
class SwitchableState<TValue> implements PersistedState<TValue> {
  #defaultValue: TValue;
  #saving: AnswerSavingStateImpl;
  #device: PersistedState<TValue | null>;
  #session: PersistedState<TValue | null>;

  constructor(key: string, defaultValue: TValue, saving: AnswerSavingStateImpl) {
    this.#defaultValue = defaultValue;
    this.#saving = saving;
    this.#device = localStorageState<TValue | null>(key, null, { persistDefault: false });
    this.#session = sessionStorageState<TValue | null>(key, null, { persistDefault: false });
  }

  /** Whether the device holds data other than an empty object. */
  get isOnDevice(): boolean {
    return Object.keys(this.#device.current ?? {}).length > 0;
  }

  /** Whether the device holds any value, an empty object included. */
  get hasDeviceValue(): boolean {
    return this.#device.current !== null;
  }

  /** Whether the tab holds any value, an empty object included. */
  get hasTabValue(): boolean {
    return this.#session.current !== null;
  }

  get current(): TValue {
    return this.#active.current ?? this.#defaultValue;
  }

  get #active(): PersistedState<TValue | null> {
    return this.#saving.savesToDevice ? this.#device : this.#session;
  }

  set = (value: TValue): void => {
    this.#active.set(value);
    this.#saving.touch();
  };

  update = (fn: (current: TValue) => TValue): void => this.set(fn(this.current));

  moveTo(choice: AnswerSavingChoice): void {
    const [from, to] = choice === 'device' ? [this.#session, this.#device] : [this.#device, this.#session];
    if (from.current !== null) to.set(from.current);
    from.clear();
  }

  clearDevice(): void {
    this.#device.clear();
  }

  clear = (): void => {
    this.#device.clear();
    this.#session.clear();
  };
}
