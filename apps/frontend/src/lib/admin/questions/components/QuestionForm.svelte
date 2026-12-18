<!--@component

# Question form

A question as an admin creates or edits it, posted to the page's `save` action.

- **Summary band** (editing): the question's status, its candidate and party answer counts, or Not available when they could not be read, and its read-only external id. A note says when voters see the question.
- **Question text:** the question, short name and description, one input per project locale, the default locale first; the question is required in the default locale. Under each field, a line names the languages it is missing in, as the admin types: always for the question, and for the short name and description once one locale has text. The Before-publishing line lists everything the question lacks before it may be published, by the same rule as the questions list.
- **Type and answers:** the answer type with a hint that follows it; on an answered question a note says what a type change does. A choice type shows its choices, the several-choice and ranking types their limits too, and every other type its own settings. Choices typed in the form survive a switch to another type and back; a switch into a choice type with no choices seeds two empty ones. Allow an explanation and Answer required apply to every type.
- **Category and scope:** the category, each named with its type and marked when a draft; a line says where the chosen category applies; the elections, shown only when the project has more than one, the constituencies, shown only when it has any, and who answers it. A warning names what is checked outside the category's scope.
- **Save row:** the form ends in the kit's `FormActions`: Cancel left of Save question, and above them the messages about the save. It stays at the bottom of the window while the form is on screen and rests after the form's last section once scrolled past. Save question is idle, with the reason No changes to save, while the form equals what it was mounted with, and enabled after any change and after a save over a newer version. Cancel returns to the questions list without asking and writes nothing.
- The form is checked in the browser before it is sent, and again on the server. Field errors are shown on the fields and in an error summary above Save question, which takes focus and links to each field.
- A published question must stay ready to publish: the Before-publishing line then says what a save needs, and a save that would leave it lacking is refused, each reason listed in the error summary with a link to the field it names.
- Editing, the form carries the version the question was loaded with. A save over a newer version is refused: an alert offers Reload question, the form keeps what the admin wrote, carries the newer version, and its button reads Save question again.
- A refused write shows one dismissible alert above Save question naming why; a question deleted meanwhile, or a permission lost, also offers Back to questions. The conflict alert and the error summary cannot be dismissed.
- The page's outcome message, `status`, is shown above Save question as a dismissible copy; the page announces it itself.
- **Semantic changes:** editing a question with answers, or whose answers could not be counted, a save that changes what the stored answers mean first asks in a danger dialog naming the candidate and party answer counts and listing each change. Cancel sends nothing and returns focus to Save question; Save changes sends the form confirmed. After a conflict the changes are judged against the newer question and its counts. The server's own `confirm` reply opens the same dialog with its counts and changes.
- **Leaving:** while the form differs from what it was mounted with, a navigation away is held by a danger dialog. Cancel keeps everything and focuses Save question; Leave without saving goes on. A navigation while a save is pending is not held. Closing or reloading the tab uses the browser's own prompt.

### Properties

- `mode`: `new` or `edit`.
- `question`: the question as the page loaded it, or `null` for a new one.
- `categories`: the project's question categories, in stored order.
- `counts`: the question's candidate and party answer counts, or `null` when unknown.
- `initialCategoryId`: the category a new question starts in, or `null`.
- `elections`: the project's elections.
- `constituencies`: the project's constituencies.
- `form`: what the page's `save` action last answered.
- `onreload`: called after Reload question has re-read the page's data.
- `status`: the page's outcome, shown above Save question, as `FormActions` takes it.
- Any valid attributes of a `<form>` element.

### Usage

```tsx
{#key data.question?.updated_at}
  <QuestionForm mode="edit" question={data.question} categories={data.categories} counts={data.counts} initialCategoryId={null} elections={data.elections} constituencies={data.constituencies} {form} onreload={announceReload} status={outcome ? { message: outcome, key: form } : undefined} />
{/key}
```
-->

