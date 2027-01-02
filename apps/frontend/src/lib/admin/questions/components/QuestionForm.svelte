<!--@component

# Question form

A question as an admin creates or edits it, posted to the page's `save` action.

- **Summary band** (editing): the question's status, its candidate and party answer counts, or Not available when they could not be read, and its read-only external id. A note says when voters see the question.
- **Question text:** the question, short name and description, one input per project locale, the default locale first; the question is required in the default locale. Under each field, a line names the languages it is missing in, as the admin types: always for the question, and for the short name and description once one locale has text. The Before-publishing line lists everything the question lacks before it may be published, by the same rule as the questions list.
- **Type and answers:** the answer type with a hint that follows it; on an answered question a note says what a type change does. A choice type shows its choices, the several-choice and ranking types their limits too, and every other type its own settings. Choices typed in the form survive a switch to another type and back; a switch into a choice type with no choices seeds two empty ones. Allow an explanation and Answer required apply to every type.
- **Shared choices:** a scale whose choices other questions have too asks whether an edit goes to all of them. Such a save changes them together, and the confirmation counts the answers to all.
- **Category and scope:** the category, each named with its type and marked when a draft; a line says where the chosen category applies; the elections, shown only when the project has more than one, the constituencies, shown only when it has any, and who answers it. A warning names what is checked outside the category's scope.
- **Parts:** the form is four tabs, Question text, Type and answers, Category and scope, and Settings (whether an open answer is allowed and whether an answer is required); one is shown at a time, all are sent, and a tab whose part has something to fix is marked.
- It is an `EditorForm`, which gives it the save row, the error summary, the conflict and the question asked before unsaved changes are left.
- The form is checked in the browser before it is sent, and again on the server. Field errors are shown on the fields and in an error summary above Save question, which takes focus and links to each field.
- A published question must stay ready to publish: the Before-publishing line then says what a save needs, and a save that would leave it lacking is refused, each reason listed in the error summary with a link to the field it names.
- A refused write says why; a question deleted meanwhile, or a permission lost, also offers Back to questions.
- **Semantic changes:** editing a question with answers, or whose answers could not be counted, a save that changes what the stored answers mean, or the wording they were given to, first asks in a danger dialog naming the candidate and party answer counts and listing each change. Cancel sends nothing and returns focus to Save question; Save changes sends the form confirmed. After a conflict the changes are judged against the newer question and its counts. The server's own `confirm` reply opens the same dialog with its counts and changes.

### Properties

