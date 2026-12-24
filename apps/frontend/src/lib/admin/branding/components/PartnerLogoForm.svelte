<!--@component

# Partner logo form

The form of one partner logo of the branding editor, new or stored: image inputs for the light and the dark logo, each previewed in its own scheme, a disclosure with a light and a dark replacement for each supported locale, the alt text in a multilingual input and the link in a URL input. Save posts the entry to the page's `savePartnerLogo` action; each stored dark or locale image has its own Remove, which posts to `removePartnerLogoImage` after a confirmation.

- The inputs belong to the save form through their `form` attribute, and the alt text and the link are posted by hidden fields of it, so the removal controls, which are not part of it, sit beside them without submitting it.
- A new entry needs a light logo. A dark input is disabled until its light image exists, stored or chosen, as the server requires.
- Every file input states the partner logo's types and size limits.
- Save stays in the Tab order while `blockedReasonId` is given, described by that box; pressing it then moves focus to the box.

### Properties

- `entry`: the stored partner logo, or none for a new one.
- `position`: the entry's position in the list, from 1, which names it in the legend.
- `version`: the settings row's version, posted as `expectedVersion`.
- `pending`: whether a save of the entry is in progress.
- `blockedReasonId`: the id of the box saying why the partner logos cannot be saved.
- `status`: the outcome of the latest save or image removal, shown above Save, as `FormActions` takes it. The caller announces it.
- `submit`: the enhance callback of the forms.
- `onCancel`: called when Cancel is pressed.
- Any valid attributes of a `<fieldset>` element.

### Usage

```tsx
<PartnerLogoForm {entry} position={2} version={data.version} pending={false} {submit} onCancel={close} />
```
-->

<script lang="ts">
  import { staticSettings } from '@openvaa/app-shared';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import { PARTNER_LOGO_MAX_BYTES, partnerLogoTypes } from './imageSlotInfo';
  import type { PartnerLogoFormProps } from './PartnerLogoForm.type';

  /** One file field of the form: its posted name, its label, its stored image, the variant its removal posts and whether it waits for a light image. */
  type FileField = {
    name: string;
    label: string;
    url: string | null;
    removeVariant?: string;
    needsLight?: string;
  };

  let {
    entry,
    position,
    version,
    pending,
    blockedReasonId,
    submit,
    status,
    onCancel,
    ...restProps
  }: PartnerLogoFormProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  const uid = $props.id();
  const formId = `${uid}-save`;
  const infoId = `${uid}-info`;

  const accept = partnerLogoTypes().accept;
  const locales = staticSettings.supportedLocales.map(({ code }) => code);

  /** The names of the light inputs a file is chosen in. */
  let chosen = $state<Record<string, boolean>>({});

  /** The stored alt text, compared by content: reloaded data with the same alt leaves an edit in progress alone. */
  const storedAlt = $derived(JSON.stringify(entry?.alt ?? {}));
  /** The alt text as edited, reset to the stored one whenever that changes. */
  let altText = $derived<LocalizedString>(JSON.parse(storedAlt));
  /** The link as edited, reset to the stored one whenever that changes. */
  let href = $derived(entry?.href ?? '');

  const mainFields = $derived<Array<FileField>>([
    { name: 'light', label: t('adminApp.branding.partnerLogos.light'), url: entry?.url ?? null },
    {
      name: 'dark',
      label: t('adminApp.branding.partnerLogos.dark'),
      url: entry?.urlDark ?? null,
      removeVariant: 'dark',
      needsLight: entry ? undefined : 'light'
    }
  ]);

  const localeFields = $derived(
    locales.map((code) => {
      const language = t(assertTranslationKey(`lang.${code}`));
      const stored = entry?.byLocale[code];
      return {
        code,
        fields: [
          {
            name: `locale.${code}.light`,
            label: t('adminApp.branding.partnerLogos.localeLight', { language }),
            url: stored?.url ?? null,
            removeVariant: `locale.${code}`
          },
          {
            name: `locale.${code}.dark`,
            label: t('adminApp.branding.partnerLogos.localeDark', { language }),
            url: stored?.urlDark ?? null,
            removeVariant: `locale.${code}.dark`,
            needsLight: stored?.url ? undefined : `locale.${code}.light`
          }
        ] satisfies Array<FileField>
      };
    })
  );

  let removeForms: Record<string, HTMLFormElement | undefined> = $state({});

  function slug(variant: string): string {
    return variant.replaceAll('.', '-');
  }

  function handleBlockedSave(): void {
    if (blockedReasonId) document.getElementById(blockedReasonId)?.focus();
  }
</script>

