import { log } from '@openvaa/app-shared';
import { isEmptyValue } from '@openvaa/data';
import { untrack } from 'svelte';
import { dataOrThrow } from '#lib/commands/contestant/dataOrThrow.ts';
import { toHexColor } from '#lib/utils/color/toHexColor.ts';
import { normalizeLocalizedName, sameLocalizedName } from '#lib/utils/localizedText.ts';
import { discardContestantDrafts, EDITED_ANSWERS_KEY_STEM } from './contestantDrafts';
import { localStorageState, removePersistedByPrefix } from '../utils/persistedState.svelte';
import type { LocalizedAnswer, ServedEntityType } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { Colors } from '@openvaa/data';
import type {
  CandidateEditableProps,
  EditableEntityColor,
  EditableEntityProperty,
  EditablePropsOf,
  EntityUserData,
  LocalizedAnswers,
  LocalizedEntityData,
  LocalizedEntityNames,
  OrganizationEditableProps,
  SetPropertiesOptions,
  UpdateEntityPropertiesResult,
  WrittenImage,
  WrittenProps
} from '#lib/api/base/dataWriter.type.ts';
import type { PersistedState } from '../utils/persistedState.svelte';
import type {
  EntityUserDataState,
  EntityUserDataStateOptions,
  SaveAnswersResult,
  SaveUserDataResult
} from './entityUserDataState.type';

export { EDITED_ANSWERS_KEY_STEM } from './contestantDrafts';

/**
 * Build the `localStorage` key under which the unsaved answers one signed-in user typed for one entity are persisted. An entity can have several editors, who may share a browser, so the key names the user as well as the entity.
 * @param entity - The entity's type and id.
 * @param userId - The id of the signed-in user.
 */
export function editedAnswersKey({ type, id }: Pick<LocalizedEntityData, 'type' | 'id'>, userId: Id): string {
  return `${EDITED_ANSWERS_KEY_STEM}-${userId}-${type}-${id}`;
}

/**
 * The persisted unsaved answers of one entity, with the key they are stored under.
 */
type EntityDraft = {
  key: string;
  answers: PersistedState<LocalizedAnswers>;
};

/**
 * The staged properties of the loaded entity, of whichever served type it is. Only `setProperty` stages a property, and only one of the loaded entity's type, and `save()` writes the members of that type alone.
 */
type StagedProps = CandidateEditableProps & OrganizationEditableProps;

/**
 * The editable properties that are names. The backend freezes them once the entity is confirmed, so `save()` writes them apart from the other properties.
 */
const NAME_PROPERTIES = [
  'name',
  'shortName',
  'firstName',
  'lastName'
] as const satisfies ReadonlyArray<EditableEntityProperty>;

/**
 * A Svelte 5 class implementation of the composite user-data store of the entity the user edits.
 * Holds all data owned by the user; when reading `current`, it returns a composite of the initial data and any unsaved `Answer`s and properties. The edited `Answer`s are stored in `localStorage` for persistence, under a key that names the entity, so each entity keeps its own draft (the persistence + version bridge is INHERITED from `localStorageState`/`PersistedStateImpl` — this class does NOT own a `#version`; the `{ version, data }` payload lives in `persistedState.svelte.ts`). The edited properties are held in memory alone: a name staged in one session is never restored into a later one, where the entity may have been confirmed since.
 *
 * The public surface is the TYPE `EntityUserDataState` that this class `implements`, which is why the class itself is named `EntityUserDataStateImpl` (the same suffix as `AnswerStateImpl`) — a class sharing the type's name would clash with it — and the consumer entry point is the `entityUserDataState(...)` factory.
 *
 * The public methods are ARROW-FUNCTION FIELDS so they survive being held as `userData.X` on the contestant context and called detached. The reactive members (`current`/`hasUnsaved`/`savedEntityData`/`savedLocalizedNames`/`unsavedQuestionIds`/ `unsavedProperties`) are prototype getters read in-place (this store is NOT spread by any consumer, so prototype getters are safe).
 *
 * @internal Construct via the `entityUserDataState(...)` factory at component init. The constructor installs an `$effect` (reacting to `answersLocked` to clear unsaved edits), so constructing outside an effect context throws `effect_orphan`.
 */
class EntityUserDataStateImpl implements EntityUserDataState {
  #answersLocked: () => boolean;
  #commands: EntityUserDataStateOptions['commands'];
  // A getter, not an instance: the store builds a writer for each read and holds none between them.
  #dataWriter: EntityUserDataStateOptions['dataWriter'];
  #locale: () => string;
  #questionIds: () => ReadonlySet<Id> | undefined;
  #reloadQuestions: (() => Promise<void>) | undefined;

  ////////////////////////////////////////////////////////////////////
  // Internals
  ////////////////////////////////////////////////////////////////////

