<!--@component

# Font form

The font group of the branding editor: the font's name, its style, and where it is loaded from, either woff2 files uploaded for its regular, bold, italic and bold italic faces or the URL of a stylesheet that declares it, saved with the Command `saveFont`.

- Regular is required only when no uploaded font is stored: with one stored, a save with no file keeps its faces and takes the given name and style.
- Only the chosen source's fields are rendered, so only they are sent.
- Save stays in the Tab order while `blockedReasonId` is given, described by that box; pressing it then moves focus to the box.

### Properties

- `font`: the stored font, or `null`. Only the fields' initial values are read once; whether Regular is required follows it.
- `pending`: whether a submit is in progress.
- `version`: the settings row's version, sent as `expectedVersion`.
- `blockedReasonId`: the id of the box saying why this group cannot be saved.
- `status`: the outcome of the latest save, shown above Save, as `FormActions` takes it. The caller announces it.
- `issues`: the validation issues of the latest refused save, each shown at its field, and by path and message above Save where it concerns none. The first field in error takes focus. Default: `[]`
- `send`: how the form calls its Command.
- Any valid attributes of a `<form>` element.

### Usage

```tsx
<FontForm font={data.font} pending={submitting === 'saveFont'} version={data.version} {send} />
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { commandForm } from '#lib/commands/index.ts';
  import { RadioGroup } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { createChosenFiles } from './chosenFiles.svelte';
  import { FONT_MAX_SIZE, formatSize } from './imageSlotInfo';
  import IssueList from './IssueList.svelte';
  import { FONT_SLOTS } from '../brandingGroups';
  import { filesOf } from '../brandingSend';
  import type { FontSlot } from '../brandingGroups';
  import type { BrandingPayload } from '../brandingSend';
  import type { FontFormProps } from './FontForm.type';

  type FontSource = 'upload' | 'stylesheet';
  type FontStyle = 'sans' | 'serif';
  type FieldName = 'family' | 'stylesheetUrl' | FontSlot;

  let { font, pending, version, blockedReasonId, send, status, issues = [], ...restProps }: FontFormProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const filesInfoId = `${uid}-files-info`;
  const styleInfoId = `${uid}-style-info`;

  // The form owns its fields from here on: a later `font` leaves what they hold alone.
  const stored = untrack(() => font);
  let family = $state(stored?.family ?? '');
  let fontStyle: FontStyle = $state(stored?.style ?? 'sans');
  let fontSource: FontSource = $state(stored?.source ?? 'upload');
  let stylesheetUrl = $state(stored?.source === 'stylesheet' ? stored.stylesheetUrl : '');

  let saveForm = $state<HTMLFormElement | undefined>();
  const chosenFiles = createChosenFiles(
    () => saveForm,
    () => version
  );
  const saved = untrack(heldFields);
  const dirty = $derived(chosenFiles.any || heldFields() !== saved);

  function heldFields(): string {
    return JSON.stringify([family, fontStyle, fontSource, fontSource === 'stylesheet' && stylesheetUrl]);
  }

  /** With an uploaded font stored, a save without files keeps its faces. */
  const regularRequired = $derived(font?.source !== 'upload');

  /** The files that were chosen when the issues came, in the order the issues number the font's faces. */
  const refusedFiles = $derived(issues.length > 0 ? FONT_SLOTS.filter(hasFile) : []);
  /** The fields the issues concern. */
  const fieldsInError = $derived(issues.map(({ path }) => fieldOf(path)));
  const otherIssues = $derived(issues.filter((_, index) => !fieldsInError[index]));

  function hasFile(name: FontSlot): boolean {
    const control = document.getElementById(`${uid}-${name}`);
    return control instanceof HTMLInputElement && !!control.files?.length;
  }

  function fieldOf(path: string): FieldName | undefined {
    if (path === 'font.family') return 'family';
    if (path === 'font.stylesheetUrl') return 'stylesheetUrl';
    const face = /^font\.faces\.(\d+)$/.exec(path);
    return face ? refusedFiles[Number(face[1])] : undefined;
  }

  $effect(() => {
    if (issues.length === 0) return;
    untrack(() => {
      const first = (['family', ...FONT_SLOTS, 'stylesheetUrl'] as const).find((name) => fieldsInError.includes(name));
      if (first) document.getElementById(`${uid}-${first}`)?.focus();
    });
  });

  function payloadOf(fields: FormData): BrandingPayload<'saveFont'> {
    const shared = { family, style: fontStyle };
    return {
      font:
        fontSource === 'upload'
          ? { source: fontSource, ...shared, files: filesOf(fields) }
          : { source: fontSource, ...shared, stylesheetUrl },
      expectedVersion: version
    };
  }

  function handleBlockedSave(): void {
    if (blockedReasonId) document.getElementById(blockedReasonId)?.focus();
  }
</script>

{#snippet otherMessages()}
  <StatusBanner mode="static" tone="error" data-testid="branding-other-issues">
    <IssueList issues={otherIssues} />
  </StatusBanner>
{/snippet}

{#snippet sourceFields(source: FontSource)}
  {#if source === 'upload'}
    <div class="mt-lg gap-lg flex flex-col">
      {#each FONT_SLOTS as name (name)}
        <FormField
          type="file"
          id="{uid}-{name}"
          label={t(`adminApp.branding.font.files.${name}`)}
          hint={name === 'bold' ? t('adminApp.branding.font.files.boldInfo') : undefined}
          error={fieldsInError.includes(name) ? t('adminApp.branding.errors.fontFace') : undefined}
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
        id="{uid}-stylesheetUrl"
        label={t('adminApp.branding.font.stylesheet.url')}
        hint={t('adminApp.branding.font.stylesheet.info')}
        error={fieldsInError.includes('stylesheetUrl') ? t('adminApp.branding.errors.stylesheetUrl') : undefined}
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
  data-save
  use:commandForm={send('saveFont', payloadOf)}
  bind:this={saveForm}
  onchange={() => void chosenFiles.check()}
  {...concatClass(restProps, 'gap-lg flex flex-col')}
  aria-busy={pending || undefined}
  data-testid="branding-font-form">
  <FormField
    type="text"
    id="{uid}-family"
    label={t('adminApp.branding.font.family')}
    hint={t('adminApp.branding.font.familyInfo')}
    error={fieldsInError.includes('family') ? t('adminApp.branding.errors.fontFamily') : undefined}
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
    {dirty}
    guardsLeave={false}
    {pending}
    submitDisabled={!!blockedReasonId}
    submitDisabledReasonId={blockedReasonId}
    onDisabledPress={handleBlockedSave}
    {status}
    statusLive={false}
    messages={otherIssues.length > 0 ? otherMessages : undefined}
    submitTestId="branding-font-save"
    statusTestId="branding-font-save-status" />
</form>