- `mode`: `new` or `edit`.
- `question`: the question as the page loaded it, or `null` for a new one.
- `categories`: the project's question categories, in stored order.
- `counts`: the question's candidate and party answer counts, or `null` when unknown.
- `scaleQuestions`: the project's other scale questions, whose choices the question can take or share.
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
  <QuestionForm mode="edit" question={data.question} categories={data.categories} counts={data.counts} scaleQuestions={data.scaleQuestions} initialCategoryId={null} elections={data.elections} constituencies={data.constituencies} {form} onreload={announceReload} status={outcome ? { message: outcome } : undefined} />
{/key}
```
-->

<script lang="ts">
  import { SINGLE_CHOICE_QUESTION_TYPE } from '@openvaa/data';
  import { onMount, tick, untrack } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { EditorForm } from '#lib/admin/components/editorForm/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { IconText } from '#lib/admin/components/iconText/index.ts';
  import { LocalizedField } from '#lib/admin/components/localizedField/index.ts';
  import { SectionTabs } from '#lib/admin/components/sectionTabs/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { newChoiceId } from '#lib/admin/questions/choiceId.ts';
  import { sameChoices } from '#lib/admin/questions/choiceScale.ts';
  import {
    CATEGORY_TYPE_KEYS,
    categoryTitle,
    QUESTION_TYPE_KEYS,
    STATUS_ICONS,
    STATUS_KEYS
  } from '#lib/admin/questions/labels.ts';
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
  import { addedReasons, questionReadiness } from '#lib/admin/questions/readiness.ts';
  import { readinessMessage, readinessReasonList } from '#lib/admin/questions/readinessMessages.ts';
  import { FORM_ENTITY_TYPES, scopeErrorGroup, scopeGroupIds } from '#lib/admin/questions/scopeFields.ts';
  import { needsConfirmation, semanticDiff, wordingChanges } from '#lib/admin/questions/semanticDiff.ts';
  import { joinWords } from '#lib/admin/utils/joinWords.ts';
  import { projectLocaleNames, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { redirectOnSuccess } from '#lib/commands/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { isBlankText } from '#lib/utils/localizedText.ts';
  import ChoiceEditor from './ChoiceEditor.svelte';
  import ScopeFields from './ScopeFields.svelte';
  import SemanticChanges from './SemanticChanges.svelte';
  import TypeSettings from './TypeSettings.svelte';
  import type { AdminQuestionEditorRow } from '@openvaa/app-shared';
  import type { EditorSave } from '#lib/admin/components/editorForm/index.ts';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type { QuestionConfirmation } from '#lib/admin/questions/import/importPlan.type.ts';
  import type {
    FormChoice,
    QuestionFormError,
    QuestionFormField,
    QuestionFormModel,
    QuestionType
  } from '#lib/admin/questions/questionForm.ts';
  import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
  import type { CategoryType, SemanticChangeCode } from '#lib/admin/questions/semanticDiff.ts';
  import type { AnswerTotal } from '#lib/api/adminWriter.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { QuestionFormActionResult, QuestionFormProps } from './QuestionForm.type';
  import type { ChoiceSharing } from './SharedChoicesDialog.type';

  let {
    mode,
    question,
    categories,
    counts,
    scaleQuestions,
    initialCategoryId,
    elections,
    constituencies,
    form,
    onreload,
    status,
    ...restProps
  }: QuestionFormProps = $props();

  // `t`, `getRoute` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute, commands } = ctx;

  const uid = $props.id();

  const LOCALE_CODES = projectLocales();
  const localeNames = $derived(projectLocaleNames(ctx.locale));
  const locales = $derived(LOCALE_CODES.map((code) => ({ code, name: localeNames[code] ?? code })));
  const DEFAULT_LOCALE = LOCALE_CODES[0];

  const QUESTION_TYPES = Object.keys(QUESTION_TYPE_KEYS) as Array<QuestionType>;
  const SINGLE_CHOICE_TYPES: ReadonlyArray<QuestionType> = Object.values(SINGLE_CHOICE_QUESTION_TYPE);

  /** The changes that go to the questions sharing the choices too. */
  const CHOICE_CHANGES: ReadonlyArray<SemanticChangeCode> = [
    'choiceLabel',
    'choiceValue',
    'choiceRemoved',
    'choiceAdded'
  ];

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
    category: `${uid}-category`
  } as const;

  /** What the form is filled with when it is mounted: the posted values after a refused save, else the stored question, else a new one. The page remounts the form on every new version, so later changes of these props never overwrite what the admin is writing. */
  const initial = untrack(() => {
    if (form?.type === 'invalid') return form.values;
    const category_id =
      initialCategoryId && categories.some(({ id }) => id === initialCategoryId) ? initialCategoryId : undefined;
    return rowToFormModel(question, { locales: LOCALE_CODES, category_id });
  });

  /** The form's contents, read from its inputs on every `input` and `change`. */
  let model = $state<QuestionFormModel>(initial);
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

  let editor = $state<EditorForm | undefined>();
  /** What the check before the save found; null once a save has been sent. */
  let browserErrors = $state<Array<QuestionFormError> | null>(null);

  /** The newer stored question and its counts a save over an older version was refused with; the form then carries that version. */
  let newer = $state<{ row: AdminQuestionEditorRow; counts: AnswerTotal | null } | null>(
    untrack(() => changedOf(form))
  );
  $effect(() => {
    const next = changedOf(form);
    if (next) newer = next;
  });

  let confirmDialog = $state<ConfirmDialog | undefined>();
  /** What the confirmation names. */
  let confirmation = $state.raw<QuestionConfirmation>({ changes: [], wording: [], counts: null });
  /** The server's last `confirm` reply the confirmation was opened for, so each reply opens it once. */
  let confirmReplyShown: QuestionFormActionResult | null = null;

  $effect(() => {
    const reply = form;
    if (reply?.type !== 'confirm' || reply === confirmReplyShown) return;
    confirmReplyShown = reply;
    untrack(() => openConfirmation(reply));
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

  /** The missing-translation sentence of a field, or undefined when nothing is missing. */
  function missingLine(texts: Record<string, string>): string | undefined {
    const missing = missingIn(texts);
    if (missing.length === 0) return undefined;
    return t('adminApp.questions.editor.translations.missing', {
      languages: joinWords(
        missing.map((code) => localeNames[code] || code),
        ctx.locale
      )
    });
  }

  const nameMissing = $derived(missingLine(model.name));
  const shortNameMissing = $derived(hasText(model.short_name) ? missingLine(model.short_name) : undefined);
  const infoMissing = $derived(hasText(model.info) ? missingLine(model.info) : undefined);

  /** The other questions with the same choices as this one has stored, and whether the edits of the choices go to them too. */
  const peers = $derived(
    question?.type === 'singleChoiceOrdinal' && model.type === question.type
      ? scaleQuestions.filter(({ choices }) => sameChoices(question.choices, choices, DEFAULT_LOCALE))
      : []
  );
  let sharing = $state<ChoiceSharing | undefined>();
  const sharedWith = $derived(sharing === 'all' ? peers : []);

  /** Whether the stored question is published, from which a save may not take what its publish required. */
  const published = $derived(mode === 'edit' && !!question && !question.draft);

  /** What the readiness texts are written with. */
  const readinessOptions = $derived({
    t,
    locale: ctx.locale,
    localeNames,
    questionName: (questionId: string) => questionId
  });

  /** The Before-publishing line: what the form's contents lack, by the list's readiness rule; for a published question, what the edit takes from it. */
  const readiness = $derived.by(() => {
    const lacks = questionReadiness(
      {
        name: model.name,
        short_name: model.short_name,
        info: model.info,
        type: model.type || 'text',
        choices: model.choices.map(({ id, label }) => ({ id, label }))
      },
      LOCALE_CODES
    );
    const reasons = published && question ? addedReasons(questionReadiness(question, LOCALE_CODES), lacks) : lacks;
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
      ? t('adminApp.questions.editor.scope.categoryLimits', { scope: joinWords(parts, ctx.locale) })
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

  /** A change of category takes away what the new category's filters do not allow. What is stored outside the stored category stays until then. */
  let filteredFor = untrack(() => model.category_id);
  $effect(() => {
    const category = selectedCategory;
    if (!category || category.id === filteredFor) return;
    filteredFor = category.id;
    function within(selected: Array<string>, allowed: ReadonlyArray<string> | null): Array<string> {
      return allowed?.length ? selected.filter((value) => allowed.includes(value)) : selected;
    }
    untrack(() => {
      selectedElections = within(selectedElections, category.election_ids);
      selectedConstituencies = within(selectedConstituencies, category.constituency_ids);
      selectedEntityTypes = within(selectedEntityTypes, category.entity_type);
    });
  });

  /** The part of the form a field is in. */
  function partOf(field: QuestionFormField): 'text' | 'answers' | 'scope' {
    if (field === 'category_id' || field === 'scope') return 'scope';
    return field === 'type' || field === 'choices' || field.includes(':') ? 'answers' : 'text';
  }

  /** The mark of a part's tab: something to fix in it. */
  function markOf(part: ReturnType<typeof partOf>): 'problem' | undefined {
    return errors.some(({ field }) => partOf(field) === part) ? 'problem' : undefined;
  }

  function categoryLabel(category: (typeof categories)[number]): string {
    const params = {
      category: categoryTitle(category, ctx.locale, t),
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
        return `${scopeGroupIds(uid)[scopeErrorGroup({ elections, constituencies })]}-first`;
      default: {
        const first = model.choices[0];
        if (!first) return `${IDS.choices}-choice-add`;
        return (error.code === 'scaleFlat' || error.code === 'scaleNotMonotonic') &&
          model.type === 'singleChoiceOrdinal'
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

  onMount(reread);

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
    await editor?.refresh();
    reread();
  }

  /** Check the fields, and ask before a save that changes what stored answers mean or rewords what they answer. */
  function check({ confirmed }: { confirmed: boolean }): 'invalid' | 'ask' | undefined {
    reread();
    const found = validateQuestionModel(model, {
      locales: LOCALE_CODES,
      categoryIds: categories.map(({ id }) => id),
      scope: { elections, constituencies }
    });
    browserErrors = found.length > 0 ? found : null;
    if (browserErrors) return 'invalid';
    const stored = newer?.row ?? question;
    if (mode !== 'edit' || !stored || confirmed) return undefined;
    const storedCategoryType = categoryTypeOf(stored.category_id) ?? 'opinion';
    const changes = semanticDiff({
      stored,
      storedCategoryType,
      model,
      targetCategoryType: categoryTypeOf(model.category_id) ?? storedCategoryType,
      locales: LOCALE_CODES
    });
    const wording = wordingChanges(stored, model, LOCALE_CODES);
    const others = changes.some(({ code }) => CHOICE_CHANGES.includes(code)) ? sharedWith : [];
    const together = countsOf([newer ? newer.counts : counts, ...others.map(({ answers }) => answers)]);
    if (!needsConfirmation({ changes, wording }, totalOf(together))) return undefined;
    openConfirmation({ changes, wording, counts: together, questions: others.length + 1 });
    return 'ask';
  }

  /** Save the question, or create it and open its editor. */
  async function save(fields: FormData, { confirmed, version }: Parameters<EditorSave>[1]): ReturnType<EditorSave> {
    const contents = readQuestionForm(fields, LOCALE_CODES);
    if (!contents) return { type: 'failure', status: 400, data: { type: 'malformed' } };
    if (question)
      return commands.saveQuestion({
        id: question.id,
        expectedVersion: version,
        confirmed,
        question: contents,
        shareChoicesWith: sharedWith.map(({ id, updated_at }) => ({ id, expectedVersion: updated_at }))
      });
    return redirectOnSuccess(
      await commands.createQuestion({ question: contents }),
      ({ id }) => `${getRoute.current({ route: 'AdminAppQuestion', questionId: id })}?created=1`
    );
  }

  function openConfirmation(asked: QuestionConfirmation): void {
    confirmation = asked;
    confirmDialog?.openModal();
  }

  function categoryTypeOf(categoryId: string): CategoryType | undefined {
    return categories.find(({ id }) => id === categoryId)?.category_type;
  }

  /** The answers to several questions together, `null` when those of one are not known. */
  function countsOf(all: ReadonlyArray<AnswerTotal | null>): AnswerTotal | null {
    return all.reduce(
      (sum, own) =>
        sum &&
        own && {
          candidates: sum.candidates + own.candidates,
          organizations: sum.organizations + own.organizations
        },
      { candidates: 0, organizations: 0 }
    );
  }

  function totalOf(answerCounts: AnswerTotal | null): number | null {
    return answerCounts === null ? null : answerCounts.candidates + answerCounts.organizations;
  }

  function changedOf(
    reply: QuestionFormActionResult | null | undefined
  ): { row: AdminQuestionEditorRow; counts: AnswerTotal | null } | null {
    return reply?.type === 'changed' && question && reply.current.updated_at !== question.updated_at
      ? { row: reply.current, counts: reply.counts }
      : null;
  }
</script>

{#snippet backToQuestions()}
  <Button href={getRoute.current('AdminAppQuestions')} icon="previous" text={t('adminApp.questions.category.back')} />
{/snippet}

{#snippet missingNote(id: string, line: string | undefined)}
  {#if line}
    <p {id} class="small-info gap-xs flex items-start" data-testid="admin-question-editor-missing">
      <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />{line}
    </p>
  {/if}
{/snippet}

{#snippet textPart()}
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
    aria-describedby={nameMissing ? `${IDS.name}-missing` : undefined}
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
    aria-describedby={shortNameMissing ? `${IDS.shortName}-missing` : undefined}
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
    aria-describedby={infoMissing ? `${IDS.info}-missing` : undefined}
    testIdPrefix="admin-question-editor-info" />
  {@render missingNote(`${IDS.info}-missing`, infoMissing)}
{/snippet}

{#snippet answersPart()}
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
      {errors}
      {scaleQuestions}
      {peers}
      bind:sharing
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
{/snippet}

{#snippet scopePart()}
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

  <ScopeFields
    id={uid}
    {elections}
    {constituencies}
    bind:selectedElections
    bind:selectedConstituencies
    bind:selectedEntityTypes
    {initialElections}
    allowed={{
      elections: selectedCategory?.election_ids,
      constituencies: selectedCategory?.constituency_ids,
      entityTypes: selectedCategory?.entity_type
    }}
    note={t('adminApp.questions.editor.scope.narrows')}
    hint={t('adminApp.questions.editor.scope.hint')}
    scopeError={errorOn('scope')}
    testIdPrefix="admin-question-editor"
    {entityTypeLabel} />

  {#if outsideScope.length > 0}
    <p class="small-info gap-xs flex items-start" data-testid="admin-question-editor-scope-warning">
      <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />{t(
        'adminApp.questions.editor.scope.outside',
        { values: joinWords(outsideScope, ctx.locale) }
      )}
    </p>
  {/if}
{/snippet}

{#snippet settingsPart()}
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
{/snippet}

<div class="gap-lg flex flex-col">
  {#if mode === 'edit' && question}
    <dl class="rounded-box bg-base-200 p-md gap-md grid" data-testid="admin-question-editor-summary">
      <div class="gap-xs flex flex-col">
        <dt class="font-bold">{t('adminApp.questions.editor.summary.status')}</dt>
        <dd><IconText icon={STATUS_ICONS[storedStatus]} text={t(STATUS_KEYS[storedStatus])} mode="full" /></dd>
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

  <!-- bind: keep — editor is a $state single ref; submitted again once a change is confirmed. formElement is a $state single ref; read into the model on every input -->
  <EditorForm
    {...restProps}
    {save}
    bind:this={editor}
    bind:element={formElement}
    oninput={handleChange}
    onchange={handleChange}
    testIdPrefix="admin-question-editor"
    submitLabel={saveLabel}
    cancelHref={getRoute.current('AdminAppQuestions')}
    version={mode === 'edit' ? expectedVersion : undefined}
    conflict={!!newer}
    onReload={onreload}
    resubmittable={form?.type === 'invalid'}
    saved={form?.type === 'saved'}
    errors={summaryItems}
    refusal={refusalKey && t(refusalKey)}
    refusalAction={refusalOffersBack ? backToQuestions : undefined}
    reply={form}
    {status}
    {check}>
    <SectionTabs
      label={t('adminApp.questions.editor.sections.label')}
      testIdPrefix="admin-question-editor"
      tabs={[
        { id: 'text', label: t('adminApp.questions.editor.sections.text'), content: textPart, mark: markOf('text') },
        {
          id: 'answers',
          label: t('adminApp.questions.editor.sections.answers'),
          content: answersPart,
          mark: markOf('answers')
        },
        {
          id: 'scope',
          label: t('adminApp.questions.editor.sections.scope'),
          content: scopePart,
          mark: markOf('scope')
        },
        { id: 'settings', label: t('adminApp.questions.editor.sections.settings'), content: settingsPart }
      ]} />
  </EditorForm>
</div>

<!-- bind: keep — confirmDialog is a $state single ref; opened from the form's submit and on the server's confirm reply -->
<ConfirmDialog
  bind:this={confirmDialog}
  destructive
  title={t('adminApp.questions.editor.confirm.title')}
  confirmLabel={t('adminApp.questions.editor.confirm.confirm')}
  onConfirm={() => editor?.submitConfirmed()}
  onClose={() => editor?.focusSave()}
  confirmTestId="admin-question-editor-confirm">
  <SemanticChanges
    changes={confirmation.changes}
    wording={confirmation.wording}
    counts={confirmation.counts}
    questions={confirmation.questions}
    intro={t('adminApp.questions.editor.confirm.listIntro')} />
  <p>{t('adminApp.questions.editor.confirm.consequence')}</p>
</ConfirmDialog>
