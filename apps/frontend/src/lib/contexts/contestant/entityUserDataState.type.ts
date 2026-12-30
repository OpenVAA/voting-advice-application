import type { LocalizedAnswer, ServedEntityType } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type {
  DataWriter,
  EditableEntityProperty,
  EditablePropsOf,
  EntityUserData,
  LocalizedEntityData,
  LocalizedEntityNames
} from '#lib/api/base/dataWriter.type.ts';
import type { ContestantAppCommands } from '#lib/commands/contestant/contestantAppCommands.type.ts';

/**
 * What the store is built with. Each member is a getter, read when the store needs the value.
 */
export type EntityUserDataStateOptions = {
  /**
   * Whether answers are locked. The unsaved data is cleared while it answers `true`.
   */
  answersLocked: () => boolean;
  /**
   * The Commands the store writes with.
   */
  commands: Pick<ContestantAppCommands, 'updateAnswers' | 'updateEntityProperties'>;
  /**
   * A getter returning a `DataWriter` built for the read that is about to be made.
   */
  dataWriter: () => Pick<DataWriter, 'getEntityUserData'>;
  /**
   * The current locale, used for translating some data when it is fetched.
   */
  locale: () => string;
  /**
   * The ids of the questions the loaded data holds, or `undefined` while none are loaded. A drafted answer to a question outside them, one hidden since it was drafted, is neither saved nor counted as unsaved. Every drafted answer is when this is absent.
   */
  questionIds?: () => ReadonlySet<Id> | undefined;
  /**
   * Read the questions again, after an answer write was refused because an answer sent is to a question made a draft since they were read, or is outside a limit of its question. Once it settles, `questionIds` no longer holds a question made a draft, so the next write leaves its answer out, and the inputs hold the current limits. Without it, every write that carries an answer to a draft is refused until the questions are read some other way.
   */
  reloadQuestions?: () => Promise<void>;
};

/**
 * The result of `saveAnswers`, discriminated by `type`.
 * - `success`: the named answers were stored.
 * - `changed`: the entity changed since it was read, by its editor elsewhere or by an administrator, or a question answered was made a draft. Nothing was stored, the drafts are kept and the entity, or the questions, were read again, so saving again stores them over what is stored now.
 * - `answerOutsideLimit`: the answer to the question `questionId` names is outside one of its limits. Nothing was stored, the drafts are kept and the questions were read again, so the inputs hold the current limit. Saving again is refused until that answer is corrected.
 * - `answersLocked`: the project's answers are locked. Nothing was stored, and the drafts are kept.
 * - `storageFull`: there is no room for a file of the answers. Nothing was stored, and the drafts are kept.
 * - `fileTooLarge`: a file of the answers is larger than its question takes, `maxBytes` at most. Nothing was stored, and the drafts are kept.
 * - `failure`: the write could not be confirmed, and the drafts are kept.
 */
export type SaveAnswersResult =
  | { type: 'success' }
  | { type: 'changed' }
  | { type: 'answerOutsideLimit'; questionId: Id }
  | { type: 'answersLocked' }
  | { type: 'storageFull' }
  | { type: 'fileTooLarge'; maxBytes: number }
  | { type: 'failure' };

/**
 * What `save()` resolves to, discriminated by `type`.
 * - `success`: everything unsaved was stored, and nothing is unsaved.
 * - `nameRefused`: the backend refused a changed name because the entity has been confirmed. The answers and the other properties of the same save were stored, the edited names were discarded, and nothing is unsaved.
 * - `changed`: the entity changed since it was read, by its editor elsewhere or by an administrator. What the save stored before the refusal stays stored; everything else unsaved is kept, and the entity was read again, so saving again stores it over what is stored now.
 * - `answerOutsideLimit`: the answer to the question `questionId` names is outside one of its limits. Nothing of the save was stored, everything unsaved is kept and the questions were read again, so the inputs hold the current limit. Saving again is refused until that answer is corrected.
 * - `answersLocked`: the project's answers are locked. Every drafted answer and every property it did not store is kept.
 * - `storageFull`: there is no room for the image or another file. Every drafted answer and every property it did not store is kept.
 * - `fileTooLarge`: the image or another file is larger than its field takes, `maxBytes` at most. Every drafted answer and every property it did not store is kept.
 * - `failure`: the save could not be confirmed. Every unsaved answer and property it did not store is kept, so the save can be made again.
 */