<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { ErrorSummary } from '#lib/admin/components/errorSummary/index.ts';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { CheckboxGroup, FormField } from '#lib/admin/components/formField/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { newChoiceId } from '#lib/admin/questions/choiceId.ts';
  import { CATEGORY_TYPE_KEYS, displayName, QUESTION_TYPE_KEYS } from '#lib/admin/questions/labels.ts';
  import { effectiveStatus } from '#lib/admin/questions/listModel.ts';
  import {
    CHOICE_TYPES,
    readQuestionForm,
    rowToFormModel,
    TYPE_SETTING_KEYS,
    validateQuestionModel
  } from '#lib/admin/questions/questionForm.ts';
  import { questionFormErrorMessage } from '#lib/admin/questions/questionFormMessages.ts';
  import { questionRefusalKey } from '#lib/admin/questions/questionRefusals.ts';
  import { questionReadiness } from '#lib/admin/questions/readiness.ts';
  import {
    projectLocaleNames,
    projectLocales,
    readinessMessage,
    readinessReasonList
  } from '#lib/admin/questions/readinessMessages.ts';
  import { FORM_ENTITY_TYPES } from '#lib/admin/questions/scopeFields.ts';
  import { needsConfirmation, semanticDiff } from '#lib/admin/questions/semanticDiff.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { isBlankText } from '#lib/utils/localizedText.ts';
  import { enhance } from '$app/forms';
  import { beforeNavigate, goto, invalidateAll } from '$app/navigation';
  import ChoiceEditor from './ChoiceEditor.svelte';
  import QuestionStatus from './QuestionStatus.svelte';
  import SemanticChanges from './SemanticChanges.svelte';
  import TypeSettings from './TypeSettings.svelte';
  import type { AdminQuestionEditorRow } from '@openvaa/app-shared';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type {
    FormChoice,
    QuestionFormError,
    QuestionFormField,
    QuestionFormModel,
    QuestionType
  } from '#lib/admin/questions/questionForm.ts';
  import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
  import type { CategoryType, SemanticChange } from '#lib/admin/questions/semanticDiff.ts';
  import type { AnswerTotal } from '#lib/api/adminWriter.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { QuestionFormActionResult, QuestionFormProps } from './QuestionForm.type';

  let {
    mode,
    question,
    categories,
    counts,
    initialCategoryId,
    elections,
    constituencies,
    form,
    onreload,
    status,
    ...restProps
  }: QuestionFormProps = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t, getRoute } = ctx;

  const uid = $props.id();

  const LOCALE_CODES = projectLocales();
  const localeNames = $derived(projectLocaleNames(ctx.locale));
  const locales = $derived(LOCALE_CODES.map((code) => ({ code, name: localeNames[code] ?? code })));
  const DEFAULT_LOCALE = LOCALE_CODES[0];

  const QUESTION_TYPES = Object.keys(QUESTION_TYPE_KEYS) as Array<QuestionType>;
  const SINGLE_CHOICE_TYPES: ReadonlyArray<QuestionType> = ['singleChoiceOrdinal', 'singleChoiceCategorical'];

  /** The ids every field's control and error are derived from. ChoiceEditor and TypeSettings take theirs as their `id`, so the error summary links into them. */
  const IDS = {
    name: `${uid}-name`,
    shortName: `${uid}-short-name`,
    info: `${uid}-info`,
    type: `${uid}-type`,
    typeNote: `${uid}-type-note`,
    choices: `${uid}-choices`,
    settings: `${uid}-settings`,
    allowOpen: `${uid}-allow-open`,
    required: `${uid}-required`,
    category: `${uid}-category`,
    elections: `${uid}-elections`,
    constituencies: `${uid}-constituencies`,
    entityTypes: `${uid}-entity-types`,
    save: `${uid}-save`
  } as const;

  /** What the form is filled with when it is mounted: the posted values after a refused save, else the stored question, else a new one. The page remounts the form on every new version, so later changes of these props never overwrite what the admin is writing. */
  const initial = untrack(() => {
    if (form?.type === 'invalid') return form.values;
    const category_id =
      initialCategoryId && categories.some(({ id }) => id === initialCategoryId) ? initialCategoryId : undefined;
    return rowToFormModel(question, { locales: LOCALE_CODES, defaultLocale: DEFAULT_LOCALE, category_id });
  });

  /** The form's contents, read from its inputs on every `input` and `change`. */
  let model = $state<QuestionFormModel>(initial);
  /** The contents the form was mounted with, as canonical JSON. */
  let baseline = $state<string | null>(null);
  /** The choices a ChoiceEditor is mounted with: the stored ones, then those typed before the type last left the choice types. */
  let choiceSnapshot = $state<Array<FormChoice>>(untrack(() => initial.choices));

  let selectedElections = $state<Array<string>>(untrack(() => [...(initial.election_ids ?? [])]));
  let selectedConstituencies = $state<Array<string>>(untrack(() => [...(initial.constituency_ids ?? [])]));
  let selectedEntityTypes = $state<Array<string>>(
    untrack(() =>
      (initial.entity_type ?? []).filter((type) => (FORM_ENTITY_TYPES as ReadonlyArray<string>).includes(type))
    )
  );
  const initialElections = untrack(() => [...(initial.election_ids ?? [])]);

  let formElement = $state<HTMLFormElement | undefined>();

  /** How many saves have been answered or stopped in the browser, so the error summary is mounted, and takes focus, once per refusal. */
  let answered = $state(0);
  let saving = $state(false);
  let browserErrors = $state<Array<QuestionFormError> | null>(null);

  const dirty = $derived(baseline !== null && canonical(model) !== baseline);
  /** Whether the form was mounted with the values of a refused post, which are not the stored question and so may be sent again unchanged. */
  const mountedWithPostedValues = untrack(() => form?.type === 'invalid');

  /** The newer stored question and its counts a save over an older version was refused with; the form then carries that version. */
  let newer = $state<{ row: AdminQuestionEditorRow; counts: AnswerTotal | null } | null>(
    untrack(() => changedOf(form))
  );
  $effect(() => {
    const next = changedOf(form);
    if (next) newer = next;
  });

  let confirmDialog = $state<ConfirmDialog | undefined>();
  /** Set once the semantic changes have been confirmed, for the one submission that follows. */
  let confirmed = $state(false);
  /** The changes and counts the confirmation names. */
  let confirmChanges = $state<Array<SemanticChange>>([]);
  let confirmCounts = $state<AnswerTotal | null>(null);
  /** The server's last `confirm` reply the confirmation was opened for, so each reply opens it once. */
  let confirmReplyShown: QuestionFormActionResult | null = null;

  $effect(() => {
    const reply = form;
    if (reply?.type !== 'confirm' || reply === confirmReplyShown) return;
    confirmReplyShown = reply;
    untrack(() => openConfirmation(reply.changes, reply.counts));
  });

  /** Where a navigation held by the leave guard was going. */
  let pendingLeave = $state<URL | null>(null);
  /** Whether the admin chose to leave without saving, which releases the guard. */
  let leaving = false;
  let leaveDialog = $state<ConfirmDialog | undefined>();

  beforeNavigate((navigation) => {
    if (leaving || saving || !dirty || navigation.type === 'leave') return;
    navigation.cancel();
    if (!navigation.to) return;
    pendingLeave = navigation.to.url;
    leaveDialog?.openModal();
  });

  $effect(() => {
    if (!dirty) return;
    function holdUnload(event: BeforeUnloadEvent): void {
      event.preventDefault();
    }
    window.addEventListener('beforeunload', holdUnload);
    return () => window.removeEventListener('beforeunload', holdUnload);
  });

  const expectedVersion = $derived(newer?.row.updated_at ?? question?.updated_at ?? '');
  const answerTotal = $derived(totalOf(counts));

  const isChoiceType = $derived(model.type !== '' && CHOICE_TYPES.includes(model.type));
  const hasTypeSettings = $derived(model.type !== '' && !SINGLE_CHOICE_TYPES.includes(model.type));

  const storedCategory = $derived(question ? categories.find(({ id }) => id === question.category_id) : undefined);
  const storedStatus = $derived(question ? effectiveStatus(question, storedCategory ?? { draft: false }) : 'draft');

  const answeredNote = $derived(
    mode !== 'edit' || answerTotal === 0
      ? undefined
      : answerTotal === null
        ? t('adminApp.questions.editor.typeAnsweredHintUnknown')
        : t('adminApp.questions.editor.typeAnsweredHint', { total: answerTotal })
  );

  /** The stored choice count a ranking question's note offers as Most ranked, when stored answers rank every former choice and the form adds one. */
  const rankingNote = $derived.by(() => {
    if (mode !== 'edit' || !question || question.type !== 'preferenceOrder' || !answerTotal) return null;
    const stored = question.custom_data ?? {};
    if (stored.minSelections != null || stored.maxSelections != null) return null;
    const storedChoiceCount = question.choices?.length ?? 0;
    return model.choices.length > storedChoiceCount ? { storedChoiceCount } : null;
  });

  /** The languages a localized text is missing in. */
  function missingIn(texts: Record<string, string>): Array<string> {
    return LOCALE_CODES.filter((code) => isBlankText(texts[code]));
  }

  function hasText(texts: Record<string, string>): boolean {
    return Object.values(texts).some((text) => !isBlankText(text));
  }

  function joined(items: ReadonlyArray<string>): string {
    return new Intl.ListFormat(ctx.locale, { type: 'conjunction' }).format(items);
  }

  /** The missing-translation sentence of a field, or undefined when nothing is missing. */
  function missingLine(texts: Record<string, string>): string | undefined {
    const missing = missingIn(texts);
    if (missing.length === 0) return undefined;
    return t('adminApp.questions.editor.translations.missing', {
      languages: joined(missing.map((code) => localeNames[code] || code))
    });
  }

  const nameMissing = $derived(missingLine(model.name));
  const shortNameMissing = $derived(hasText(model.short_name) ? missingLine(model.short_name) : undefined);
  const infoMissing = $derived(hasText(model.info) ? missingLine(model.info) : undefined);
  const choiceMissing = $derived(
    Object.fromEntries(
      model.choices.flatMap(({ key, label }) => {
        const line = missingLine(label);
        return line ? [[key, line]] : [];
      })
    )
  );

  /** Whether the stored question is published, which a save may then not leave lacking what its publish required. */
  const published = $derived(mode === 'edit' && !!question && !question.draft);

  /** What the readiness texts are written with. */
  const readinessOptions = $derived({
    t,
    locale: ctx.locale,
    localeNames,
    questionName: (questionId: string) => questionId
  });

  /** The Before-publishing line: what the form's contents lack, by the list's readiness rule; for a published question, what a save needs. */
  const readiness = $derived.by(() => {
    const reasons = questionReadiness(
      {
        name: model.name,
        short_name: model.short_name,
        info: model.info,
        type: model.type || 'text',
        choices: model.choices.map(({ id, label }) => ({ id, label }))
      },
      LOCALE_CODES
    );
    if (reasons.length === 0) return undefined;
    return published
      ? t('adminApp.questions.readiness.notReadyToSave', { reasons: readinessReasonList(reasons, readinessOptions) })
      : readinessMessage(reasons, readinessOptions);
  });

  const selectedCategory = $derived(categories.find(({ id }) => id === model.category_id));

  function electionName(id: string): string | undefined {
    return elections.find((election) => election.id === id)?.name;
  }

  function constituencyName(id: string): string | undefined {
    return constituencies.find((constituency) => constituency.id === id)?.name;
  }

  function entityTypeLabel(type: string): string {
    return (FORM_ENTITY_TYPES as ReadonlyArray<string>).includes(type)
      ? t(`adminApp.questions.entityTypes.${type as (typeof FORM_ENTITY_TYPES)[number]}`)
      : type;
  }

  /** Where the chosen category applies, when the project or the category has a scope to name. */
  const categoryScope = $derived.by(() => {
    const category = selectedCategory;
    if (!category) return undefined;
    const limitsTypes = (category.entity_type?.length ?? 0) > 0;
    if (!(elections.length > 1 || constituencies.length > 0 || limitsTypes)) return undefined;
    const parts = [
      ...(category.election_ids ?? []).map(electionName),
      ...(category.constituency_ids ?? []).map(constituencyName),
      ...(category.entity_type ?? []).map(entityTypeLabel)
    ].filter((part): part is string => !!part);
    return parts.length > 0
      ? t('adminApp.questions.editor.scope.categoryLimits', { scope: joined(parts) })
      : t('adminApp.questions.editor.scope.categoryAll');
  });

  /** What is checked outside the chosen category's non-empty scope lists. */
  const outsideScope = $derived.by(() => {
    const category = selectedCategory;
    if (!category) return [];
    function outside(checked: ReadonlyArray<string> | null, allowed: ReadonlyArray<string> | null): Array<string> {
      return allowed && allowed.length > 0 ? (checked ?? []).filter((value) => !allowed.includes(value)) : [];
    }
    return [
      ...outside(model.election_ids, category.election_ids).map(electionName),
      ...outside(model.constituency_ids, category.constituency_ids).map(constituencyName),
      ...outside(model.entity_type, category.entity_type).map(entityTypeLabel)
    ].filter((value): value is string => !!value);
  });

  const electionOptions = $derived(
    elections.map(({ id, name }, index) => ({
      value: id,
      label: name,
      id: index === 0 ? `${IDS.elections}-first` : undefined
    }))
  );
  const constituencyOptions = $derived(
    constituencies.map(({ id, name }, index) => ({
      value: id,
      label: name,
      id: index === 0 ? `${IDS.constituencies}-first` : undefined
    }))
  );
  const entityTypeOptions = $derived(
    FORM_ENTITY_TYPES.map((type, index) => ({
      value: type,
      label: entityTypeLabel(type),
      id: index === 0 ? `${IDS.entityTypes}-first` : undefined
    }))
  );
  /** The stored elections, posted unchanged while the project has too few elections to show the group. */
  const hiddenElections = $derived(
    elections.length > 1 ? [] : initialElections.filter((id) => elections.some((election) => election.id === id))
  );

  /** The scope group an `unknownScope` error is shown on: the first one shown. */
  const scopeErrorGroup = $derived(
    elections.length > 1 ? 'elections' : constituencies.length > 0 ? 'constituencies' : 'entityTypes'
  );

  function categoryLabel(category: (typeof categories)[number]): string {
    const params = {
      category: displayName(category.name, ctx.locale, DEFAULT_LOCALE) || t('adminApp.questions.category.untitled'),
      type: t(CATEGORY_TYPE_KEYS[category.category_type])
    };
    return category.draft
      ? t('adminApp.questions.editor.fields.categoryOptionDraft', params)
      : t('adminApp.questions.editor.fields.categoryOption', params);
  }

  const errors = $derived<ReadonlyArray<QuestionFormError>>(
    browserErrors ?? (form?.type === 'invalid' ? form.errors : [])
  );

  function messageOf(error: QuestionFormError): string {
    return questionFormErrorMessage(error, t, localeNames);
  }

  function errorOn(field: QuestionFormField): string | undefined {
    const error = errors.find((candidate) => candidate.field === field);
    return error ? messageOf(error) : undefined;
  }

  function choiceLabelControl(key: string): string {
    return `${IDS.choices}-choice-${key}-label-${DEFAULT_LOCALE}`;
  }

  function choiceValueControl(key: string): string {
    return `${IDS.choices}-choice-${key}-value`;
  }

  /** The control an error summary item moves focus to. */
  function controlOf(error: QuestionFormError): string {
    const { field } = error;
    if (field.startsWith('choice:')) {
      const [, key, part] = field.split(':');
      return part === 'value' ? choiceValueControl(key) : choiceLabelControl(key);
    }
    if (field.startsWith('settings:')) return `${IDS.settings}-setting-${field.slice('settings:'.length)}`;
    switch (field) {
      case 'name':
        return `${IDS.name}-${DEFAULT_LOCALE}`;
      case 'short_name':
        return `${IDS.shortName}-${DEFAULT_LOCALE}`;
      case 'info':
        return `${IDS.info}-${DEFAULT_LOCALE}`;
      case 'type':
        return IDS.type;
      case 'category_id':
        return IDS.category;
      case 'scope':
        return `${IDS[scopeErrorGroup]}-first`;
      default: {
        const first = model.choices[0];
        if (!first) return `${IDS.choices}-choice-add`;
        return error.code === 'scaleFlat' && model.type === 'singleChoiceOrdinal'
          ? choiceValueControl(first.key)
          : choiceLabelControl(first.key);
      }
    }
  }

  /** Where an error's field sits in the form: its section and its place within it. */
  function placeOf(field: QuestionFormField): [number, number] {
    const fixed: ReadonlyArray<QuestionFormField> = ['name', 'short_name', 'info', 'type', 'choices'];
    if (fixed.includes(field)) return [fixed.indexOf(field), 0];
    if (field.startsWith('choice:')) {
      const [, key, part] = field.split(':');
      return [5, model.choices.findIndex((choice) => choice.key === key) * 2 + (part === 'value' ? 1 : 0)];
    }
    if (field.startsWith('settings:'))
      return [6, model.type ? TYPE_SETTING_KEYS[model.type].indexOf(field.slice('settings:'.length)) : 0];
    return [field === 'category_id' ? 7 : 8, 0];
  }

  /** The control a readiness reason of a `notReady` reply moves focus to: the first field it names, in the first locale it names. */
  function readinessControlOf(reason: ReadinessReason): string {
    switch (reason.code) {
      case 'nameMissing':
        return `${IDS.name}-${reason.locales[0]}`;
      case 'fieldMissing':
        return `${reason.field === 'short_name' ? IDS.shortName : IDS.info}-${reason.locales[0]}`;
      case 'choiceLabelsMissing': {
        const locale = reason.locales[0];
        const choice = model.choices.find(({ label }) => !label[locale]?.trim()) ?? model.choices[0];
        return choice ? `${IDS.choices}-choice-${choice.key}-label-${locale}` : `${IDS.choices}-choice-add`;
      }
      default: {
        const first = model.choices[0];
        return first ? choiceLabelControl(first.key) : `${IDS.choices}-choice-add`;
      }
    }
  }

  /** The reasons of a `notReady` reply, one item each, while no error found in the browser replaces them. */
  const notReadyItems = $derived<Array<ErrorSummaryItem>>(
    form?.type === 'notReady' && browserErrors === null
      ? form.reasons.map((reason) => ({
          fieldId: readinessControlOf(reason),
          message: t('adminApp.questions.editor.notReady', {
            reasons: readinessReasonList([reason], readinessOptions)
          })
        }))
      : []
  );

  const summaryItems = $derived<Array<ErrorSummaryItem>>([
    ...[...errors]
      .sort((a, b) => {
        const [sectionA, indexA] = placeOf(a.field);
        const [sectionB, indexB] = placeOf(b.field);
        return sectionA - sectionB || indexA - indexB;
      })
      .map((error) => ({ fieldId: controlOf(error), message: messageOf(error) })),
    ...notReadyItems
  ]);

  const refusalKey = $derived<TranslationKey | undefined>(
    form?.type === 'refused'
      ? questionRefusalKey(form.reason)
      : form?.type === 'malformed'
        ? 'adminApp.questions.errors.writeFailed'
        : undefined
  );
  const refusalOffersBack = $derived(
    form?.type === 'refused' && (form.reason === 'not-found' || form.reason === 'forbidden')
  );

  const saveLabel = $derived(
    mode === 'new'
      ? t('adminApp.questions.editor.create')
      : newer
        ? t('adminApp.questions.editor.saveAgain')
        : t('adminApp.questions.editor.save')
  );

  /** Save question waits for a change, except after a conflict, whose save carries the newer version. */
  const saveIdle = $derived(!dirty && !newer && !mountedWithPostedValues);

  onMount(() => {
    reread();
    baseline = canonical(model);
    if (form?.type === 'saved') focusSave();
  });

  /** Read the form's inputs into the model; a structurally broken read keeps the last model. */
  function reread(): void {
    if (!formElement) return;
    const read = readQuestionForm(new FormData(formElement), LOCALE_CODES);
    if (read) model = read;
  }

  /** Re-read the form on every `input` and `change`. A type switch is handled at the first of the two a browser fires, `input`, while the choices of the type left are still in the form. */
  async function handleChange(event: Event): Promise<void> {
    const previousType = model.type;
    reread();
    if (!(event.target instanceof HTMLSelectElement) || event.target.id !== IDS.type) return;
    if (model.type === previousType) return;
    if (previousType !== '' && CHOICE_TYPES.includes(previousType)) choiceSnapshot = model.choices;
    if (model.type !== '' && CHOICE_TYPES.includes(model.type) && choiceSnapshot.length === 0)
      choiceSnapshot = seededChoices();
    await tick();
    reread();
  }

  /** Two empty choices, the fewest a choice question may have. */
  function seededChoices(): Array<FormChoice> {
    const first = newChoiceId([]);
    const second = newChoiceId([first]);
    return [
      { key: 's0', id: first, label: {}, value: '' },
      { key: 's1', id: second, label: {}, value: '' }
    ];
  }

  async function handleStructureChange(): Promise<void> {
    await tick();
    reread();
  }

  function submit({ cancel }: Parameters<SubmitFunction>[0]): ReturnType<SubmitFunction> {
    // The posted form data is already gathered, so the confirmation is cleared on every path, a cancelled one included.
    const wasConfirmed = confirmed;
    confirmed = false;
    reread();
    const found = validateQuestionModel(model, {
      locales: LOCALE_CODES,
      defaultLocale: DEFAULT_LOCALE,
      categoryIds: categories.map(({ id }) => id),
      scope: { elections, constituencies }
    });
    if (found.length > 0) {
      cancel();
      browserErrors = found;
      answered += 1;
      return;
    }
    browserErrors = null;
    const stored = newer?.row ?? question;
    if (mode === 'edit' && stored && !wasConfirmed) {
      const activeCounts = newer ? newer.counts : counts;
      const storedCategoryType = categoryTypeOf(stored.category_id) ?? 'opinion';
      const changes = semanticDiff({
        stored,
        storedCategoryType,
        model,
        targetCategoryType: categoryTypeOf(model.category_id) ?? storedCategoryType,
        locales: LOCALE_CODES,
        defaultLocale: DEFAULT_LOCALE
      });
      if (needsConfirmation(changes, totalOf(activeCounts))) {
        cancel();
        openConfirmation(changes, activeCounts);
        return;
      }
    }
    saving = true;
    return async ({ result, update }) => {
      try {
        await update({ reset: false });
        if (result.type === 'success') baseline = canonical(model);
      } finally {
        saving = false;
        answered += 1;
      }
    };
  }

  function openConfirmation(changes: Array<SemanticChange>, answerCounts: AnswerTotal | null): void {
    confirmChanges = changes;
    confirmCounts = answerCounts;
    confirmDialog?.openModal();
  }

  async function confirmSave(): Promise<void> {
    confirmed = true;
    await tick();
    formElement?.requestSubmit();
  }

  /** Once the leave dialog has closed: go on to where the navigation was going, or, after Cancel, focus Save question. */
  function handleLeaveClose(): void {
    const target = pendingLeave;
    pendingLeave = null;
    if (leaving && target) {
      if (target.origin === window.location.origin) goto(target);
      else window.location.assign(target);
      return;
    }
    leaving = false;
    focusSave();
  }

  function categoryTypeOf(categoryId: string): CategoryType | undefined {
    return categories.find(({ id }) => id === categoryId)?.category_type;
  }

  function totalOf(answerCounts: AnswerTotal | null): number | null {
    return answerCounts === null ? null : answerCounts.candidates + answerCounts.organizations;
  }

  async function reload(): Promise<void> {
    await invalidateAll();
    onreload?.();
  }

  function saveElement(): HTMLElement | null {
    return document.getElementById(IDS.save);
  }

  function focusSave(): void {
    saveElement()?.focus();
  }

  /** Leave for the questions list, discarding the changes, without the leave dialog. A button, so no modified click can open the list elsewhere and leave the guard released. */
  function cancel(): void {
    leaving = true;
    goto(getRoute.current('AdminAppQuestions'));
  }

  function changedOf(
    reply: QuestionFormActionResult | null | undefined
  ): { row: AdminQuestionEditorRow; counts: AnswerTotal | null } | null {
    return reply?.type === 'changed' && question && reply.current.updated_at !== question.updated_at
      ? { row: reply.current, counts: reply.counts }
      : null;
  }

  function canonical(value: QuestionFormModel): string {
    return JSON.stringify(value);
  }
