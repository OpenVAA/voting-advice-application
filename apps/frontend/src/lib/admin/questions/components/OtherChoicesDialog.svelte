<!--@component

# Other choices dialog

The choices the project's other scale questions have, each different scale once with the questions that have it, to be used in the question being edited. The search looks at the choices and at the questions.

- `open()`: open the dialog.

### Properties

- `scaleQuestions`: the other scale questions.
- `defaultLocale`: the project's default locale, which a label stored as plain text is read in.
- `onChoose`: called with a question that has the chosen choices, once the dialog has closed.
-->

<script lang="ts">
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { OptionList } from '#lib/admin/components/optionList/index.ts';
  import { isAutomatic, sameChoices } from '#lib/admin/questions/choiceScale.ts';
  import { questionTitle } from '#lib/admin/questions/labels.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { toSearchKey } from '#lib/utils/text/toSearchKey.ts';
  import type { ScaleQuestion } from '#lib/admin/questions/choiceScale.ts';
  import type { OtherChoicesDialogProps } from './OtherChoicesDialog.type';

  let { scaleQuestions, defaultLocale, onChoose }: OtherChoicesDialogProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const searchId = `${uid}-search`;

  let dialog = $state<AdminDialog | undefined>();
  let search = $state('');
  let chosen: ScaleQuestion | undefined;

  /** Each different scale with the questions that have it. */
  const groups = $derived(
    scaleQuestions.reduce<Array<Array<ScaleQuestion>>>((found, question) => {
      const group = found.find(([first]) => sameChoices(first.choices, question.choices, defaultLocale));
      if (group) group.push(question);
      else found.push([question]);
      return found;
    }, [])
  );

  /** The scales that match the search, each named by the first of its questions that does. */
  const offered = $derived.by(() => {
    const term = toSearchKey(search);
    const numbers = new Intl.NumberFormat(ctx.locale);
    const list = new Intl.ListFormat(ctx.locale, { style: 'short', type: 'unit' });
    return groups.flatMap((questions) => {
      const [first] = questions;
      const text = first.choices.map(({ label }) => translate(label, ctx.locale)).join(' · ');
      const matching = questions.filter((question) => toSearchKey(titleOf(question)).includes(term));
      if (!toSearchKey(text).includes(term) && matching.length === 0) return [];
      const values = first.choices.map(({ normalizableValue }) => normalizableValue ?? NaN);
      const question = titleOf(matching[0] ?? first);
      const more = questions.length - 1;
      return [
        {
          first,
          text,
          named: more
            ? t('adminApp.questions.editor.choices.other.namedMore', { question, count: more })
            : t('adminApp.questions.editor.choices.other.named', { question }),
          values: isAutomatic(values)
            ? undefined
            : t('adminApp.questions.editor.choices.other.values', {
                values: list.format(values.map((value) => numbers.format(value)))
              })
        }
      ];
    });
  });

  function titleOf(question: ScaleQuestion): string {
    return questionTitle(question, ctx.locale, t);
  }

  /** Open the dialog. */
  export function open(): void {
    chosen = undefined;
    search = '';
    dialog?.openModal();
  }

  function choose(question: ScaleQuestion): void {
    chosen = question;
    dialog?.closeModal();
  }
</script>

<!-- bind: keep — dialog is a $state single ref; open() opens it -->
<AdminDialog
  bind:this={dialog}
  title={t('adminApp.questions.editor.choices.other.title')}
  autofocusId={searchId}
  onClose={() => {
    if (chosen) onChoose(chosen);
  }}
  data-testid="admin-question-editor-other-choices">
  <!-- The dialog is inside the question's form, which must neither read the search nor be sent by Enter in it -->
  <FormField
    type="search"
    id={searchId}
    label={t('adminApp.questions.editor.choices.other.search')}
    labelClass="sr-only"
    placeholder={t('adminApp.questions.editor.choices.other.search')}
    bind:value={search}
    oninput={(event) => event.stopPropagation()}
    onchange={(event) => event.stopPropagation()}
    onkeydown={(event) => {
      if (event.key === 'Enter') event.preventDefault();
    }}
    data-testid="admin-question-editor-other-choices-search" />
  <p role="status">
    {offered.length > 0
      ? t('adminApp.questions.editor.choices.other.found', { count: offered.length })
      : t('adminApp.questions.editor.choices.other.noMatch')}
  </p>
  {#if offered.length > 0}
    <OptionList
      options={offered.map(({ first, text, named, values }) => ({
        id: first.id,
        label: text,
        description: values ? `${named} · ${values}` : named
      }))}
      onChoose={(id) => choose(offered.find(({ first }) => first.id === id)!.first)}
      itemTestId="admin-question-editor-other-choices-item" />
  {/if}
  {#snippet actions()}
    <Button type="button" text={t('common.cancel')} onclick={() => dialog?.closeModal()} />
  {/snippet}
</AdminDialog>