  // An internal $state for holding the user data loaded from the backend
  #savedData = $state<EntityUserData<true> | undefined>(undefined);

  // The persisted edited answers of the loaded entity. A handle's key is fixed when it is constructed, so loading another entity replaces the handle; it is held raw so that the derived values below follow the replacement.
  #draft = $state.raw<EntityDraft | undefined>(undefined);
  /** The signed-in user the loaded entity's draft belongs to. */
  #userId: Id | undefined;

  // The edited properties of the loaded entity that differ from the saved ones, each in the form it is saved in. Held raw and replaced whole on every change, so what it holds is plain values. It has no storage handle: the properties live in memory alone.
  #staged = $state.raw<StagedProps>({});

  // The tail of the write queue: every write of the store starts once the one before it has settled, so replies arrive in the order the writes were made.
  #writes: Promise<unknown> = Promise.resolve();

  // The stored answers this store has written since the loaded entity was entered, by question id, `null` for an answer it deleted. An `init` of the same entity lays them over the data it is given, because a read that began before one of these writes finished holds the older answer.
  #written: LocalizedAnswers = {};

  // The version of the loaded entity's row that this store's last write answered, kept over an `init` of the same entity for the reason `#written` is, as long as the read is older than it. A reload replaces it.
  #writtenVersion: string | undefined;

  // The version each entity's row answered this store's last stored write of it, by the key of the entity's draft. It outlives the entity's loading, so a write queued for an entity that has been left since carries the version the write before it answered.
  #answeredVersions = new Map<string, string>();

