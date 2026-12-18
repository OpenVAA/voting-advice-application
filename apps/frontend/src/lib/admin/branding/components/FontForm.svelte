<!--@component

# Font form

The font group of the branding editor: the font's name, its style, and where it is loaded from, either woff2 files uploaded for its regular, bold, italic and bold italic faces or the URL of a stylesheet that declares it, posted to the page's `saveFont` action.

- Regular is required only when no uploaded font is stored: with one stored, a save with no file keeps its faces and takes the posted name and style.
- Only the chosen source's fields are rendered, so only they are posted.
- Save stays in the Tab order while `blockedReasonId` is given, described by that box; pressing it then moves focus to the box.

### Properties

- `font`: the stored font, or `null`. Read once.
- `pending`: whether a submit is in progress.
- `version`: the settings row's version, posted as `expectedVersion`.
- `blockedReasonId`: the id of the box saying why this group cannot be saved.
- `submit`: the enhance callback of the form.
- Any valid attributes of a `<form>` element.

### Usage

```tsx
<FontForm font={data.font} pending={submitting === 'saveFont'} version={data.version} {submit} />
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import type { TranslationKey } from '#types/generated/translationKey.ts';
  import type { FontFormProps } from './FontForm.type';

  type FontSource = 'upload' | 'stylesheet';
  type FontStyle = 'sans' | 'serif';
  type FontFile = 'regular' | 'bold' | 'italic' | 'boldItalic';

  let { font, pending, version, blockedReasonId, submit, ...restProps }: FontFormProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const uid = $props.id();
  const filesInfoId = `${uid}-files-info`;
  const boldInfoId = `${uid}-bold-info`;
  const styleInfoId = `${uid}-style-info`;

  const FILES: ReadonlyArray<{ name: FontFile; label: TranslationKey }> = [
    { name: 'regular', label: 'adminApp.branding.font.files.regular' },
    { name: 'bold', label: 'adminApp.branding.font.files.bold' },
    { name: 'italic', label: 'adminApp.branding.font.files.italic' },
    { name: 'boldItalic', label: 'adminApp.branding.font.files.boldItalic' }
  ];

  // The form owns its fields from here on; a new `font` is a new form.
  const stored = untrack(() => font);
  let family = $state(stored?.family ?? '');
  let fontStyle: FontStyle = $state(stored?.style ?? 'sans');
  let fontSource: FontSource = $state(stored?.source ?? 'upload');
  let stylesheetUrl = $state(stored?.source === 'stylesheet' ? stored.stylesheetUrl : '');

  /** With an uploaded font stored, a save without files keeps its faces. */
  const regularRequired = stored?.source !== 'upload';

  function handleBlockedSave(): void {
    if (blockedReasonId) document.getElementById(blockedReasonId)?.focus();
  }
</script>

{#snippet sourceFields(source: FontSource)}
  {#if source === 'upload'}
    <div class="mt-16 flex flex-col gap-16">
      {#each FILES as { name, label } (name)}
        {@const id = `${uid}-${name}`}
        <div class="flex flex-col">
          <label for={id} class="font-bold whitespace-normal">{t(label)}</label>
          <input
            {id}
            type="file"
            {name}
            accept=".woff2,font/woff2"
            required={name === 'regular' && regularRequired}
            aria-describedby={name === 'bold' ? `${boldInfoId} ${filesInfoId}` : filesInfoId}
            class="file-input file-input-bordered w-full"
            data-testid="branding-font-file-{name}" />
          {#if name === 'bold'}
            <p id={boldInfoId} class="text-secondary mt-xs text-sm">{t('adminApp.branding.font.files.boldInfo')}</p>
          {/if}
        </div>
      {/each}
      <p id={filesInfoId} class="text-secondary text-sm">{t('adminApp.branding.font.files.info')}</p>
    </div>
  {:else}
    <div class="mt-16 flex flex-col gap-16">
      <div class="flex flex-col">
        <label for="{uid}-stylesheet" class="font-bold whitespace-normal"
          >{t('adminApp.branding.font.stylesheet.url')}</label>
        <input
          id="{uid}-stylesheet"
          type="url"
          name="stylesheetUrl"
          required
          pattern="https://.*"
          bind:value={stylesheetUrl}
          aria-describedby="{uid}-stylesheet-info"
          class="input input-bordered w-full"
          data-testid="branding-font-stylesheet" />
        <p id="{uid}-stylesheet-info" class="text-secondary mt-xs text-sm">
          {t('adminApp.branding.font.stylesheet.info')}
        </p>
      </div>
      <p class="bg-base-200 rounded-lg p-16">{t('adminApp.branding.font.stylesheet.privacy')}</p>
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

  <div class="flex flex-col">
    <label for="{uid}-family" class="font-bold whitespace-normal">{t('adminApp.branding.font.family')}</label>
    <input
      id="{uid}-family"
      type="text"
      name="family"
      required
      maxlength="100"
      bind:value={family}
      aria-describedby="{uid}-family-info"
      class="input input-bordered w-full"
      data-testid="branding-font-family" />
    <p id="{uid}-family-info" class="text-secondary mt-xs text-sm">{t('adminApp.branding.font.familyInfo')}</p>
  </div>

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

  <Button
    type="submit"
    variant="main"
    color="primary"
    icon={null}
    text={t('adminApp.branding.font.save')}
    loading={pending}
    disabled={!!blockedReasonId}
    disabledReasonId={blockedReasonId}
    onDisabledPress={handleBlockedSave}
    data-testid="branding-font-save" />
</form>
