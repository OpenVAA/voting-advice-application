<!--@component

# Contestant app profile basic info page

Shows the basic information of the entity the user edits, a candidate or an organization, some of which is editable.

- The identity section holds the entity's name fields: a candidate's first and last name, or an organization's name and short name by locale. They are editable while the entity is unconfirmed and answers are not locked, and locked otherwise; the section says which, and the words about support in the sentence of a locked name open the support form. The locked info questions follow them.
- Under the name fields, `NameChangeRequest` shows the entity's pending name change request and the administrators' decisions, and offers a request while the names are locked because the entity is confirmed. A request goes to the administrators and never through Save. While an administrator acts as the entity, both are shown read-only.
- The editable section holds the image, an organization's colour and the editable info questions. They are locked only while answers are locked. The editable info questions are grouped under their categories' headings when they span more than one category. Beside the thumbnail of an image that is shown, in the same row, a Trash icon button stages its removal, which a save stores; it is not shown while answers are locked.
- A long-text info answer is stored as it is typed, once typing pauses and when its field is left, with a status line under the field that says whether it is being saved, is saved or could not be saved yet. The question about unsaved changes and Cancel leave such an answer alone only while its draft is what the autosave is storing; a text that could not be saved stays drafted and is stored by the next change or by Save.
- A field that holds an entry it refused, such as a web address that is not one or a ranking its bounds do not accept, keeps Save from storing anything: the button stays focusable but is marked unavailable, the sentence above it names the first such field and describes it, and a press of it moves focus to that field, for a ranking to the ranking's first unranked choice. Leaving the page while a field holds such an entry asks first, and Cancel is offered. Emptying a ranking drafts the deletion of its stored answer, which Save stores.
- One Save button stores every edit of the page. A stored save leads on: to the questions list when the profile is then complete and an opinion question is unanswered, and to the entity's home otherwise. The button's label says which before the save, from the saved data with the draft. A save that fails, one in which the backend refuses a changed name because the entity has been confirmed, one the backend refuses because the entity was changed elsewhere since it was read, and one it refuses because an answer is outside a limit of its question stay on the page: each puts its own sentence into the message region above the button, which is in the document from the start so that the message is announced, and focus returns to the button. A save whose image has no room in what the project's account may store stays on the page in the same way with a sentence of its own, keeps the edits and does not read the answers lock. Any other save that fails first reads the answers lock alone, from the stored settings, unless the refusal itself names the lock: when answers are locked, the page's data is read again and the note that answers can no longer be edited says why in place of the failure, and focus moves to the Return button that replaces Save. Otherwise no load runs again, because a load that reruns after a fault can sign the user out or replace the page, and the page keeps its edits. After a save refused because the entity changed elsewhere, the store has read the entity again and kept the edits, so the page shows the current data under them, and the next press of Save stores them. After a save refused for an answer outside a limit of its question, the message names the question, the questions have been read again so that the fields hold the current limits, and the edits are kept. An autosaved answer refused in either way says so in its status line, which offers a button that saves it again only where the entity changed elsewhere.

Which fields a profile has, and every text that differs between the two entity types, is read from the descriptor of the selected entity's type, or is a text whose key the page builds from that type. Whether a name field is editable is one rule for both types. Both are read from the list of the user's entities, so they are right on the server and before the entity's data is in the store.

### Settings

- `entities.hideIfMissingAnswers`: Affects message shown. The key read is that of the selected entity's type.
- `access.contestantEditing`: `locked` locks every field and removes the Save button.
-->

