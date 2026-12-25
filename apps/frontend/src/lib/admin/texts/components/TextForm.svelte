<!--@component

# Text form

The form of one text of the apps: an `EditorForm` with a field per language of the project, filled with the text that the apps show.

- **Shipped text:** a field whose text is not the shipped one shows the shipped one and a button that returns to it.
- **Another language's text:** a field without a text of its own, whose readers see the project's text in another language, says in which.
- **Rules:** the parameters the app fills in are listed first. A stored text that breaks a rule says so at its field.
- **Two admins:** a save of a text that somebody else has changed since says so, as `EditorForm` does. Only the languages the admin edited are posted, so saving again leaves the others as they are now.

### Properties

- `data`: what the page's load answered, of a text that the apps have.
- `form`: what the page's `save` action last answered.
- `cancelHref`: where Cancel goes.
-->

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { EditorForm } from '#lib/admin/components/editorForm/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { localeNames, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { projectTextOf } from '#lib/i18n/projectText.ts';
  import { TEXT_PROBLEM_LABELS } from '../textLabels';
  import { parametersOf, textProblems } from '../textRules';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type { TextProblem } from '../textRules';
  import type { TextFormProps } from './TextForm.type';

  let { data, form, cancelHref }: TextFormProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;
  const uid = $props.id();

  const LOCALE_CODES = projectLocales();

  /** The project's own texts the form is mounted with. The page mounts it again for every new version of the text. */
  const own = untrack(() => JSON.parse(data.version) as Record<string, string | null>);
  const initial = untrack(() =>
    Object.fromEntries(LOCALE_CODES.map((code): [string, string] => [code, own[code] ?? shippedIn(code)]))
  );
  let values = $state<Record<string, string>>({ ...initial });
  /** What a save posts: only the languages edited, so that it leaves those that somebody else changed. */
  const edited = $derived(Object.fromEntries(Object.entries(values).filter(([code, text]) => text !== initial[code])));

  let editor = $state<EditorForm | undefined>();

  const names = $derived(localeNames(LOCALE_CODES, ctx.locale));
  const conflict = $derived(form?.type === 'changed' && form.version !== data.version ? form.version : undefined);
  const parameters = $derived(parametersOf(data.text));
  const hasForms = $derived(
    !data.text.plain && Object.values(data.text.shipped).some((text) => /, (plural|select),/.test(text))
  );

  const summaryItems = $derived(
    LOCALE_CODES.flatMap((code): Array<ErrorSummaryItem> => {
      const message = refusedIn(code);
      return message ? [{ fieldId: fieldId(code), message: `${names[code]}: ${message}` }] : [];
    })
  );

  function shippedIn(code: string): string {
    return data.text.shipped[code] ?? '';
  }

  /** The other language whose text people see in place of the shipped one of a language, as the form stands. */
  function shownInstead(code: string): string | undefined {
    const reworded = Object.fromEntries(
      Object.entries(values).filter(([locale, text]) => text.trim() !== '' && text !== shippedIn(locale))
    );
    const shown = projectTextOf(data.key, reworded, {
      locale: code,
      defaultLocale: LOCALE_CODES[0],
      locales: LOCALE_CODES
    });
    return shown?.locale === code ? undefined : shown?.locale;
  }

  /** The ids of the notes below a field. */
  function notesOf(code: string): string | undefined {
    const notes = [
      values[code] !== shippedIn(code) && `${fieldId(code)}-shipped`,
      shownInstead(code) && `${fieldId(code)}-instead`
    ].filter(Boolean);
    return notes.join(' ') || undefined;
  }

  /** A height that shows most texts whole. */
  function rowsFor(text: string): number {
    return Math.min(Math.ceil(text.length / 90) + 1, 14);
  }

  function fieldId(code: string): string {
    return `${uid}-${code}`;
  }

  function sentence(problems: ReadonlyArray<TextProblem>): string {
    return problems.map(({ code, params }) => t(TEXT_PROBLEM_LABELS[code], params)).join(' ');
  }

  /** Why the last save refused the text in a language. */
  function refusedIn(code: string): string {
    const error = form?.type === 'invalid' ? form.errors.find(({ locale }) => locale === code) : undefined;
    return error ? sentence(error.problems) : '';
  }

  /** What is wrong with the stored text of a language, while it is unchanged. */
  function brokenIn(code: string): string {
    const stored = own[code];
    if (!stored || values[code] !== stored) return '';
    const problems = textProblems(stored, code, data.text);
    return problems.length > 0 ? `${t('adminApp.texts.editor.brokenStored')} ${sentence(problems)}` : '';
  }

  async function useShipped(code: string): Promise<void> {
    values[code] = shippedIn(code);
    await tick();
    void editor?.refresh();
    document.getElementById(fieldId(code))?.focus();
  }
</script>

<!-- bind: keep — editor is a $state single ref; compared again when a field returns to the shipped text -->
<EditorForm
  bind:this={editor}
  testIdPrefix="admin-text"
  submitLabel={t(conflict ? 'adminApp.collections.editor.saveAgain' : 'adminApp.collections.editor.save')}
  {cancelHref}
  version={conflict ?? data.version}
  conflict={conflict !== undefined}
  editsOnly
  saved={form?.type === 'saved'}
  errors={summaryItems}
  refusal={form?.type === 'error' ? t('adminApp.collections.editor.writeFailed') : undefined}
  reply={form}
  status={form?.type === 'saved' ? { message: t('adminApp.collections.editor.saved'), key: form } : undefined}>
  <input type="hidden" name="values" value={JSON.stringify(edited)} />
  <div class="gap-lg flex flex-col">
    {#if parameters.length > 0}
      <p data-testid="admin-text-parameters">
        {t('adminApp.texts.editor.parameters', { names: parameters.map((name) => `{${name}}`).join(', ') })}
      </p>
    {/if}
    {#if hasForms}
      <p data-testid="admin-text-forms">{t('adminApp.texts.editor.forms')}</p>
    {/if}
    {#each LOCALE_CODES as code (code)}
      {@const instead = shownInstead(code)}
      <div class="gap-sm flex flex-col">
        <FormField
          type={data.text.singleLine ? 'text' : 'textarea'}
          id={fieldId(code)}
          label={names[code]}
          lang={code}
          rows={rowsFor(shippedIn(code))}
          bind:value={values[code]}
          error={refusedIn(code) || brokenIn(code)}
          aria-describedby={notesOf(code)}
          data-testid="admin-text-{code}" />
        {#if instead}
          <p class="small-info" id="{fieldId(code)}-instead" data-testid="admin-text-{code}-instead">
            {t('adminApp.texts.editor.shownInstead', { language: names[instead] })}
          </p>
        {/if}
        {#if values[code] !== shippedIn(code)}
          <div class="gap-md flex flex-wrap items-baseline">
            <p class="small-info" id="{fieldId(code)}-shipped" data-testid="admin-text-{code}-shipped">
              {t('adminApp.texts.editor.shipped')}
              <span lang={code}>{shippedIn(code)}</span>
            </p>
            <Button
              type="button"
              class="w-auto"
              text={t('adminApp.texts.editor.useShipped')}
              aria-label={t('adminApp.texts.editor.useShippedOf', { language: names[code] })}
              onclick={() => useShipped(code)}
              data-testid="admin-text-{code}-reset" />
          </div>
        {/if}
      </div>
    {/each}
  </div>
</EditorForm>
