<!--@component

# Other choices dialog

The choices the project's other scale questions have, each different scale once with the questions that have it, to be used in the question being edited. The search looks at the choices and at the questions.

- `open()`: open the dialog.

### Properties

- `scales`: the other scale questions.
- `defaultLocale`: the project's default locale, which a label stored as plain text is read in.
- `onChoose`: called with a question that has the chosen choices, once the dialog has closed.
-->

<script lang="ts">
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { isAutomatic, sameChoices } from '#lib/admin/questions/choiceScale.ts';
  import { questionTitle } from '#lib/admin/questions/labels.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { fieldClass } from '#lib/components/input/shared.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import type { ScaleQuestion } from '#lib/admin/questions/choiceScale.ts';
  import type { OtherChoicesDialogProps } from './OtherChoicesDialog.type';

  let { scales, defaultLocale, onChoose }: OtherChoicesDialogProps = $props();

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
    scales.reduce<Array<Array<ScaleQuestion>>>((found, scale) => {
      const group = found.find(([first]) => sameChoices(first.choices, scale.choices, defaultLocale));
      if (group) group.push(scale);
      else found.push([scale]);
      return found;
    }, [])
  );

  /** The scales that match the search, each named by the first of its questions that does. */
  const offered = $derived.by(() => {
    const term = search.trim().toLowerCase();
    return groups.flatMap((questions) => {
      const [first] = questions;
      const text = first.choices.map(({ label }) => translate(label, ctx.locale)).join(' · ');
      const matching = questions.filter((question) => titleOf(question).toLowerCase().includes(term));
      if (!text.toLowerCase().includes(term) && matching.length === 0) return [];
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
            : t('adminApp.questions.editor.choices.other.values', { values: values.join(', ') })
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
  <input
    type="search"
    id={searchId}
    class={fieldClass}
    aria-label={t('adminApp.questions.editor.choices.other.search')}
    placeholder={t('adminApp.questions.editor.choices.other.search')}
    value={search}
    oninput={(event) => {
      event.stopPropagation();
      search = event.currentTarget.value;
    }}
    onchange={(event) => event.stopPropagation()}
    onkeydown={(event) => {
      if (event.key === 'Enter') event.preventDefault();
    }}
    data-testid="admin-question-editor-other-choices-search" />
  <ul class="gap-xs m-0 flex list-none flex-col p-0">
    {#each offered as { first, text, named, values } (first.id)}
      <li>
        <button
          type="button"
          class="btn btn-ghost bg-base-200 min-h-touch px-md py-sm h-auto w-full flex-col items-start gap-2 text-start font-normal"
          onclick={() => choose(first)}
          data-testid="admin-question-editor-other-choices-item">
          <span class="font-bold">{text}</span>
          <span class="text-secondary text-sm">{named}{values ? ` · ${values}` : ''}</span>
        </button>
      </li>
    {:else}
      <li>{t('adminApp.questions.editor.choices.other.noMatch')}</li>
    {/each}
  </ul>
  {#snippet actions()}
    <Button type="button" text={t('common.cancel')} onclick={() => dialog?.closeModal()} />
  {/snippet}
</AdminDialog>