  // A derived value holding the effective user data, including unsaved data
  #current = $derived.by(() => {
    const editedAnswers = this.#draft?.answers.current;
    const { name, shortName, ...stagedOnEntity } = this.#staged;
    if (!this.#savedData) return undefined;
    const {
      entity: { answers = {}, ...rest },
      localizedNames,
      nominations,
      version
    } = this.#savedData;
    // The staged image, colour and person names are shown on the entity. The staged names of an organization are shown by locale, beside it: the entity's own name is one locale's text.
    const entity = {
      ...rest,
      ...stagedOnEntity,
      answers: { ...answers, ...editedAnswers }
    };
    const hasNames = localizedNames !== undefined || name !== undefined || shortName !== undefined;
    // Return clone to prevent mutation of saved data.
    // Use JSON round-trip instead of structuredClone because Svelte 5's $state proxy objects cannot be structurally cloned.
    return JSON.parse(
      JSON.stringify({
        entity,
        localizedNames: hasNames
          ? {
              name: name !== undefined ? name : (localizedNames?.name ?? null),
              shortName: shortName !== undefined ? shortName : (localizedNames?.shortName ?? null)
            }
          : undefined,
        nominations,
        version
      })
    ) as EntityUserData<true>;
  });

  constructor({
    answersLocked,
    commands,
    dataWriter,
    locale,
    questionIds = () => undefined,
    reloadQuestions
  }: EntityUserDataStateOptions) {
    this.#answersLocked = answersLocked;
    this.#commands = commands;
    this.#dataWriter = dataWriter;
    this.#locale = locale;
    this.#questionIds = questionIds;
    this.#reloadQuestions = reloadQuestions;

    // While answers are locked nothing unsaved is kept: the drafted answers of the loaded entity are emptied and its staged properties discarded. Each is written only when it holds something, because a write of an empty value over an empty one would still replace `current` with an equal copy.
    $effect(() => {
      if (!this.#answersLocked()) return;
      // The draft is read tracked, so this runs again when another entity is loaded and clears a draft stored for that entity before the lock. What is cleared is read and written untracked, so the effect depends on nothing it writes.
      const draft = this.#draft;
      untrack(() => {
        if (draft && Object.keys(draft.answers.current).length > 0) draft.answers.set({});
        if (givenProperties(this.#staged).length > 0) this.#staged = {};
      });
    });
  }

  /**
   * A utility for only updating the `entity` part of the user data, with its names by locale and the row's version when they are given.
   */
  #updateEntityData(data: LocalizedEntityData, localizedNames?: LocalizedEntityNames, version?: string): void {
    if (!this.#savedData) throw new Error('Cannot update entity data before user data is loaded');
    this.#savedData = {
      ...this.#savedData,
      entity: data,
      ...(localizedNames && { localizedNames }),
      ...(version !== undefined && { version })
    };
  }

  /**
   * The version the next write of the entity whose draft is stored under `key` carries, read when the write's turn comes: the loaded entity's, which every stored write before it has replaced, or, when the entity has been left or another loaded since, the later of the one the write was asked with and the one this store's last stored write of the entity answered.
   */
  #versionAtTurn(key: string, saved: EntityUserData<true>): string {
    if (this.#isLoaded(key)) return untrack(() => this.#savedData)?.version ?? saved.version;
    const answered = this.#answeredVersions.get(key);
    return answered !== undefined && (compareVersions(answered, saved.version) ?? 0) > 0 ? answered : saved.version;
  }

  /**
   * Hold the version a stored write answered, so that the write queued after it carries it. A version of an entity that is no longer the loaded one is held only for the writes of that entity still queued.
   */
  #recordVersion(key: string, version: string | undefined): void {
    if (version === undefined) return;
    this.#answeredVersions.set(key, version);
    if (!this.#isLoaded(key)) return;
    this.#writtenVersion = version;
    const saved = untrack(() => this.#savedData);
    if (saved) this.#savedData = { ...saved, version };
  }

  /**
   * Read the entity again after a write was refused because its row has changed since it was read, so that it shows what is stored and the next write carries the new version. A failed read keeps the data held, and the next write is refused again until a read succeeds.
   */
  async #reloadAfterChange(key: string): Promise<void> {
    if (!this.#isLoaded(key)) return;
    try {
      await this.reloadEntityData();
    } catch (e) {
      log.warn(`Reload after a changed entity failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  }

  /**
   * Read the questions again after a write was refused for an answer to a question made a draft since they were read, or for one outside a limit of its question, so that the next write leaves the first out and the inputs hold the limit of the second. A failed read keeps the questions held, and the next write that carries the answer is refused again.
   */
  async #reloadQuestionsAfterChange(): Promise<void> {
    try {
      await this.#reloadQuestions?.();
    } catch (e) {
      log.warn(`Reload after a changed question failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    }
  }

  /**
   * A utility for merging the properties a write stored into the existing `entity` and into its names by locale, without replacing either. The property setter returns only what it wrote, so the entity's `id`, its other static fields and its answers are kept from the stored entity.
   */
  #mergeEntityProperties({
    properties,
    localizedNames
  }: Extract<UpdateEntityPropertiesResult, { type: 'saved' }>): void {
    if (!this.#savedData) throw new Error('Cannot update entity data before user data is loaded');
    const saved = this.#savedData;
    const hasNames = saved.localizedNames !== undefined || givenProperties(localizedNames).length > 0;
    this.#savedData = {
      ...saved,
      entity: { ...saved.entity, ...properties },
      ...(hasNames && {
        localizedNames: { name: null, shortName: null, ...saved.localizedNames, ...localizedNames }
      })
    };
  }

  /**
   * Replace the staged values of the properties in `edit` by the ones that differ from the saved data, so that a property handed in as it is saved is no longer staged.
   */
  #stage(edit: StagedProps): void {
    // Read untracked: this writes the staged properties it reads, so an effect that stages a property must not depend on them.
    const saved = untrack(() => this.#savedData);
    if (!saved) throw new Error('Cannot set a property before user data is loaded');
    const staged = { ...untrack(() => this.#staged) };
    for (const property of givenProperties(edit)) delete staged[property];
    this.#staged = { ...staged, ...changedProperties(saved, edit) };
  }

  /**
   * Discard the staged values of the named properties.
   */
  #unstage(properties: ReadonlyArray<EditableEntityProperty>): void {
    const staged = { ...untrack(() => this.#staged) };
    for (const property of properties) delete staged[property];
    this.#staged = staged;
  }

  /**
   * Apply a stored write's reply to the saved entity without replacing the whole entity, which keeps its `id` and static fields (its name, `image`, etc.): the answer setters reply with the stored answers, not the entity. The reply's answers are laid over the saved ones, and an answer sent as `null` that the reply does not hold was deleted, and is removed. The stored value of each sent answer, or `null` for a deleted one, is recorded in `#written`.
   * @param updated - The answers the reply holds.
   * @param sent - The answers the write sent.
   */
  #applyWrite(updated: LocalizedAnswers, sent: LocalizedAnswers): void {
    if (!this.#savedData) throw new Error('Cannot update entity data before user data is loaded');
    const deleted: LocalizedAnswers = Object.fromEntries(deletedQuestionIds(updated, sent).map((id) => [id, null]));
    this.#updateEntityData({
      ...this.#savedData.entity,
      // `LocalizedEntityData.answers` resolves to `Answers & LocalizedAnswers` (the EntityData base intersected with the LocalizedAnswers override). The merge yields a valid `LocalizedAnswers`; cast to the field type.
      answers: layAnswers(this.#savedData.entity.answers, { ...updated, ...deleted }) as LocalizedEntityData['answers']
    });
    for (const questionId of Object.keys(sent))
      if (questionId in updated) this.#written[questionId] = updated[questionId];
    Object.assign(this.#written, deleted);
  }

  /**
   * Run a write once every write queued before it has settled, whether it was stored, failed or threw.
   */
  #enqueue<TResult>(write: () => Promise<TResult>): Promise<TResult> {
    const run = this.#writes.then(write);
    this.#writes = run.catch(() => undefined);
    return run;
  }

  /**
   * Remove from a draft each answer that was sent and that the draft still holds exactly as sent. An answer drafted again while the write was in flight stays drafted.
   */
  #removeSentUnchanged(draft: EntityDraft | undefined, sent: LocalizedAnswers): void {
    if (!draft) return;
    untrack(() =>
      draft.answers.update(({ ...answers }) => {
        for (const [questionId, answer] of Object.entries(sent))
          if (questionId in answers && JSON.stringify(answers[questionId]) === JSON.stringify(answer))
            delete answers[questionId];
        return answers;
      })
    );
  }

  /**
   * The drafted answers to the questions the loaded data holds. An answer to a question hidden since it was drafted, such as one made a draft, would have the whole write refused, so it is left out.
   */
  #toLoadedQuestions(answers: LocalizedAnswers): LocalizedAnswers {
    const questionIds = this.#questionIds();
    if (!questionIds) return answers;
    return Object.fromEntries(Object.entries(answers).filter(([questionId]) => questionIds.has(questionId)));
  }

  /**
   * Whether the entity whose draft is stored under `key` is the loaded one. Asked after an await: another entity may have been loaded, or this one left, while the backend call was in flight, and its result must not be written into another entity's data.
   */
  #isLoaded(key: string): boolean {
    return untrack(() => this.#draft)?.key === key;
  }

  ////////////////////////////////////////////////////////////////////
  // Exported reactive values
  ////////////////////////////////////////////////////////////////////

  #savedEntityData = $derived(this.#savedData?.entity);

  #savedLocalizedNames = $derived(this.#savedData?.localizedNames);

  #unsavedQuestionIds = $derived.by(() => {
    const editedAnswers = this.#draft?.answers.current;
    return editedAnswers ? Object.keys(this.#toLoadedQuestions(editedAnswers)) : [];
  });

  #unsavedProperties = $derived(givenProperties(this.#staged));

  #hasUnsaved = $derived(this.#unsavedQuestionIds.length > 0 || this.#unsavedProperties.length > 0);

  get current(): EntityUserData<true> | undefined {
    return this.#current;
  }

  get hasUnsaved(): boolean {
    return this.#hasUnsaved;
  }

  get savedEntityData(): LocalizedEntityData | undefined {
    return this.#savedEntityData;
  }

  get savedLocalizedNames(): LocalizedEntityNames | undefined {
    return this.#savedLocalizedNames;
  }

  get unsavedQuestionIds(): Array<Id> {
    return this.#unsavedQuestionIds;
  }

  get unsavedProperties(): Array<EditableEntityProperty> {
    return this.#unsavedProperties;
  }

  ////////////////////////////////////////////////////////////////////
  // Exported methods
  ////////////////////////////////////////////////////////////////////

  init = (data: EntityUserData<true>, userId: Id): void => {
    // The drafts another user left in this browser are removed before any is restored, and so is a draft under a key that names no user.
    removePersistedByPrefix('localStorage', `${EDITED_ANSWERS_KEY_STEM}-`, `${EDITED_ANSWERS_KEY_STEM}-${userId}-`);
    this.#userId = userId;
    const key = editedAnswersKey(data.entity, userId);
    // Read untracked: this writes the draft it compares against, so an effect that calls `init` must not depend on it.
    if (untrack(() => this.#draft)?.key !== key) {
      this.#draft = { key, answers: localStorageState(key, {} as LocalizedAnswers) };
      this.#staged = {};
      this.#written = {};
      this.#writtenVersion = undefined;
    } else if (this.#writtenVersion !== undefined && (compareVersions(data.version, this.#writtenVersion) ?? -1) >= 0) {
      // A read at or after this store's last write already holds what it wrote, and anything written since.
      this.#written = {};
      this.#writtenVersion = undefined;
    } else {
      if (Object.keys(this.#written).length > 0) {
        const answers = layAnswers(data.entity.answers, this.#written);
        data = { ...data, entity: { ...data.entity, answers: answers as LocalizedEntityData['answers'] } };
      }
      if (this.#writtenVersion !== undefined) data = { ...data, version: this.#writtenVersion };
    }
    this.#savedData = data;
  };

  leaveEntity = (): void => {
    this.#written = {};
    this.#writtenVersion = undefined;
    this.#savedData = undefined;
    this.#staged = {};
    this.#draft = undefined;
  };

  reset = (): void => {
    this.leaveEntity();
    this.#answeredVersions.clear();
    discardContestantDrafts();
  };

  resetUnsaved = ({ keep }: { keep?: ReadonlyArray<Id> } = {}): void => {
    const draft = this.#draft;
    if (keep?.length && draft) {
      const answers = untrack(() => draft.answers.current);
      draft.answers.set(
        Object.fromEntries(
          Object.entries(answers).filter(([questionId]) => keep.includes(questionId))
        ) as LocalizedAnswers
      );
    } else {
      this.resetAnswers();
    }
    this.#staged = {};
  };

  setAnswer = (questionId: Id, answer: LocalizedAnswer | null): void => {
    const draft = this.#draft;
    if (!draft) throw new Error('Cannot set an answer before user data is loaded');
    draft.answers.update(({ ...answers }) => {
      answers[questionId] = answer;
      return answers;
    });
  };

  deleteAnswer = (questionId: Id): void => {
    if (isEmptyValue(this.#savedData?.entity.answers?.[questionId]?.value)) this.resetAnswer(questionId);
    else this.setAnswer(questionId, null);
  };

  resetAnswer = (questionId: Id): void => {
    this.#draft?.answers.update(({ ...answers }) => {
      delete answers[questionId];
      return answers;
    });
  };

  resetAnswers = (): void => {
    this.#draft?.answers.set({});
  };

  setProperty = <TType extends ServedEntityType, TProperty extends keyof EditablePropsOf<TType>>(
    type: TType,
    property: TProperty,
    value: Exclude<EditablePropsOf<TType>[TProperty], undefined>
  ): void => {
    const loadedType = untrack(() => this.#savedData)?.entity.type;
    if (loadedType !== undefined && loadedType !== type)
      throw new Error(
        `Cannot set a property of an entity of type '${type}' while one of type '${loadedType}' is loaded`
      );
    const edit: Partial<EditablePropsOf<TType>> = {};
    edit[property] = value;
    this.#stage(edit);
  };

  resetProperty = (property: EditableEntityProperty): void => {
    this.#unstage([property]);
  };

  reloadEntityData = async (): Promise<LocalizedEntityData> => {
    // Read untracked: the reload writes the saved data when it settles, so an effect that starts a reload must not depend on it, or it would start another one on every result.
    const saved = untrack(() => this.#savedData);
    if (!saved) throw new Error('Cannot reload entity data before user data is loaded');
    const { type, id } = saved.entity;
    const key = editedAnswersKey(saved.entity, this.#userId ?? '');
    const dataWriter = this.#dataWriter();
    const userData = await dataWriter.getEntityUserData({ type, id, loadNominations: false, locale: this.#locale() });
    if (!userData) throw new Error('Failed to load user data');
    // The names by locale and the row's version are read with the entity and stored with it, so the forms of a name do not part and the next write carries the version read.
    if (this.#isLoaded(key)) {
      this.#updateEntityData(userData.entity, userData.localizedNames, userData.version);
      this.#writtenVersion = undefined;
    }
    return userData.entity;
  };

  answerSaver = (): ((questionIds: ReadonlyArray<Id>) => Promise<SaveAnswersResult>) => {
    // As in `save`, the entity and its draft are taken now, and the drafted answers are read when the write's turn comes.
    const saved = untrack(() => this.#savedData);
    const draft = untrack(() => this.#draft);
    return (questionIds) =>
      saved
        ? this.#enqueue(() => this.#saveAnswersOf(saved, draft, questionIds))
        : Promise.reject(new Error('saveAnswers called before user data loaded'));
  };

  saveAnswers = (questionIds: ReadonlyArray<Id>): Promise<SaveAnswersResult> => this.answerSaver()(questionIds);

  #saveAnswersOf = async (
    saved: EntityUserData<true>,
    draft: EntityDraft | undefined,
    questionIds: ReadonlyArray<Id>
  ): Promise<SaveAnswersResult> => {
    const drafted = this.#toLoadedQuestions(untrack(() => draft?.answers.current) ?? {});
    const sent: LocalizedAnswers = JSON.parse(
      JSON.stringify(
        Object.fromEntries(Object.entries(drafted).filter(([questionId]) => questionIds.includes(questionId)))
      )
    );
    if (Object.keys(sent).length === 0) return { type: 'success' };
    const { type, id } = saved.entity;
    const key = editedAnswersKey({ type, id }, this.#userId ?? '');
    const result = await this.#writeAnswers(key, { type, id }, sent, this.#versionAtTurn(key, saved));
    // A refused or unverified write keeps the draft, so one action saves it again.
    if (result.type !== 'saved') return result;
    this.#removeSentUnchanged(draft, sent);
    return { type: 'success' };
  };

  /**
   * Write answers of an entity over the version given and take in what the write answered.
   *
   * A write refused because the row changed since it was read reads the entity again, and one refused for an answer to a question made a draft since the questions were read, or for one outside a limit of its question, reads the questions again. A write whose read-back could not be validated holds the version it answered and stores nothing else: the caller keeps its draft, since clearing it on the strength of an unverified read-back would discard the editor's typing. A stored write holds its version and, while the entity is the loaded one, applies its reply with `#applyWrite`, which lays the updated answers over the entity's, removes those it deleted, and records them as written.
   * @param key - The key the entity's draft is stored under.
   * @param target - The entity written.
   * @param sent - The answers sent, a copy the caller compares its draft with once they are stored.
   * @param expectedVersion - The version the write carries.
   * @returns `changed`, `answerOutsideLimit` with the question whose answer was refused, `failure` for an unverified answer, `answersLocked`, `storageFull` or `fileTooLarge` as the write answered it, or `saved` with the version the stored write answered.
   */
  async #writeAnswers(
    key: string,
    target: { type: ServedEntityType; id: Id },
    sent: LocalizedAnswers,
    expectedVersion: string
  ): Promise<Exclude<SaveAnswersResult, { type: 'success' }> | { type: 'saved'; version: string }> {
    const result = await dataOrThrow(this.#commands.updateAnswers({ target, answers: sent, expectedVersion }));
    if (result.type === 'changed') {
      await this.#reloadAfterChange(key);
      return { type: 'changed' };
    }
    if (result.type === 'questionsChanged') {
      await this.#reloadQuestionsAfterChange();
      return { type: 'changed' };
    }
    if (result.type === 'answerOutsideLimit') {
      await this.#reloadQuestionsAfterChange();
      return result;
    }
    if (result.type === 'unverified') {
      this.#recordVersion(key, result.version);
      return { type: 'failure' };
    }
    if (result.type === 'answersLocked' || result.type === 'storageFull' || result.type === 'fileTooLarge')
      return result;
    this.#recordVersion(key, result.version);
    if (this.#isLoaded(key)) {
      this.#applyWrite(result.answers, sent);
    }
    return { type: 'saved', version: result.version };
  }

  save = (): Promise<SaveUserDataResult> => {
    // The entity, its draft and its staged properties are taken when the save is asked for, so a save queued while another entity is loaded still writes the entity it was asked for. The drafted answers are read when its turn comes.
    const saved = untrack(() => this.#savedData);
    if (!saved) return Promise.reject(new Error('Save called before user data loaded'));
    const draft = untrack(() => this.#draft);
    const staged = untrack(() => this.#staged);
    return this.#enqueue(() => this.#save({ saved, draft, staged }));
  };

  #save = async ({
    saved,
    draft,
    staged
  }: {
    saved: EntityUserData<true>;
    draft: EntityDraft | undefined;
    staged: StagedProps;
  }): Promise<SaveUserDataResult> => {
    const drafted = untrack(() => draft?.answers.current);
    // A copy of what is sent, against which the draft is compared once the write is stored.
    const answers: LocalizedAnswers | undefined =
      drafted && JSON.parse(JSON.stringify(this.#toLoadedQuestions(drafted)));
    // The target is the entity the save was asked for, by its own type and id.
    const { type, id } = saved.entity;
    const key = editedAnswersKey({ type, id }, this.#userId ?? '');

    // Each write carries the version the write before it answered.
    let version = this.#versionAtTurn(key, saved);

    if (answers && Object.keys(answers).length > 0) {
      const written = await this.#writeAnswers(key, { type, id }, answers, version);
      // A refused write stores nothing of this save and keeps everything unsaved. A failure is returned, not thrown, so that it reaches the caller's `result?.type !== 'success'` branch and the `contestantApp.error.saveFailed` message, while the structured `error` record was already emitted at the adapter. These exits come before the resets below, which would discard the editor's typing on the strength of an unverified read-back.
      if (written.type !== 'saved') return written;
      version = written.version;
    }

    // The names are written in a call of their own, after the other properties. The backend refuses a changed name of a confirmed entity, and it refuses the whole statement that carries one: sent apart, a refused name leaves the image and the colour of the same save stored.
    const nameProperties = { ...staged };
    const otherProperties = { ...staged };
    for (const property of givenProperties(staged))
      if (isNameProperty(property)) delete otherProperties[property];
      else delete nameProperties[property];
    const writes = [otherProperties, nameProperties];

    const savedProperties = new Array<EditableEntityProperty>();
    let nameRefused = false;
    let refused: 'changed' | undefined;
    for (const properties of writes) {
      const given = givenProperties(properties);
      if (given.length === 0) continue;
      const result = await dataOrThrow(
        this.#commands.updateEntityProperties(
          writeOptionsOf({ target: { type, id }, properties, locale: this.#locale(), expectedVersion: version })
        )
      );
      if (result.type === 'nameRefused') {
        // Only a write that carries a name can be refused for one.
        if (!given.some(isNameProperty)) throw new Error('save: a write that carries no name was refused for a name');
        nameRefused = true;
        break;
      }
      if (result.type === 'changed') {
        refused = result.type;
        break;
      }
      // The answers this save has stored stay drafted, and the properties it has not stored stay staged.
      if (result.type === 'answersLocked' || result.type === 'storageFull' || result.type === 'fileTooLarge')
        return result;
      version = result.version;
      this.#recordVersion(key, version);
      savedProperties.push(...given);
      // The property setter returns ONLY the properties it wrote — NOT the whole entity. They are merged into the existing entity so `id` and the other static fields (and any just-merged answers) survive; a wholesale replace here would drop `id` and break the next save's RPC call.
      // What is stored is unstaged at once, so that a later write of this save that rejects leaves only its own properties staged, and a retry does not upload a stored logo again.
      if (this.#isLoaded(key)) {
        this.#mergeEntityProperties(result);
        this.#unstage(given);
      }
    }

    // A property write refused for a changed row leaves the properties it did not store staged. What this save stored is stored: the answers sent are removed from the draft, and the properties stored were unstaged as each was stored.
    if (refused) {
      if (this.#isLoaded(key)) this.#removeSentUnchanged(draft, answers ?? {});
      else draft?.answers.set({});
      await this.#reloadAfterChange(key);
      return { type: 'changed' };
    }

    // Reset only after a save that neither failed nor threw. BOTH resets are skipped on the unverified-answers path above — not just the answers one — because an unverified save leaves the property edits equally unconfirmed. Of the answers, only those sent and still drafted as sent are removed: an answer drafted again while the write was in flight stays drafted.
    if (this.#isLoaded(key)) {
      this.#removeSentUnchanged(draft, answers ?? {});
      // After a refused name the staged names are discarded with what was stored: they can never be saved, and keeping them would keep the entity unsaved for ever.
      if (nameRefused) this.#unstage([...savedProperties, ...NAME_PROPERTIES]);
      else this.#staged = {};
    } else {
      // The saved entity is no longer the loaded one: its own stored draft is cleared, and the loaded entity's draft and staged properties are left alone.
      draft?.answers.set({});
    }

    // Every property the store stages is one the list of the user's entities shows, so any stored property is a listed one.
    return { type: nameRefused ? 'nameRefused' : 'success', listedPropertySaved: savedProperties.length > 0 };
  };
}

/**
 * Create an extended reactive object that holds all data owned by the user. When reading `current`, it returns a composite of the initial data and any unsaved `Answer`s and properties. The edited `Answer`s are stored in `localStorage` for persistence, under a key that names the entity they belong to; the edited properties are held in memory alone.
 * The unsaved data is cleared if answers become locked.
 * Dedicated methods are provided for loading, saving, setting or resetting data.
 * @param options - The getters the store reads; see {@link EntityUserDataStateOptions}.
 */
export function entityUserDataState(options: EntityUserDataStateOptions): EntityUserDataState {
  return new EntityUserDataStateImpl(options);
}

/**
 * The names of the properties an object of editable properties holds a value for.
 * @param properties - The editable properties.
 * @returns The names, in the order the object holds them.
 */
/**
 * The order of two versions of one entity row. A version is the row's `updated_at` as Postgres writes it in JSON, with up to six fractional digits, which `Date.parse` reads only to the millisecond, so the remaining digits are compared on their own.
 * @param version - One version.
 * @param other - The version it is compared with.
 * @returns A negative number when `version` is the earlier, zero when they are the same instant, a positive number when it is the later, and `null` when either is not a timestamp.
 */
export function compareVersions(version: string, other: string): number | null {
  const a = versionInstant(version);
  const b = versionInstant(other);
  if (!a || !b) return null;
  return a.ms !== b.ms ? a.ms - b.ms : a.subMs - b.subMs;
}

/** A version's instant in whole milliseconds and the microseconds beyond them, or `null` for a text that is not a timestamp. */
function versionInstant(version: string): { ms: number; subMs: number } | null {
  const match = /^([^.]*T\d{2}:\d{2}:\d{2})(?:\.(\d+))?(.*)$/.exec(version);
  if (!match) return null;
  const [, seconds, fraction = '', zone] = match;
  const digits = fraction.padEnd(6, '0').slice(0, 6);
  const ms = Date.parse(`${seconds}.${digits.slice(0, 3)}${zone}`);
  if (Number.isNaN(ms)) return null;
  return { ms, subMs: Number(digits.slice(3)) };
}

/**
 * Lay one set of answers over another, leaving out each answer that `over` holds as `null`.
 * @param base - The answers laid over.
 * @param over - The answers laid on top, `null` for an answer to leave out.
 */
function layAnswers(base: LocalizedAnswers | null | undefined, over: LocalizedAnswers): LocalizedAnswers {
  const answers: LocalizedAnswers = { ...base, ...over };
  for (const [questionId, answer] of Object.entries(over)) if (answer === null) delete answers[questionId];
  return answers;
}

/**
 * The questions a stored write deleted: each one it sent as `null` and its reply does not hold.
 * @param updatedAnswers - The answers the reply holds.
 * @param sent - The answers the write sent.
 */
function deletedQuestionIds(updatedAnswers: LocalizedAnswers, sent: LocalizedAnswers): Array<Id> {
  return Object.keys(sent).filter((questionId) => sent[questionId] === null && !(questionId in updatedAnswers));
}

function givenProperties(properties: StagedProps): Array<EditableEntityProperty> {
  return (Object.keys(properties) as Array<EditableEntityProperty>).filter(
    (property) => properties[property] !== undefined
  );
}

/**
 * The part of an edit that differs from the saved data, in the form it is saved in. A name is compared and held normalised, a colour is compared by its hex colour, a person's name is compared and held without surrounding whitespace, and the removal of an image differs only from a stored one. Every value returned is a new plain value, never the object that was handed in, except for an image, which is held as it is.
 * @param saved - The saved data of the loaded entity.
 * @param edit - The edited properties.
 * @returns The properties of the edit that differ from the saved ones. A property that is the same as the saved one is left out.
 */
function changedProperties(saved: EntityUserData<true>, edit: StagedProps): StagedProps {
  const { entity, localizedNames } = saved;
  const changed: StagedProps = {};
  if (edit.image !== undefined && (edit.image !== null || entity.image)) changed.image = edit.image;
  if (edit.name !== undefined) {
    const name = normalizeLocalizedName(edit.name);
    if (!sameLocalizedName(name, localizedNames?.name)) changed.name = name;
  }
  if (edit.shortName !== undefined) {
    const shortName = normalizeLocalizedName(edit.shortName);
    if (!sameLocalizedName(shortName, localizedNames?.shortName)) changed.shortName = shortName;
  }
  if (edit.color !== undefined && comparableColor(edit.color) !== comparableColor(entity.color))
    changed.color = edit.color === null ? null : { normal: edit.color.normal };
  if (edit.firstName !== undefined) {
    const firstName = edit.firstName.trim();
    if (firstName !== ('firstName' in entity ? entity.firstName : '').trim()) changed.firstName = firstName;
  }
  if (edit.lastName !== undefined) {
    const lastName = edit.lastName.trim();
    if (lastName !== ('lastName' in entity ? entity.lastName : '').trim()) changed.lastName = lastName;
  }
  return changed;
}

/**
 * The form two colours are compared in: the default-theme colour as lowercase `#rrggbb`, so that the letter case and the three-digit form of a hex colour make no difference. The colour of the dark theme is not part of it, and a colour with no default-theme colour is no colour.
 * @param color - A stored colour, a staged one, or nothing.
 * @returns The hex colour, the colour as written when it is not one, or `null` for no colour.
 */
function comparableColor(color: Colors | EditableEntityColor | null | undefined): string | null {
  const normal: unknown = color?.normal;
  if (typeof normal !== 'string' || normal === '') return null;
  return toHexColor(normal) ?? normal;
}

/**
 * Whether an editable property is one of the {@link NAME_PROPERTIES}.
 * @param property - The name of the property.
 */
function isNameProperty(property: EditableEntityProperty): boolean {
  return NAME_PROPERTIES.some((nameProperty) => nameProperty === property);
}

/**
 * What a write of staged properties carries: the entity, and those of the properties that its type has. Of a staged image only the file is sent.
 * @param target - The type and id of the entity.
 * @param properties - The staged properties to write.
 * @param locale - The locale the written names are translated to in the result.
 * @param expectedVersion - The version of the entity row the write is made over.
 * @throws An error when a staged image holds no file.
 */
function writeOptionsOf({
  target,
  properties,
  locale,
  expectedVersion
}: {
  target: Pick<LocalizedEntityData, 'type' | 'id'>;
  properties: StagedProps;
  locale: string;
  expectedVersion: string;
}): SetPropertiesOptions {
  const { id } = target;
  const { firstName, lastName, name, shortName, color } = properties;
  const image = properties.image && writtenImageOf(properties.image);
  if (target.type === 'candidate')
    return {
      target: { type: 'candidate', id },
      properties: definedMembers<WrittenProps<CandidateEditableProps>>({ image, firstName, lastName }),
      locale,
      expectedVersion
    };
  return {
    target: { type: 'organization', id },
    properties: definedMembers<WrittenProps<OrganizationEditableProps>>({ image, name, shortName, color }),
    locale,
    expectedVersion
  };
}

/**
 * A staged image as a write carries it.
 * @throws An error when the image holds no file.
 */
function writtenImageOf({ file }: ImageWithFile): WrittenImage {
  if (!file) throw new Error('save: the staged image holds no file');
  return { file };
}

/**
 * An object of optional properties without its members that are `undefined`.
 * @param properties - The properties.
 * @returns A new object holding the members that have a value.
 */
function definedMembers<TProps extends object>(properties: TProps): TProps {
  // Leaving out optional members whose value is `undefined` keeps the object of its type.
  return Object.fromEntries(Object.entries(properties).filter(([, value]) => value !== undefined)) as TProps;
}