export type SaveUserDataResult =
  | {
      type: 'success' | 'nameRefused';
      /**
       * Whether a property that the list of the user's entities shows was among those stored: a name, the short name, the image or the colour. When it is `true` that list no longer shows what is stored until it is read again.
       */
      listedPropertySaved: boolean;
    }
  | { type: 'changed' }
  | { type: 'answerOutsideLimit'; questionId: Id }
  | { type: 'answersLocked' }
  | { type: 'storageFull' }
  | { type: 'fileTooLarge'; maxBytes: number }
  | { type: 'failure' };

/**
 * An extended reactive object that holds all data owned by the user. When reading `current`, it returns a composite of the initial data and any unsaved `Answer`s and properties. Dedicated methods are provided for loading, saving, setting or resetting data.
 *
 * NB. Before using the object, its `init` method must be called with the initial `EntityUserData`.
 */
export type EntityUserDataState = {
  /**
   * The effective user data, including any unsaved edits. An unsaved image, colour, first name or last name is shown on `entity`. An unsaved name or short name of an organization is shown in `localizedNames`, by locale, while `entity.name` and `entity.shortName` stay the saved ones in one locale. The value is a plain copy, safe to hand to an input.
   */
  readonly current: EntityUserData<true> | undefined;
  /**
   * Initialize the store with the full `EntityUserData`. The unsaved answers shown are the ones the signed-in user left for the entity the data names: loading another entity brings up that entity's own draft and drops the unsaved properties, while loading the same entity again keeps both, and keeps the answers this store has written since the entity was entered over the data it is given, since a read that began before such a write finished holds the older answer. The drafts any other user left in the browser are removed first, so an editor is never shown, and never saves, unsaved answers someone else typed.
   * @param data - The entity's data.
   * @param userId - The id of the signed-in user.
   */
  init: (data: EntityUserData<true>, userId: Id) => void;
  /**
   * Empty the store of the entity it holds: the saved data and the unsaved properties are dropped, and `current` becomes `undefined`. The entity's persisted unsaved answers are left in the browser, so a later `init` for the same entity shows them again. Call this when the user leaves the entity without logging out.
   */
  leaveEntity: () => void;
  /**
   * Reset all data, including saved data, and remove the persisted unsaved answers of every entity from the browser. Call this when the user logs out.
   */
  reset: () => void;
  /**
   * Reset all unsaved data of the loaded entity, its answers and its properties. Call this when exiting the view where set data has been modified but not saved.
   * @param options.keep - The ids of questions whose drafted answers are kept.
   */
  resetUnsaved: (options?: { keep?: ReadonlyArray<Id> }) => void;

  ////////////////////////////////////////////////////////////
  // Synchronization with backend
  ////////////////////////////////////////////////////////////

  /**
   * Reload the data of the loaded entity from the backend into the store and return it. The entity asked for is the loaded one, by its own type and id. If another entity is loaded, or this one left, before the backend answers, the data is returned without being stored.
   * NB. This does not reload the `User` or `Nomination`s data, they must be included in the data passed to `init`.
   * @returns A `Promise` resolving to `LocalizedEntityData`.
   * @throws An error if no entity is loaded or the data cannot be loaded.
   */
  reloadEntityData: () => Promise<LocalizedEntityData>;
  /**
   * Save all unsaved data of the loaded entity: its unsaved answers first, then its unsaved properties, of which only those that differ from the saved ones are sent. Queued behind any write in flight, it writes the draft as it is when its turn comes. The unsaved data is cleared when the save is stored, and kept when it is refused, fails or throws; of the answers, only those sent and still drafted unchanged are removed.
   * @returns A `Promise` resolving to a {@link SaveUserDataResult}.
   * @throws An error if no entity is loaded, a staged image holds no file, or a write fails for a reason that is not one of the results.
   */
  save: () => Promise<SaveUserDataResult>;
  /**
   * Store the named drafted answers of the loaded entity, and nothing else. Queued behind any write in flight, it writes the draft as it is when its turn comes. Once the write is stored, each named answer is removed from the draft only if the draft still holds what was sent, so text typed during the write stays drafted. A named question with no drafted answer is skipped; with none, nothing is written.
   * @param questionIds - The ids of the questions whose drafted answers are stored.
   * @returns A `Promise` resolving to a {@link SaveAnswersResult}: any result but `success` keeps the drafts.
   * @throws An error if no entity is loaded or the write fails for a reason that is not one of the results.
   */
  saveAnswers: (questionIds: ReadonlyArray<Id>) => Promise<SaveAnswersResult>;
  /**
   * Take a saver of the loaded entity: a function that stores the named drafted answers of the entity loaded when `answerSaver` is called, as `saveAnswers` does, even after that entity was left or another was loaded. The entity and its draft are fixed now; the drafted answers are read when the write's turn comes. A stored write merges into the loaded data only while the entity is still loaded, and removes the sent answers from the entity's own draft in either case.
   * @returns A saver taking the ids of the questions whose drafted answers are stored and resolving to a {@link SaveAnswersResult}. It rejects if no entity was loaded when it was taken, and as `saveAnswers` throws.
   */
  answerSaver: () => (questionIds: ReadonlyArray<Id>) => Promise<SaveAnswersResult>;

  ////////////////////////////////////////////////////////////
  // Answers
  ////////////////////////////////////////////////////////////

  /**
   * Draft an answer to a specific question, or `null` to draft the deletion of its stored answer.
   * @throws An error if no entity is loaded.
   */
  setAnswer: (questionId: Id, answer: LocalizedAnswer | null) => void;
  /**
   * Draft the deletion of the stored answer, or drop the draft when no answer is stored.
   * @throws An error if an answer is stored and no entity is loaded.
   */
  deleteAnswer: (questionId: Id) => void;
  /**
   * Delete an unsaved answer to a specific question.
   * NB. This does not delete the answer in the backend. Use `setAnswer(questionId, null)` for that.
   */
  resetAnswer: (questionId: Id) => void;
  /**
   * Reset all unsaved answers.
   */
  resetAnswers: () => void;

  ////////////////////////////////////////////////////////////
  // Properties
  ////////////////////////////////////////////////////////////

  /**
   * Set an editable property of the loaded entity. The property is unsaved only while its value differs from the saved one: a name is compared with its entries trimmed and its blank entries left out, a colour by its hex colour, and a first or last name without surrounding whitespace, so setting a property to what is saved makes it saved again. The value is copied, and is held in memory alone: it does not survive a reload of the page.
   * @param type - The type of the loaded entity, which decides the properties it has. A type known only as either served type admits only the properties both have: the image.
   * @param property - The name of the property.
   * @param value - The value. `null` clears an organization's name, short name or colour, and removes the stored image when the data is saved; for an entity with no stored image it stages nothing and only drops an unsaved one.
   * @throws An error if no entity is loaded, or if the loaded entity is not of the given type.
   */
  setProperty: <TType extends ServedEntityType, TProperty extends keyof EditablePropsOf<TType>>(
    type: TType,
    property: TProperty,
    value: Exclude<EditablePropsOf<TType>[TProperty], undefined>
  ) => void;
  /**
   * Delete the unsaved value of one editable property.
   * NB. This does not intend to delete the property in the backend.
   */
  resetProperty: (property: EditableEntityProperty) => void;

  ////////////////////////////////////////////////////////////
  // Reactive values
  ////////////////////////////////////////////////////////////

  /**
   * An `Array` of question ids for which there are unsaved answers.
   */
  readonly unsavedQuestionIds: Array<Id>;
  /**
   * An `Array` of names of unsaved properties.
   */
  readonly unsavedProperties: Array<EditableEntityProperty>;
  /**
   * `true` if there are any unsaved data.
   */
  readonly hasUnsaved: boolean;
  /**
   * The saved data of the loaded entity, without unsaved edits.
   */
  readonly savedEntityData: LocalizedEntityData | undefined;
  /**
   * The saved name and short name of the loaded entity by locale, without unsaved edits. `undefined` while no entity is loaded and for an entity type whose names are not stored by locale.
   */
  readonly savedLocalizedNames: LocalizedEntityNames | undefined;
};
