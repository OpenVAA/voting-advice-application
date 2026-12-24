<!--@component

# Font form

The font group of the branding editor: the font's name, its style, and where it is loaded from, either woff2 files uploaded for its regular, bold, italic and bold italic faces or the URL of a stylesheet that declares it, posted to the page's `saveFont` action.

- Regular is required only when no uploaded font is stored: with one stored, a save with no file keeps its faces and takes the posted name and style.
- Only the chosen source's fields are rendered, so only they are posted.
- Save stays in the Tab order while `blockedReasonId` is given, described by that box; pressing it then moves focus to the box.

### Properties

- `font`: the stored font, or `null`. Only the fields' initial values are read once; whether Regular is required follows it.
- `pending`: whether a submit is in progress.
- `version`: the settings row's version, posted as `expectedVersion`.
- `blockedReasonId`: the id of the box saying why this group cannot be saved.
- `status`: the outcome of the latest save, shown above Save, as `FormActions` takes it. The caller announces it.
- `submit`: the enhance callback of the form.
- Any valid attributes of a `<form>` element.

### Usage

```tsx
<FontForm font={data.font} pending={submitting === 'saveFont'} version={data.version} {submit} />
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import { FONT_MAX_SIZE, formatSize } from './imageSlotInfo';
  import type { TranslationKey } from '#types/generated/translationKey.ts';
  import type { FontFormProps } from './FontForm.type';

  type FontSource = 'upload' | 'stylesheet';
  type FontStyle = 'sans' | 'serif';
  type FontFile = 'regular' | 'bold' | 'italic' | 'boldItalic';

  let { font, pending, version, blockedReasonId, submit, status, ...restProps }: FontFormProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const filesInfoId = `${uid}-files-info`;
  const styleInfoId = `${uid}-style-info`;

  const FILES: ReadonlyArray<{ name: FontFile; label: TranslationKey }> = [
    { name: 'regular', label: 'adminApp.branding.font.files.regular' },
    { name: 'bold', label: 'adminApp.branding.font.files.bold' },
    { name: 'italic', label: 'adminApp.branding.font.files.italic' },
    { name: 'boldItalic', label: 'adminApp.branding.font.files.boldItalic' }
  ];

  // The form owns its fields from here on: a later `font` leaves what they hold alone.
  const stored = untrack(() => font);
  let family = $state(stored?.family ?? '');
  let fontStyle: FontStyle = $state(stored?.style ?? 'sans');
  let fontSource: FontSource = $state(stored?.source ?? 'upload');
  let stylesheetUrl = $state(stored?.source === 'stylesheet' ? stored.stylesheetUrl : '');

  /** With an uploaded font stored, a save without files keeps its faces. */
  const regularRequired = $derived(font?.source !== 'upload');

  function handleBlockedSave(): void {
    if (blockedReasonId) document.getElementById(blockedReasonId)?.focus();
  }
</script>

{#snippet sourceFields(source: FontSource)}
  {#if source === 'upload'}
    <div class="mt-lg gap-lg flex flex-col">
      {#each FILES as { name, label } (name)}
        <FormField
          type="file"
          id="{uid}-{name}"
          label={t(label)}
          hint={name === 'bold' ? t('adminApp.branding.font.files.boldInfo') : undefined}
          {name}
          accept=".woff2,font/woff2"
          required={name === 'regular' && regularRequired}
          aria-describedby={filesInfoId}
          data-testid="branding-font-file-{name}" />
      {/each}
      <p id={filesInfoId} class="text-secondary text-sm">
        {t('adminApp.branding.font.files.info', { size: formatSize(FONT_MAX_SIZE, ctx.locale) })}
      </p>
    </div>
  {:else}
    <div class="mt-lg gap-lg flex flex-col">
      <FormField
        type="url"
        id="{uid}-stylesheet"
        label={t('adminApp.branding.font.stylesheet.url')}
        hint={t('adminApp.branding.font.stylesheet.info')}
        name="stylesheetUrl"
        required
        pattern="https://.*"
        bind:value={stylesheetUrl}
        data-testid="branding-font-stylesheet" />
      <p class="bg-base-200 p-md rounded-lg">{t('adminApp.branding.font.stylesheet.privacy')}</p>
    </div>
  {/if}
{/snippet}

<form
  method="POST"
  action="?/saveFont"
  enctype="multipart/form-data"
  use:enhance={submit}
  {...concatClass(restProps, 'gap-lg flex flex-col')}
  aria-busy={pending || undefined}
  data-testid="branding-font-form">
  <input type="hidden" name="expectedVersion" value={version ?? ''} />

  <FormField
    type="text"
    id="{uid}-family"
    label={t('adminApp.branding.font.family')}
    hint={t('adminApp.branding.font.familyInfo')}
    name="family"
    required
    maxlength={100}
    bind:value={family}
    data-testid="branding-font-family" />

  <div class="flex flex-col">
    <RadioGroup
      bind:selected={fontStyle}
      legend={t('adminApp.branding.font.style.legend')}
      name="fontStyle"
      options={[
        { value: 'sans', label: t('adminApp.branding.font.style.sans') },
        { value: 'serif', label: t('adminApp.branding.font.style.serif') }
      ]}
      aria-describedby={styleInfoId} />
    <p id={styleInfoId} class="text-secondary mt-xs text-sm">{t('adminApp.branding.font.style.info')}</p>
  </div>

  <RadioGroup
    bind:selected={fontSource}
    legend={t('adminApp.branding.font.source.legend')}
    name="fontSource"
    options={[
      { value: 'upload', label: t('adminApp.branding.font.source.upload') },
      { value: 'stylesheet', label: t('adminApp.branding.font.source.stylesheet') }
    ]}
    option={sourceFields} />

  <FormActions
    submitLabel={t('adminApp.branding.font.save')}
    {pending}
    submitDisabled={!!blockedReasonId}
    submitDisabledReasonId={blockedReasonId}
    onDisabledPress={handleBlockedSave}
    {status}
    statusLive={false}
    submitTestId="branding-font-save"
    statusTestId="branding-font-save-status" />
</form>