<script lang="ts">
  import { getCustomData, isLocalizedString, log } from '@openvaa/app-shared';
  import { isPreferenceOrderQuestion } from '@openvaa/data';
  import { tick } from 'svelte';
  import { AutosaveStatus } from '#contestant/components/autosaveStatus/index.ts';
  import { NameChangeRequest } from '#contestant/components/nameChangeRequest/index.ts';
  import { NotEditableNote } from '#contestant/components/notEditableNote/index.ts';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { iconBadgeClass, QuestionInput } from '#lib/components/input/index.ts';
  import PreventNavigation from '#lib/components/preventNavigation/PreventNavigation.svelte';
  import { SuccessMessage } from '#lib/components/successMessage/index.ts';
  import { profileSaveTarget, unansweredQuestionsOf } from '#lib/contestant/tasks/index.ts';
  import { createAnswerAutosave } from '#lib/contestant/utils/answerAutosave.svelte.ts';
  import { entityDescriptorOf, servedEntityTypeOf } from '#lib/contestant/utils/entityDescriptor.ts';
  import { createEntityNotices } from '#lib/contestant/utils/entityNotices.svelte.ts';
  import { isHiddenIfMissingAnswers } from '#lib/contestant/utils/hideIfMissingAnswers.ts';
  import { isNameEditable, isRequiredNameMissing, nameState } from '#lib/contestant/utils/nameRule.ts';
  import { opinionQuestionsStateOf } from '#lib/contestant/utils/opinionQuestionsState.ts';
  import { lockedAfterRefusedSave, rereadPageData } from '#lib/contestant/utils/rereadPageData.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { ContactSupport } from '#lib/dynamic-components/contactSupport/index.ts';
  import { EntityProfileFields } from '#lib/dynamic-components/entityProfileFields/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { goto } from '$app/navigation';
  import type { LocalizedAnswer } from '@openvaa/app-shared';
  import type { Id } from '@openvaa/core';
  import type { AnyQuestionVariant } from '@openvaa/data';
  import type { Snippet } from 'svelte';
  import type { IdentityFieldDescriptor } from '#lib/contestant/utils/entityDescriptor.ts';
  import type { NameState } from '#lib/contestant/utils/nameRule.ts';
  import type { TranslationKey } from '#types/index.ts';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // Read the reactive context getters via contestantCtx.X.
  const contestantCtx = getContestantContext();
  const { getRoute, t, userData } = contestantCtx;
  // appSettings is a reactive accessor — read via contestantCtx.X, never destructure.
  const appSettings = $derived(contestantCtx.appSettings);
  const { pageStyles } = getLayoutContext();

  /** The autosave of the long-text info answers, which are stored as they are typed. */
  const autosave = createAnswerAutosave({ userData });
  /** Whether anything is unsaved that the autosave does not cover: a staged property, or a drafted answer other than what the autosave is storing. */
  const hasUnsavedNotAutosaved = $derived(autosave.hasOtherUnsaved);

  ////////////////////////////////////////////////////////////////////
  // State variables
  ////////////////////////////////////////////////////////////////////

  let bypassPreventNavigation = $state(false);
  let status = $state<ActionStatus>('idle');

  /** What the last save left to say, while it did not lead on to another page: which of the outcomes, and the sentence for it. */
  let saveMessage = $state<
    | {
        outcome: 'failed' | 'name-refused' | 'changed' | 'answer-outside-limit' | 'storage-full' | 'file-too-large';
        text: string;
      }
    | undefined
  >();
  /** The entity whose changed name the backend has refused. A refusal means that the entity has been confirmed, whatever the list of the user's entities says until it is read again. */
  let nameRefusedFor = $state<Id | undefined>();
  /** The element that holds the page's buttons, through which focus is returned to the Save button. */
  let actions = $state<HTMLElement | undefined>();
  /** The element that holds the editable fields, through which focus is moved to the image field once its image is removed. */
  let editableFields = $state<HTMLElement | undefined>();

  /** The inline error of each editable info question's field, by question id: set while the field holds an entry it refused, which is not in the draft. */
  let infoErrors = $state<Record<Id, string | undefined>>({});
  /** The input of each editable info question, by question id, through which focus moves to a field that holds a refused entry. */
  const questionInputs = $state<Record<Id, QuestionInput>>({});
  /** The colour field's inline error, set while it holds an entry it refused. */
  let colorError = $state<string | undefined>();

  ////////////////////////////////////////////////////////////////////
  // The entity's type and the name rule
  ////////////////////////////////////////////////////////////////////

  /** What differs by entity type beyond a text's key. Read from the selected entity, which is known on the server and before the store holds the entity's data. */
  const descriptor = $derived(entityDescriptorOf(contestantCtx.selectedEntity?.type));
  /** The type whose texts the page shows: each text that differs by type alone has a key ending in it. */
  const textType = $derived(servedEntityTypeOf(contestantCtx.selectedEntity?.type));

  /** The selected entity as the name rule reads it: confirmed once a save of its names was refused. */
  const nameRuleEntity = $derived.by(() => {
    const entity = contestantCtx.selectedEntity;
    return entity && entity.id === nameRefusedFor ? { confirmed: true } : entity;
  });

  /** Why the name fields are or are not editable, and whether they are. One rule for every name field of both entity types. */
  const currentNameState = $derived(nameState(nameRuleEntity, contestantCtx.answersLocked, !!contestantCtx.actAs));
  const nameEditable = $derived(isNameEditable(nameRuleEntity, contestantCtx.answersLocked, !!contestantCtx.actAs));

  /** The id of the sentence above the name fields, which is their description. */
  const NAME_NOTE_ID = 'profile-name-note';

  /** Which of the type's two name sentences a name state shows. A name locked by the answers lock has none: the page's note explains it. Nor has a name locked while an administrator acts as the entity: the act-as banner says where names are edited. */
  const NAME_SENTENCE: Record<NameState, 'editable' | 'locked' | undefined> = {
    editable: 'editable',
    'locked-act-as': undefined,
    'locked-confirmed': 'locked',
    'locked-answers': undefined
  };

  /** The sentence above the name fields, if the name state shows one: which of the two it is and its translation key. */
  const nameSentence = $derived.by((): { member: 'editable' | 'locked'; key: TranslationKey } | undefined => {
    const member = NAME_SENTENCE[currentNameState];
    return member ? { member, key: `dynamic.contestantAppBasicInfo.identity.name.${member}.${textType}` } : undefined;
  });

  const lockedInfoQuestions = $derived(contestantCtx.infoQuestions.filter((q) => getCustomData(q).locked));
  const editableInfoQuestions = $derived(contestantCtx.infoQuestions.filter((q) => !getCustomData(q).locked));
  /** The editable info questions under their categories, or none while the context offers fewer than two categories: the headings are shown only for two or more. */
  const editableInfoGroups = $derived(
    contestantCtx.infoQuestionCategories.length > 1
      ? contestantCtx.infoQuestionCategories
          .map((category) => ({
            category,
            questions: editableInfoQuestions.filter((q) => q.category.id === category.id)
          }))
          .filter((g) => g.questions.length > 0)
      : []
  );

  /** Whether the store holds the entity's data. It does not on the server, nor in the browser before the entity's layout has filled it. */
  const entityLoaded = $derived(userData.current !== undefined);

  /** Whether the entity is told that missing answers hide it from voters: the setting's key is that of the entity's type. */
  const hiddenIfMissingAnswers = $derived(
    isHiddenIfMissingAnswers({ entityType: contestantCtx.selectedEntity?.type, appSettings })
  );

  /** The instructions name the opinion questions only for an entity that has some to answer, or whose questions are not loaded yet. */
  const instructions = $derived(
    t(
      opinionQuestionsStateOf({
        questionsReady: contestantCtx.questionsReady,
        questionCount: contestantCtx.opinionQuestions.length
      }) === 'none'
        ? `contestantApp.basicInfo.instructionsNoQuestions.${textType}`
        : `contestantApp.basicInfo.instructions.${textType}`
    )
  );

  /**
   * A member of an object that may not have it, read by its name.
   */
  function memberOf(source: object | undefined, name: string): unknown {
    return source && Object.hasOwn(source, name) ? (source as Record<string, unknown>)[name] : undefined;
  }

  /**
   * The text of a single-line name field: the store's, unsaved edits included, and the listed entity's while the store is empty.
   */
  function singleLineName(property: IdentityFieldDescriptor['property']): string | undefined {
    const value = memberOf(userData.current?.entity, property) ?? memberOf(contestantCtx.selectedEntity, property);
    return typeof value === 'string' ? value : undefined;
  }

  /**
   * The entries by locale of a name field that has one for each locale, unsaved edits included. A plain object, as an `Input` needs its value.
   */
  function localizedName(property: IdentityFieldDescriptor['property']): LocalizedString | undefined {
    const value = memberOf(userData.current?.localizedNames, property);
    return isLocalizedString(value) ? value : undefined;
  }

  /** The values the name fields show. */
  const nameValues = $derived({
    text: { firstName: singleLineName('firstName'), lastName: singleLineName('lastName') },
    byLocale: { name: localizedName('name'), shortName: localizedName('shortName') }
  });

  /** Whether a required name is missing in what the page shows, once the entity's data is in the store. A locked name is never missing. */
  const requiredNameMissing = $derived.by(() => {
    const current = userData.current;
    if (!nameEditable || !current) return false;
    const names = { text: current.entity, byLocale: current.localizedNames ?? {} };
    return descriptor.identityFields.some((field) => isRequiredNameMissing(field, names));
  });

  ////////////////////////////////////////////////////////////////////
  // The name change request
  ////////////////////////////////////////////////////////////////////

  /** The entity's pending name request and decided notices, read as its editor or, in act-as, as an administrator. */
  const notices = createEntityNotices(contestantCtx);

  // Read again whenever the selected entity changes, which it does when act-as starts or ends.
  $effect(() => {
    notices.load();
  });

  ////////////////////////////////////////////////////////////////////
  // Handle saving answers and define submit label and notes
  ////////////////////////////////////////////////////////////////////

  /** How many required info questions have no answer in what the page shows: the saved data with the draft. */
  const shownUnansweredRequiredInfoCount = $derived(
    unansweredQuestionsOf(contestantCtx.requiredInfoQuestions, userData.current?.entity.answers, contestantCtx.locale)
      .length
  );

  let allRequiredFilled = $derived(shownUnansweredRequiredInfoCount === 0 && !requiredNameMissing);

  let canSubmit = $derived(status !== 'loading');

  /** The id of the sentence that says why Save cannot store the page, which describes the button. */
  const SAVE_REASON_ID = 'profile-save-reason';
  /** The id of the sentence about the required fields, which describes Save while one is unanswered. */
  const REQUIRED_INFO_ID = 'profile-required-info';

  /** The first field, in the page's order, that holds an entry it refused: its label and how focus moves to it. Nothing while answers are locked. */
  const invalidField = $derived.by((): { label: string; focus: () => void } | undefined => {
    if (contestantCtx.answersLocked) return undefined;
    if (colorError && descriptor.colorField.offered) {
      return {
        label: t(descriptor.colorField.label),
        focus: () => editableFields?.querySelector<HTMLElement>('[data-testid="profile-color-hex"]')?.focus()
      };
    }
    const question = editableInfoQuestions.find((q) => infoErrors[q.id] || holdsRefusedRanking(q));
    if (!question) return undefined;
    return {
      label: question.name,
      focus: () => questionInputs[question.id]?.focus()
    };
  });

  /**
   * Whether a question is a ranking whose draft holds a ranking its bounds do not accept. A stored ranking that is not drafted does not count.
   */
  function holdsRefusedRanking(question: AnyQuestionVariant): boolean {
    if (!isPreferenceOrderQuestion(question) || !userData.unsavedQuestionIds.includes(question.id)) return false;
    const value = userData.current?.entity.answers?.[question.id]?.value;
    return Array.isArray(value) && value.length > 0 && !question.isAnswered({ value });
  }

  /**
   * Move focus to the field whose refused entry keeps Save from storing the page.
   */
  function focusInvalidField(): void {
    invalidField?.focus();
  }

  /**
   * Where a save would lead, for the label: asked of the entity's task state as it will be once the page's draft is saved, with the required info and the names counted over what the page shows in place of the saved ones. Nothing is decided from a draft while the saved state is not known.
   */
  const prospectiveTarget = $derived.by(() => {
    const saved = contestantCtx.taskState;
    if (!saved.known) return profileSaveTarget(saved);
    return profileSaveTarget(
      contestantCtx.taskStateWith({
        unansweredRequiredInfoCount: shownUnansweredRequiredInfoCount,
        requiredNameMissing
      })
    );
  });

  const submitLabel = $derived.by(() => {
    if (prospectiveTarget.continues && !contestantCtx.answersLocked) {
      return hasUnsavedNotAutosaved ? t('common.saveAndContinue') : t('common.continue');
    }
    return contestantCtx.answersLocked || !hasUnsavedNotAutosaved ? t('common.return') : t('common.saveAndReturn');
  });

  /** The label of the button that removes the image, which names a candidate's portrait or an organization's logo, while an image is shown and can be removed. */
  const imageRemoveLabel = $derived(
    contestantCtx.answersLocked || !userData.current?.entity.image
      ? undefined
      : t(`contestantApp.basicInfo.removeImage.${textType}`)
  );

  /**
   * Stage the removal of the image. The Trash goes with the image, so focus moves to the image field's upload button.
   */
  async function handleImageRemove(): Promise<void> {
    stageImage(null);
    await tick();
    editableFields
      ?.querySelector<HTMLElement>('[data-testid="profile-image-upload"] [data-testid="input-image-upload"]')
      ?.focus();
  }

  /**
   * Stage an image of the loaded entity, of whichever type it is, or the removal of the stored one.
   */
  function stageImage(image: ImageWithFile | null): void {
    const type = userData.current?.entity.type;
    if (type) userData.setProperty(type, 'image', image);
  }

  /** Stage a chosen or edited image. A value with no file is the stored image, with nothing to stage. */
  function handleImageInputChange(value: unknown): void {
    const image = value as ImageWithFile | null | undefined;
    if (!image?.file) {
      userData.resetProperty('image');
      return;
    }
    stageImage(image);
  }

  /**
   * Hand an edited name field to the store, as a plain value: a multilingual `Input` emits the object it edits in place. A field is staged only as a name of the loaded entity's own type: a candidate's first or last name as text, an organization's name or short name by locale.
   */
  function handleNameChange(property: IdentityFieldDescriptor['property'], value: unknown): void {
    const type = userData.current?.entity.type;
    const plain = $state.snapshot(value);
    if (type === 'candidate' && (property === 'firstName' || property === 'lastName')) {
      if (typeof plain === 'string') userData.setProperty(type, property, plain);
    } else if (type === 'organization' && (property === 'name' || property === 'shortName')) {
      if (plain === null || isLocalizedString(plain)) userData.setProperty(type, property, plain);
    }
  }

  /**
   * Hand an edited colour to the store: the one colour the user chose, or none. Only an organization has a colour.
   */
  function handleColorChange(value: unknown): void {
    if (userData.current?.entity.type !== 'organization') return;
    userData.setProperty('organization', 'color', typeof value === 'string' ? { normal: value } : null);
  }

  /**
   * Draft an answer chosen in an info question's input. An emptied ranking drafts the deletion of its stored answer, or drops its draft when none is stored.
   */
  function handleQuestionInputChange({ value, question }: { value: unknown; question: AnyQuestionVariant }): void {
    if (isPreferenceOrderQuestion(question) && Array.isArray(value) && value.length === 0) {
      userData.deleteAnswer(question.id);
      return;
    }
    const answer = { value } as LocalizedAnswer;
    userData.setAnswer(question.id, answer);
  }

  /** The label the page's logged failures start with. */
  const LOG_LABEL = '[Contestant app profile page]';

  /**
   * Save every edit of the page, and lead on to the next page when it was stored. A save that was not stored whole stays on the page and says why.
   */
  async function handleSubmit(): Promise<void> {
    if (!canSubmit || invalidField) {
      log.debug('[Contestant app profile page]: handleSubmit called when the page cannot be saved');
      return;
    }
    status = 'loading';
    saveMessage = undefined;
    // A rejection's message can hold the backend's own text, so it is logged and never shown.
    const result = await userData.save().catch((e) => {
      log.error(`[Contestant app profile page] Error saving userData: ${e?.message}`);
      return undefined;
    });
    if (result?.type === 'success') {
      // The list of the user's entities is read again so that it shows what is stored: the menu's title, and whether the entity is confirmed. A failure of the re-read is not a failed save.
      if (result.listedPropertySaved) await rereadPageData(LOG_LABEL);
      status = 'success';
      // The target is asked only now, of the state the save and the list's re-read left.
      goto(getRoute.current(profileSaveTarget(contestantCtx.taskState).route));
      return;
    }
    // The question a refused answer was given to, which the message names.
    const outsideLimit =
      result?.type === 'answerOutsideLimit'
        ? contestantCtx.dataRoot.questions.find(({ id }) => id === result.questionId)
        : undefined;
    if (result?.type === 'changed') {
      // The store has read the entity again and kept the edits; the next save is made over the version it read.
      saveMessage = { outcome: 'changed', text: t('contestantApp.common.changedElsewhere') };
      status = 'idle';
    } else if (outsideLimit) {
      saveMessage = {
        outcome: 'answer-outside-limit',
        text: t('contestantApp.common.answerOutsideLimit', { question: outsideLimit.name })
      };
      status = 'idle';
    } else if (result?.type === 'nameRefused') {
      nameRefusedFor = contestantCtx.selectedEntity?.id;
      saveMessage = { outcome: 'name-refused', text: t(`contestantApp.error.nameLocked.${textType}`) };
      await rereadPageData(LOG_LABEL);
      status = 'idle';
    } else if (result?.type === 'storageFull') {
      saveMessage = { outcome: 'storage-full', text: t('contestantApp.error.storageFull') };
      status = 'error';
    } else if (result?.type === 'fileTooLarge') {
      // The limit in megabytes, rounded down, as the displayed locale writes numbers.
      const maxFilesize = new Intl.NumberFormat(contestantCtx.locale, { maximumFractionDigits: 2 }).format(
        Math.floor((result.maxBytes / (1024 * 1024)) * 100) / 100
      );
      saveMessage = { outcome: 'file-too-large', text: t('contestantApp.error.fileTooLarge', { maxFilesize }) };
      status = 'error';
    } else {
      // The database refuses the write without naming the lock where a row it hides answers with no row, so the lock is then asked of the stored settings alone, and the page's data is read again only when answers are locked.
      await lockedAfterRefusedSave({ refusedByLock: result?.type === 'answersLocked', logLabel: LOG_LABEL });
      if (contestantCtx.answersLocked) {
        // The note says why the save was not stored, so no failure is said.
        status = 'idle';
      } else {
        saveMessage = { outcome: 'failed', text: t('contestantApp.error.saveFailed') };
        status = 'error';
      }
    }
    // The button was disabled while the save ran, which can cost it its focus. While answers are locked the Return button stands in its place.
    await tick();
    actions?.querySelector<HTMLElement>('[data-testid="profile-submit"], [data-testid="profile-return"]')?.focus();
  }

  /**
   * Handle cancel button click.
   */
  function handleCancel(): void {
    bypassPreventNavigation = true;
    userData.resetUnsaved({ keep: autosave.coveredIds });
    goto(getRoute.current('ContestantAppEntityHome')).then(() => (bypassPreventNavigation = false));
  }

  /**
   * Reset saved answers when leaving the page.
   */
  function handleNavigationConfirm(): void {
    userData.resetUnsaved({ keep: autosave.coveredIds });
  }

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  pageStyles.use({ drawer: { background: 'bg-base-200' } });

  const subheadingClass = 'text-lg mt-lg mb-md mx-md';
