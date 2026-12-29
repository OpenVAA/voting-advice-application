<!--@component

# Mailing form

The texts of a mass mail in draft, a subject and a body per language of the project, with its preview and sending below. The preview is of the saved texts, so while the form has unsaved changes nothing can be sent.

- **Variables:** each is listed with what it is filled with. Pressing one puts it where the cursor last was in the texts.

### Properties

- `mailing`: the draft.
- `form`: what the last save answered.
- `cancelHref`: where Cancel goes.
- `inactive`: whether the project is suspended or archived, which keeps the draft from being sent. Default: `false`.
-->

<script lang="ts">
  import { MASS_MAIL_MAX_LENGTH, MASS_MAIL_VARIABLES } from '@openvaa/app-shared';
  import { untrack } from 'svelte';
  import { EditorForm } from '#lib/admin/components/editorForm/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { localeNames, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { labelClass } from '#lib/components/input/shared.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { refreshAll } from '$app/navigation';
  import MailingSend from './MailingSend.svelte';
  import { VARIABLE_LABELS } from '../labels';
  import type { MailingTemplates, MassMailVariable } from '@openvaa/app-shared';
  import type { MailingFormProps } from './MailingForm.type';

  let { mailing, form, cancelHref, inactive = false }: MailingFormProps = $props();

  // `t` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, commands } = ctx;
  const uid = $props.id();

  const LOCALE_CODES = projectLocales();

  /** The texts the form is mounted with. The page mounts it again for every new version of them. */
  const saved: MailingTemplates = untrack(() =>
    Object.fromEntries(LOCALE_CODES.map((code) => [code, mailing.templates[code] ?? { subject: '', body: '' }]))
  );
  let templates = $state(structuredClone(saved));

  const names = $derived(localeNames(LOCALE_CODES, ctx.locale));
  const conflict = $derived(form?.type === 'changed' && form.version !== mailing.updated_at ? form.version : undefined);
  /** Whether the draft was sent since the page read it, so that its texts cannot be saved. */
  const started = $derived(form?.type === 'started');
  const refusal = $derived(
    started
      ? t('adminApp.mailings.refusals.notFound')
      : form?.type === 'error'
        ? t('adminApp.collections.editor.writeFailed')
        : undefined
  );
  const dirty = $derived(JSON.stringify(templates) !== JSON.stringify(saved));
  const written = Object.values(saved).some(({ subject, body }) => subject || body);

  /** The text field that last had focus, which a variable is put in. */
  let lastField: HTMLInputElement | HTMLTextAreaElement | null = null;

  function rememberField({ target }: FocusEvent): void {
    if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) lastField = target;
  }

  function insert(variable: MassMailVariable): void {
    const field = lastField ?? document.getElementById(`${uid}-${LOCALE_CODES[0]}-body`);
    if (!(field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement)) return;
    const start = field.selectionStart ?? field.value.length;
    field.setRangeText(`{{${variable}}}`, start, field.selectionEnd ?? start, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.focus();
  }
</script>

{#snippet reload()}
  <Button
    type="button"
    class="w-auto"
    text={t('adminApp.components.editorForm.reload')}
    onclick={() => void refreshAll()}
    data-testid="admin-mailing-started-reload" />
{/snippet}

<div class="gap-xl flex flex-col">
  <EditorForm
    testIdPrefix="admin-mailing"
    submitLabel={t(conflict ? 'adminApp.collections.editor.saveAgain' : 'adminApp.mailings.editor.save')}
    {cancelHref}
    save={(_fields, { version }) =>
      commands.saveMailing({ id: mailing.id, expectedVersion: version, templates: $state.snapshot(templates) })}
    version={conflict ?? mailing.updated_at}
    conflict={conflict !== undefined}
    edits={templates}
    saved={form?.type === 'saved'}
    {refusal}
    refusalAction={started ? reload : undefined}
    reply={form}
    status={form?.type === 'saved' ? { message: t('adminApp.collections.editor.saved') } : undefined}>
    <p>{t('adminApp.mailings.editor.languages', { language: names[LOCALE_CODES[0]] })}</p>
    <div>
      <h2 class="mb-sm" id="{uid}-variables">{t('adminApp.mailings.variables.title')}</h2>
      <p class="small-info mb-sm">{t('adminApp.mailings.variables.hint')}</p>
      <div
        class="gap-x-md flex flex-wrap"
        role="group"
        aria-labelledby="{uid}-variables"
        data-testid="admin-mailing-variables">
        {#each MASS_MAIL_VARIABLES[mailing.entity_type] as variable (variable)}
          <Button
            type="button"
            icon="create"
            iconPos="left"
            class="w-auto"
            text={t(VARIABLE_LABELS[variable])}
            onclick={() => insert(variable)}
            data-testid="admin-mailing-variable-{variable}" />
        {/each}
      </div>
    </div>
    <div class="gap-lg flex flex-col" onfocusin={rememberField}>
      {#each LOCALE_CODES as code (code)}
        <fieldset class="gap-md flex flex-col">
          <legend class={labelClass}>{names[code]}</legend>
          <FormField
            type="text"
            id="{uid}-{code}-subject"
            label={t('adminApp.mailings.editor.subject', { language: names[code] })}
            lang={code}
            maxlength={MASS_MAIL_MAX_LENGTH.subject}
            bind:value={templates[code].subject}
            data-testid="admin-mailing-{code}-subject" />
          <FormField
            type="textarea"
            id="{uid}-{code}-body"
            label={t('adminApp.mailings.editor.body', { language: names[code] })}
            lang={code}
            rows={10}
            maxlength={MASS_MAIL_MAX_LENGTH.body}
            bind:value={templates[code].body}
            data-testid="admin-mailing-{code}-body" />
        </fieldset>
      {/each}
    </div>
  </EditorForm>

  <section class="gap-md flex flex-col" aria-labelledby="{uid}-send">
    <h2 id="{uid}-send">{t('adminApp.mailings.send.title')}</h2>
    {#if dirty || !written}
      <p data-testid="admin-mailing-save-first">{t('adminApp.mailings.send.saveFirst')}</p>
    {:else}
      <MailingSend {mailing} {inactive} />
    {/if}
  </section>
</div>