</script>

{#snippet missingNote(id: string, line: string | undefined)}
  {#if line}
    <p {id} class="small-info gap-xs flex items-start" data-testid="admin-question-editor-missing">
      <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />{line}
    </p>
  {/if}
{/snippet}

<div class="gap-lg flex flex-col">
  {#if mode === 'edit' && question}
    <dl class="rounded-box bg-base-200 p-md gap-md grid" data-testid="admin-question-editor-summary">
      <div class="gap-xs flex flex-col">
        <dt class="font-bold">{t('adminApp.questions.editor.summary.status')}</dt>
        <dd><QuestionStatus status={storedStatus} reasons={[]} id="{uid}-status-readiness" /></dd>
      </div>
      <div class="gap-xs flex flex-col">
        <dt class="font-bold">{t('adminApp.questions.editor.summary.answers')}</dt>
        <dd data-testid="admin-question-editor-answer-counts">
          {counts === null
            ? t('adminApp.questions.answers.unavailable')
            : t('adminApp.questions.editor.summary.answerCounts', {
                candidates: counts.candidates,
                parties: counts.organizations
              })}
        </dd>
      </div>
      <div class="gap-xs flex flex-col">
        <dt class="font-bold">{t('adminApp.questions.fields.externalId')}</dt>
        <dd class="flex flex-col">
          <span>{question.external_id ?? t('adminApp.questions.question.noExternalId')}</span>
          <span class="small-info">{t('adminApp.questions.fields.externalIdHint')}</span>
        </dd>
      </div>
    </dl>
    {#if storedStatus === 'visible'}
      <StatusBanner
        mode="static"
        tone="info"
        message={t('adminApp.questions.editor.liveNote')}
        data-testid="admin-question-editor-live-note" />
    {/if}
  {/if}

  {#if readiness}
    <p id="{uid}-readiness" class="small-info gap-xs flex items-start" data-testid="admin-question-editor-readiness">
      <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />{readiness}
    </p>
  {/if}

  <!-- bind: keep — formElement is a $state single ref; read into the model on every input and submitted again once a change is confirmed -->
  <form
    method="POST"
    action="?/save"
    novalidate
    use:enhance={submit}
    bind:this={formElement}
    oninput={handleChange}
    onchange={handleChange}
    {...concatClass(restProps, 'gap-lg flex flex-col')}
    data-testid="admin-question-editor-form">
    {#if mode === 'edit'}
      <input type="hidden" name="expectedVersion" value={expectedVersion} />
    {/if}
    {#if confirmed}
      <input type="hidden" name="confirmed" value="true" />
    {/if}

    <section class="gap-md flex flex-col" aria-labelledby="{uid}-text">
      <h2 id="{uid}-text">{t('adminApp.questions.editor.sections.text')}</h2>
      <LocalizedField
        id={IDS.name}
        label={t('adminApp.questions.editor.fields.name')}
        name="name"
        {locales}
        values={initial.name}
        multiline
        required
        hint={t('adminApp.questions.editor.fields.nameHint')}
        error={errorOn('name')}
        testIdPrefix="admin-question-editor-name" />
      {@render missingNote(`${IDS.name}-missing`, nameMissing)}
      <LocalizedField
        id={IDS.shortName}
        label={t('adminApp.questions.fields.shortName')}
        name="short_name"
        {locales}
        values={initial.short_name}
        hint={t('adminApp.questions.editor.fields.shortNameHint')}
        error={errorOn('short_name')}
        testIdPrefix="admin-question-editor-short-name" />
      {@render missingNote(`${IDS.shortName}-missing`, shortNameMissing)}
      <LocalizedField
        id={IDS.info}
        label={t('adminApp.questions.fields.info')}
        name="info"
        {locales}
        values={initial.info}
        multiline
        hint={t('adminApp.questions.editor.fields.infoHint')}
        error={errorOn('info')}
        testIdPrefix="admin-question-editor-info" />
      {@render missingNote(`${IDS.info}-missing`, infoMissing)}
    </section>

    <section class="gap-md flex flex-col" aria-labelledby="{uid}-answers">
      <h2 id="{uid}-answers">{t('adminApp.questions.editor.sections.answers')}</h2>
      <FormField
        type="select"
        id={IDS.type}
        label={t('adminApp.questions.editor.fields.type')}
        name="type"
        required
        value={initial.type}
        hint={model.type ? t(`adminApp.questions.editor.typeHints.${model.type}`) : undefined}
        error={errorOn('type')}
        aria-describedby={answeredNote ? IDS.typeNote : undefined}
        data-testid="admin-question-editor-type">
        {#if !initial.type}
          <option value="">{t('adminApp.questions.editor.fields.typePlaceholder')}</option>
        {/if}
        {#each QUESTION_TYPES as type (type)}
          <option value={type}>{t(QUESTION_TYPE_KEYS[type])}</option>
        {/each}
      </FormField>
      {#if answeredNote}
        <p id={IDS.typeNote} class="small-info">{answeredNote}</p>
      {/if}

      {#if isChoiceType}
        <ChoiceEditor
          id={IDS.choices}
          type={model.type as 'singleChoiceOrdinal'}
          choices={choiceSnapshot}
          locales={LOCALE_CODES}
          {localeNames}
          defaultLocale={DEFAULT_LOCALE}
          {errors}
          missingLines={choiceMissing}
          onstructurechange={handleStructureChange} />
      {/if}
      {#if hasTypeSettings}
        {#key model.type}
          <TypeSettings
            id={IDS.settings}
            type={model.type as QuestionType}
            settings={model.settings}
            {errors}
            choiceCount={model.choices.length}
            {rankingNote} />
        {/key}
      {/if}

      <FormField
        type="checkbox"
        id={IDS.allowOpen}
        label={t('adminApp.questions.editor.fields.allowOpen')}
        name="allowOpen"
        checked={initial.allowOpen}
        hint={t('adminApp.questions.editor.fields.allowOpenHint')}
        data-testid="admin-question-editor-allow-open" />
      <FormField
        type="checkbox"
        id={IDS.required}
        label={t('adminApp.questions.editor.fields.required')}
        name="required"
        checked={initial.required}
        hint={t('adminApp.questions.editor.fields.requiredHint')}
        data-testid="admin-question-editor-required" />
    </section>

    <section class="gap-md flex flex-col" aria-labelledby="{uid}-scope">
      <h2 id="{uid}-scope">{t('adminApp.questions.editor.sections.scope')}</h2>
      <FormField
        type="select"
        id={IDS.category}
        label={t('adminApp.questions.editor.fields.category')}
        name="category_id"
        required
        value={initial.category_id}
        hint={t('adminApp.questions.editor.fields.categoryHint')}
        error={errorOn('category_id')}
        data-testid="admin-question-editor-category">
        {#if !initial.category_id}
          <option value="">{t('adminApp.questions.editor.fields.categoryPlaceholder')}</option>
        {/if}
        {#each categories as category (category.id)}
          <option value={category.id}>{categoryLabel(category)}</option>
        {/each}
      </FormField>
      {#if categoryScope}
        <p class="small-info" data-testid="admin-question-editor-category-scope">{categoryScope}</p>
      {/if}

      {#if elections.length > 1}
        <CheckboxGroup
          id={IDS.elections}
          legend={t('adminApp.questions.fields.elections')}
          name="election_ids"
          options={electionOptions}
          bind:selected={selectedElections}
          hint={t('adminApp.questions.editor.scope.hint')}
          error={scopeErrorGroup === 'elections' ? errorOn('scope') : undefined}
          data-testid="admin-question-editor-elections" />
      {:else}
        {#each hiddenElections as id (id)}
          <input type="hidden" name="election_ids" value={id} />
        {/each}
      {/if}

      {#if constituencies.length > 0}
        <CheckboxGroup
          id={IDS.constituencies}
          legend={t('adminApp.questions.fields.constituencies')}
          name="constituency_ids"
          options={constituencyOptions}
          bind:selected={selectedConstituencies}
          scrollable
          hint={t('adminApp.questions.editor.scope.hint')}
          error={scopeErrorGroup === 'constituencies' ? errorOn('scope') : undefined}
          data-testid="admin-question-editor-constituencies" />
      {/if}

      <CheckboxGroup
        id={IDS.entityTypes}
        legend={t('adminApp.questions.fields.entityTypes')}
        name="entity_type"
        options={entityTypeOptions}
        bind:selected={selectedEntityTypes}
        hint={t('adminApp.questions.editor.scope.hint')}
        error={scopeErrorGroup === 'entityTypes' ? errorOn('scope') : undefined}
        data-testid="admin-question-editor-entity-types" />

      {#if outsideScope.length > 0}
        <p class="small-info gap-xs flex items-start" data-testid="admin-question-editor-scope-warning">
          <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />{t(
            'adminApp.questions.editor.scope.outside',
            { values: joined(outsideScope) }
          )}
        </p>
      {/if}
    </section>

    <FormActions
      submitLabel={saveLabel}
      submitId={IDS.save}
      pending={saving}
      submitDisabled={saveIdle}
      submitDisabledReason={t('adminApp.components.formActions.unchanged')}
      onCancel={cancel}
      {status}
      statusLive={false}
      submitTestId="admin-question-editor-save"
      cancelTestId="admin-question-editor-cancel"
      statusTestId="admin-question-editor-status">
      {#snippet messages()}
        {#key answered}
          <ErrorSummary errors={summaryItems} data-testid="admin-question-editor-errors" />
        {/key}
        {#if newer}
          <StatusBanner
            mode="alert"
            tone="warning"
            dismissible={false}
            message={t('adminApp.questions.editor.conflict')}
            data-testid="admin-question-editor-conflict">
            <Button
              type="button"
              class="w-auto"
              text={t('adminApp.questions.editor.reload')}
              onclick={reload}
              data-testid="admin-question-editor-reload" />
          </StatusBanner>
        {/if}
        {#if refusalKey && refusalOffersBack}
          <StatusBanner
            mode="alert"
            tone="error"
            message={t(refusalKey)}
            dismissKey={form}
            focusAfterDismiss={saveElement}
            data-testid="admin-question-editor-refused">
            <Button
              href={getRoute.current('AdminAppQuestions')}
              icon="previous"
              iconPos="left"
              class="w-auto"
              text={t('adminApp.questions.category.back')} />
          </StatusBanner>
        {:else if refusalKey}
          <StatusBanner
            mode="alert"
            tone="error"
            message={t(refusalKey)}
            dismissKey={form}
            focusAfterDismiss={saveElement}
            data-testid="admin-question-editor-refused" />
        {/if}
      {/snippet}
    </FormActions>
  </form>
</div>

<!-- bind: keep — confirmDialog is a $state single ref; opened from the form's submit and on the server's confirm reply -->
<ConfirmDialog
  bind:this={confirmDialog}
  destructive
  title={t('adminApp.questions.editor.confirm.title')}
  confirmLabel={t('adminApp.questions.editor.confirm.confirm')}
  onConfirm={confirmSave}
  onClose={focusSave}
  confirmTestId="admin-question-editor-confirm">
  <p>
    {confirmCounts === null
      ? t('adminApp.questions.editor.confirm.countsUnknown')
      : t('adminApp.questions.editor.confirm.counts', {
          candidates: confirmCounts.candidates,
          parties: confirmCounts.organizations
        })}
  </p>
  <p>{t('adminApp.questions.editor.confirm.listIntro')}</p>
  <SemanticChanges changes={confirmChanges} />
  <p>{t('adminApp.questions.editor.confirm.consequence')}</p>
</ConfirmDialog>

<!-- bind: keep — leaveDialog is a $state single ref; opened by the leave guard while the form has unsaved changes -->
<ConfirmDialog
  bind:this={leaveDialog}
  destructive
  title={t('adminApp.questions.editor.leave.title')}
  confirmLabel={t('adminApp.questions.editor.leave.confirm')}
  onConfirm={() => {
    leaving = true;
  }}
  onClose={handleLeaveClose}
  confirmTestId="admin-question-editor-leave-confirm">
  <p>{t('adminApp.questions.editor.leave.body')}</p>
</ConfirmDialog>