</script>

<PreventNavigation
  active={() => !bypassPreventNavigation && (hasUnsavedNotAutosaved || !!invalidField) && !contestantCtx.answersLocked}
  onConfirm={handleNavigationConfirm} />

<!-- One editable info question -->
{#snippet infoQuestionItem(question: AnyQuestionVariant)}
  {@const answer = userData.current?.entity.answers?.[question.id]}
  {@const longText = getCustomData(question).longText}
  <div data-testid="contestant-profile-info-item">
    <QuestionInput
      {question}
      {answer}
      bind:error={infoErrors[question.id]}
      bind:this={questionInputs[question.id]}
      locked={contestantCtx.answersLocked}
      onShadedBg
      commitOn={longText ? 'input' : undefined}
      onChange={longText
        ? ({ value }) => autosave.stage(question.id, { value } as LocalizedAnswer)
        : handleQuestionInputChange} />
    {#if longText}
      <AutosaveStatus
        status={autosave.status(question.id)}
        questionName={question.name}
        onSaveAgain={() => autosave.saveAgain(question.id)} />
    {/if}
  </div>
{/snippet}

<!-- The section of the entity's names and the locked info questions -->
{#snippet identityFrame(fields: Snippet)}
  <section
    class="mt-lg self-stretch"
    data-testid="contestant-profile-identity"
    data-entity-type={contestantCtx.selectedEntity?.type}
    data-name-state={currentNameState}
    data-entity-loaded={entityLoaded ? 'true' : 'false'}>
    <h2 class={subheadingClass} lang={overrideLang(`dynamic.contestantAppBasicInfo.identity.title.${textType}`)}>
      {t(`dynamic.contestantAppBasicInfo.identity.title.${textType}`)}
    </h2>
    {#if nameSentence?.member === 'locked'}
      <ContactSupport
        sentence={nameSentence.key}
        action="form"
        id={NAME_NOTE_ID}
        lang={overrideLang(nameSentence.key)}
        class="mx-md text-start"
        data-testid="contestant-profile-name-note" />
    {:else if nameSentence}
      <p
        class="mx-md"
        id={NAME_NOTE_ID}
        lang={overrideLang(nameSentence.key)}
        data-testid="contestant-profile-name-note">
        {t(nameSentence.key)}
      </p>
    {/if}
    {#if lockedInfoQuestions.length}
      <p class="mx-md mt-md" lang={overrideLang('dynamic.contestantAppBasicInfo.identity.lockedInfo')}>
        {t('dynamic.contestantAppBasicInfo.identity.lockedInfo')}
      </p>
    {/if}
    {@render fields()}
    <NameChangeRequest
      type={textType}
      currentNames={nameValues}
      nameState={currentNameState}
      editingLocked={contestantCtx.answersLocked}
      {notices}
      requestNameChange={contestantCtx.requestNameChange}
      onStale={() => rereadPageData(LOG_LABEL)}
      class="mt-md" />
  </section>
{/snippet}

<!-- The locked info questions, after the single-line name fields -->
{#snippet lockedInfoRows()}
  {#each lockedInfoQuestions as question (question.id)}
    {@const answer = userData.current?.entity.answers?.[question.id]}
    <QuestionInput
      {question}
      {answer}
      locked
      onShadedBg
      disableMultilingual
      placeholder={t(`dynamic.contestantAppBasicInfo.identity.emptyPlaceholder.${textType}`)} />
  {/each}
{/snippet}

<!-- The Trash beside the thumbnail of an image that can be removed -->
{#snippet imageRemoveAction()}
  {#if imageRemoveLabel}
    <Button
      variant="icon"
      icon="trash"
      text={imageRemoveLabel}
      onclick={handleImageRemove}
      color="warning"
      tight
      data-testid="profile-image-remove" />
  {/if}
{/snippet}

<!-- The section of the editable data: the image, an organization's colour and the editable info questions -->
{#snippet editableFrame(fields: Snippet)}
  <section class="mt-lg self-stretch">
    <h2 class={subheadingClass}>{t('contestantApp.basicInfo.editableInfos.title')}</h2>

    <div class="gap-md flex flex-col" bind:this={editableFields}>
      {@render fields()}

      <!-- Grouped under category headings when the questions span two or more categories, a flat list otherwise -->
      {#if editableInfoGroups.length > 1}
        {#each editableInfoGroups as group (group.category.id)}
          <section
            class="gap-md flex flex-col"
            aria-labelledby="profile-info-category-{group.category.id}"
            data-testid="contestant-profile-info-category">
            <h3
              id="profile-info-category-{group.category.id}"
              class="mt-md mx-md text-base font-bold"
              data-testid="contestant-profile-info-category-heading">
              {group.category.name}
            </h3>
            <!-- {#each}: keyed — QuestionInput carries per-item interactive state (bind:value, focus, uncommitted draft); positional reuse on reorder/filter would corrupt state across questions -->
            {#each group.questions as question (question.id)}
              {@render infoQuestionItem(question)}
            {/each}
          </section>
        {/each}
      {:else}
        <!-- {#each}: keyed — QuestionInput carries per-item interactive state (bind:value, focus, uncommitted draft); positional reuse on reorder/filter would corrupt state across questions -->
        {#each editableInfoQuestions as question (question.id)}
          {@render infoQuestionItem(question)}
        {/each}
      {/if}
    </div>
  </section>
{/snippet}

<MainContent title={t('contestantApp.basicInfo.title')}>
  {#snippet note()}
    {#if contestantCtx.answersLocked}
      <NotEditableNote reason="answersLocked" data-testid="contestant-answers-locked-warning">
        {#if contestantCtx.unansweredRequiredInfoQuestions?.length !== 0 || (hiddenIfMissingAnswers && contestantCtx.unansweredOpinionQuestions?.length !== 0)}
          {t('contestantApp.common.isHiddenBecauseMissing')}
        {/if}
      </NotEditableNote>
    {:else if contestantCtx.taskState.allComplete}
      <SuccessMessage inline message={t('contestantApp.common.fullyCompleted')} />
    {/if}
  {/snippet}

  <p class="text-center">{instructions}</p>

  <!-- The entity's names and the locked info questions, then the editable data -->
  <EntityProfileFields
    type={textType}
    values={nameValues}
    {nameEditable}
    onShadedBg
    nameNoteId={nameSentence ? NAME_NOTE_ID : undefined}
    onNameChange={handleNameChange}
    color={{
      value: userData.current?.entity.color?.normal,
      onChange: handleColorChange,
      locked: contestantCtx.answersLocked,
      onErrorChange: (error) => (colorError = error)
    }}
    image={{
      value: userData.current?.entity.image,
      onChange: handleImageInputChange,
      locked: contestantCtx.answersLocked,
      action: imageRemoveAction
    }}
    lockedRows={lockedInfoQuestions.length ? lockedInfoRows : undefined}
    {identityFrame}
    {editableFrame} />

  <!-- Submit button and error messages -->

  {#snippet primaryActions()}
    {#if !contestantCtx.answersLocked}
      {@const requiredInfoHidden = status === 'loading' || allRequiredFilled}
      <div
        id={REQUIRED_INFO_ID}
        class="mx-md mb-lg mt-md transition-opacity"
        class:opacity-0={requiredInfoHidden}
        aria-hidden={requiredInfoHidden ? 'true' : undefined}>
        <Icon name="required" class="{iconBadgeClass} text-warning" /><span class="sr-only"
          >{t('common.required')}</span>
        {t('contestantApp.basicInfo.requiredInfo')}
      </div>
    {/if}

    <!-- The message of a save that stayed on the page. The region is always rendered, so that a message put into it is announced. -->
    <div role="alert" data-testid="profile-save-message" data-outcome={saveMessage?.outcome}>
      {#if saveMessage?.outcome === 'changed'}
        <ErrorMessage inline message={saveMessage.text} class="mb-lg mt-md" data-testid="contestant-save-changed" />
      {:else if saveMessage}
        <ErrorMessage inline message={saveMessage.text} class="mb-lg mt-md" />
      {/if}
    </div>

    <div class="grid w-full justify-items-center" bind:this={actions}>
      {#if !contestantCtx.answersLocked}
        {#if invalidField}
          <p id={SAVE_REASON_ID} class="mx-md mb-md text-center" data-testid="profile-save-reason">
            {t('contestantApp.basicInfo.invalidField', { field: invalidField.label })}
          </p>
        {/if}
        <Button
          text={submitLabel}
          onclick={handleSubmit}
          disabled={!canSubmit || !!invalidField}
          disabledReasonId={invalidField ? SAVE_REASON_ID : undefined}
          onDisabledPress={focusInvalidField}
          aria-describedby={allRequiredFilled || status === 'loading' ? undefined : REQUIRED_INFO_ID}
          loading={status === 'loading'}
          loadingText={t('common.saving')}
          type="submit"
          data-testid="profile-submit"
          variant="main"
          icon="next" />
        <Button
          text={t('common.cancel')}
          disabled={!hasUnsavedNotAutosaved && !invalidField}
          onclick={handleCancel}
          color="warning"
          data-testid="profile-cancel" />
      {:else}
        <Button
          text={t('common.return')}
          href={getRoute.current('ContestantAppEntityHome')}
          variant="main"
          data-testid="profile-return" />
      {/if}
    </div>
  {/snippet}
</MainContent>
