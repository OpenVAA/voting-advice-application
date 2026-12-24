<!--@component

# Partner logo form

The form of one partner logo of the branding editor, new or stored: image inputs for the light and the dark logo, each previewed in its own scheme, a disclosure with a light and a dark replacement for each supported locale, the alt text in a multilingual input and the link in a URL input. Save posts the entry to the page's `savePartnerLogo` action; each stored dark or locale image has its own Remove, which posts to `removePartnerLogoImage` after a confirmation.

- Each image is a `BrandingImageField`, whose input belongs to the save form and whose Remove posts a form of its own. The alt text and the link are posted by hidden fields of the save form.
- A new entry needs a light logo. A dark input is disabled until its light image exists, stored or chosen, as the server requires.
- Every file input states the partner logo's types and size limits.
- Save and each Remove stay in the Tab order while `blockedReasonId` is given, blocked and described by that box; pressing Save then moves focus to the box.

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
  import { Input } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import BrandingImageField from './BrandingImageField.svelte';
  import {
    PARTNER_LOGO_MAX_BYTES,
    partnerLogoMaxSizeText,
    partnerLogoTypes,
    partnerLogoTypesText
  } from './imageSlotInfo';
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

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const formId = `${uid}-save`;

  const accept = partnerLogoTypes().accept;
  const locales = staticSettings.supportedLocales.map(({ code }) => code);

  /** The types and size limits of every file, as each file input states them. */
  const fileInfo = $derived(
    t('adminApp.branding.partnerLogos.fileInfo', {
      types: partnerLogoTypesText(ctx.locale),
      size: partnerLogoMaxSizeText(ctx.locale, false),
      svgSize: partnerLogoMaxSizeText(ctx.locale, true)
    })
  );

  /** The stored address each input's chosen file was chosen over, `null` for none, by the input's name. A changed address empties the input, so a dark input waiting for its light image is open only while a file is chosen over no address. */
  let chosenOver = $state<Record<string, string | null | undefined>>({});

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

  function slug(variant: string): string {
    return variant.replaceAll('.', '-');
  }

  function handleBlockedSave(): void {
    if (blockedReasonId) document.getElementById(blockedReasonId)?.focus();
  }
</script>

{#snippet fileField(field: FileField)}
  {@const variant = field.removeVariant}
  <BrandingImageField
    scheme={field.name.endsWith('dark') ? 'dark' : 'light'}
    label={field.label}
    name={field.name}
    form={formId}
    url={field.url}
    {accept}
    maxFilesize={PARTNER_LOGO_MAX_BYTES}
    sizeText={fileInfo}
    required={field.name === 'light' && !entry}
    needsLight={!!field.needsLight && chosenOver[field.needsLight] !== null}
    {blockedReasonId}
    onChange={(value) => (chosenOver[field.name] = value ? field.url : undefined)}
    testId="branding-partner-logo-file-{slug(field.name)}"
    removal={entry && variant
      ? {
          action: '?/removePartnerLogoImage',
          fields: { id: entry.id, variant, expectedVersion: version ?? '' },
          text: t('adminApp.branding.partnerLogos.removeImage', { image: field.label }),
          question: t('adminApp.branding.partnerLogos.removeImageConfirm', { image: field.label }),
          confirmLabel: t('adminApp.branding.partnerLogos.removeConfirmLabel'),
          testId: `branding-partner-logo-remove-${slug(variant)}`,
          submit
        }
      : undefined} />
{/snippet}

<fieldset {...concatClass(restProps, 'gap-lg flex min-w-0 flex-col')}>
  <legend class="mb-sm font-bold">
    {entry ? t('adminApp.branding.partnerLogos.entry', { position }) : t('adminApp.branding.partnerLogos.new')}
  </legend>

  {#each mainFields as field (field.name)}
    {@render fileField(field)}
  {/each}

  <details data-testid="branding-partner-logo-locales">
    <summary
      class="min-h-touch focus-visible:outline-base-content cursor-pointer py-12 font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
      >{t('adminApp.branding.partnerLogos.localeImages')}</summary>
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