{#snippet fileField(field: FileField)}
  {@const disabled = !!field.needsLight && !chosen[field.needsLight]}
  <!-- Each image is previewed in its own scheme, whatever the editor's. -->
  <div class="gap-sm p-md flex flex-col rounded-lg" data-theme={field.name.endsWith('dark') ? 'dark' : 'light'}>
    <Input
      type="image"
      id="{uid}-{slug(field.name)}"
      label={field.label}
      value={field.url ? { url: field.url } : null}
      name={field.name}
      form={formId}
      {accept}
      imageFit="contain"
      maxFilesize={PARTNER_LOGO_MAX_BYTES}
      imageInfo={t('adminApp.branding.partnerLogos.fileInfo')}
      required={field.name === 'light' && !entry}
      {disabled}
      aria-describedby={infoId}
      onChange={(value) => (chosen[field.name] = !!value)}
      containerProps={{ 'data-testid': `branding-partner-logo-file-${slug(field.name)}` }} />
    {#if field.url && field.removeVariant && entry}
      {@const variant = field.removeVariant}
      <ButtonWithConfirmation
        variant="secondary"
        color="warning"
        icon="trash"
        text={t('adminApp.branding.partnerLogos.removeImage', { image: field.label })}
        modalTitle={t('adminApp.branding.partnerLogos.removeImageConfirm', { image: field.label })}
        confirmLabel={t('adminApp.branding.partnerLogos.removeConfirmLabel')}
        disabled={!!blockedReasonId}
        disabledReasonId={blockedReasonId}
        onConfirm={() => removeForms[variant]?.requestSubmit()}
        data-testid="branding-partner-logo-remove-{slug(variant)}" />
    {/if}
  </div>
{/snippet}

<fieldset {...concatClass(restProps, 'gap-lg flex min-w-0 flex-col')} aria-describedby={infoId}>
  <legend class="mb-sm font-bold">
    {entry ? t('adminApp.branding.partnerLogos.entry', { position }) : t('adminApp.branding.partnerLogos.new')}
  </legend>
  <p id={infoId} class="text-secondary text-sm">{t('adminApp.branding.partnerLogos.fileInfo')}</p>

  {#each mainFields as field (field.name)}
    {@render fileField(field)}
  {/each}

  <details class="gap-sm flex flex-col" data-testid="branding-partner-logo-locales">
    <summary class="cursor-pointer font-bold">{t('adminApp.branding.partnerLogos.localeImages')}</summary>
    <div class="gap-md mt-md flex flex-col">
      {#each localeFields as { code, fields } (code)}
        {#each fields as field (field.name)}
          {@render fileField(field)}
        {/each}
      {/each}
    </div>
  </details>

  <Input
    type="text-multilingual"
    id="{uid}-alt"
    label={t('adminApp.branding.partnerLogos.alt')}
    info={t('adminApp.branding.partnerLogos.altInfo')}
    value={altText}
    onChange={(value) => (altText = { ...((value as LocalizedString | null) ?? {}) })}
    containerProps={{ 'data-testid': 'branding-partner-logo-alt' }} />
  {#each locales as code (code)}
    <input type="hidden" name="alt.{code}" form={formId} value={altText[code] ?? ''} />
  {/each}

  <Input
    type="url"
    id="{uid}-href"
    label={t('adminApp.branding.partnerLogos.href')}
    info={t('adminApp.branding.partnerLogos.hrefInfo')}
    validate={false}
    commitOn="input"
    value={href}
    onChange={(value) => (href = typeof value === 'string' ? value : '')}
    containerProps={{ 'data-testid': 'branding-partner-logo-href' }} />
  <input type="hidden" name="href" form={formId} value={href} />

  <form
    id={formId}
    method="POST"
    action="?/savePartnerLogo"
    enctype="multipart/form-data"
    use:enhance={submit}
    aria-busy={pending || undefined}
    class="hidden"
    data-testid="branding-partner-logo-form">
    <input type="hidden" name="expectedVersion" value={version ?? ''} />
    {#if entry}
      <input type="hidden" name="id" value={entry.id} />
    {/if}
  </form>

  {#if entry}
    {#each [...mainFields, ...localeFields.flatMap(({ fields }) => fields)] as field (field.name)}
      {#if field.url && field.removeVariant}
        <!-- The form holds no button: the confirmation outside it submits it. -->
        <form
          method="POST"
          action="?/removePartnerLogoImage"
          use:enhance={submit}
          bind:this={removeForms[field.removeVariant]}
          class="hidden">
          <input type="hidden" name="id" value={entry.id} />
          <input type="hidden" name="variant" value={field.removeVariant} />
          <input type="hidden" name="expectedVersion" value={version ?? ''} />
        </form>
      {/if}
    {/each}
  {/if}

  <FormActions
    submitLabel={t('adminApp.branding.partnerLogos.save')}
    form={formId}
    {pending}
    submitDisabled={!!blockedReasonId}
    submitDisabledReasonId={blockedReasonId}
    onDisabledPress={handleBlockedSave}
    cancelLabel={t('adminApp.branding.partnerLogos.cancel')}
    {onCancel}
    {status}
    statusLive={false}
    submitTestId="branding-partner-logo-save"
    cancelTestId="branding-partner-logo-cancel"
    statusTestId="branding-partner-logo-save-status" />
</fieldset>
