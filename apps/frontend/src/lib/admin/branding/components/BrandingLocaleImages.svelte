<!--@component

# Branding locale images

The replacement images per language of one branding image, in a disclosure: a light and a dark `BrandingImageField` for each locale the project offers. Used by `ImageSlotForm` and `PartnerLogoForm`.

- Each file is posted by the save form under the name `localeFileName` gives, e.g. `locale.fi.light`.
- Every input is disabled while the image itself has no light file, and a language's dark input until that language has a light image, stored or chosen. A disabled input says which image to add first.

### Properties

- `byLocale`: the addresses of the stored replacement images, by locale.
- `summary`: the text of the disclosure's summary.
- `info`: a paragraph shown before the fields. Default: `undefined`
- `lightLabel`: the label of a language's light image.
- `darkLabel`: the label of a language's dark image.
- `form`: the id of the save form.
- `accept`: the file types the inputs take.
- `maxFilesize`: the largest file the inputs take, in bytes.
- `sizeText`: the sentence on the size limits.
- `blockedReasonId`: the id of the box saying why no image can be removed.
- `describedBy`: the ids of further texts that describe the inputs.
- `idPrefix`: what the id of each image input begins with.
- `testIdPrefix`: what the test ids begin with.
- `disabled`: whether the image itself has no light file yet. Default: `false`
- `errorFields`: the names of the fields in error.
- `removal`: the removal of a field's stored image, or `undefined` for a field without one.

### Usage

```tsx
<BrandingLocaleImages
  byLocale={current.byLocale}
  summary={t('adminApp.branding.images.locale.images')}
  lightLabel={(language) => t('adminApp.branding.images.locale.light', { language })}
  darkLabel={(language) => t('adminApp.branding.images.locale.dark', { language })}
  form={formId}
  {accept}
  {maxFilesize}
  {sizeText}
  idPrefix={uid}
  testIdPrefix="branding-image"
  disabled={!current.url}
  errorFields={fieldsInError}
  removal={localeRemoval} />
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/index.ts';
  import BrandingImageField from './BrandingImageField.svelte';
  import { slug } from './imageFields';
  import { localeFileName } from '../imageFileName';
  import type { BrandingLocaleImage, BrandingLocaleImagesProps } from './BrandingLocaleImages.type';

  let {
    byLocale,
    summary,
    info,
    lightLabel,
    darkLabel,
    form,
    accept,
    maxFilesize,
    sizeText,
    blockedReasonId,
    describedBy,
    idPrefix,
    testIdPrefix,
    disabled = false,
    errorFields,
    removal
  }: BrandingLocaleImagesProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  /** The locales the project offers. */
  const locales = projectLocales();

  /** The stored address each locale's light file was chosen over, `null` for none, by locale. A changed address empties the input, so a dark input waiting for its light image is open only while a file is chosen over no address. A choice over no address is forgotten once the locale has a stored image, so it does not count again after that image is removed. */
  let chosenOver = $state<Record<string, string | null | undefined>>({});

  $effect(() => {
    for (const code of locales)
      if (byLocale[code]?.url && untrack(() => chosenOver[code]) === null) chosenOver[code] = undefined;
  });

  const localeFields = $derived(
    locales.map((code) => {
      const language = t(assertTranslationKey(`lang.${code}`));
      const url = byLocale[code]?.url ?? null;
      const urlDark = byLocale[code]?.urlDark ?? null;
      const light = {
        name: localeFileName(code, 'light'),
        variant: 'light',
        label: lightLabel(language),
        url,
        removesDark: !!urlDark
      } satisfies BrandingLocaleImage;
      const dark = {
        name: localeFileName(code, 'dark'),
        variant: 'dark',
        label: darkLabel(language),
        url: urlDark,
        removesDark: false
      } satisfies BrandingLocaleImage;
      return {
        code,
        fields: [light, dark],
        needsSlotImage: disabled ? t('adminApp.branding.images.locale.needsSlotImage') : undefined,
        needsLocaleImage:
          !url && chosenOver[code] !== null
            ? t('adminApp.branding.images.locale.needsLocaleImage', { image: light.label })
            : undefined
      };
    })
  );
</script>

<details data-testid="{testIdPrefix}-locales">
  <summary
    class="min-h-touch focus-visible:outline-base-content cursor-pointer py-12 font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
    >{summary}</summary>
  {#if info}
    <p class="text-secondary text-sm">{info}</p>
  {/if}
  <div class="gap-md mt-md flex flex-col">
    {#each localeFields as { code, fields, needsSlotImage, needsLocaleImage } (code)}
      {#each fields as field (field.name)}
        <BrandingImageField
          scheme={field.variant}
          label={field.label}
          id="{idPrefix}-{slug(field.name)}"
          name={field.name}
          {form}
          url={field.url}
          {accept}
          {maxFilesize}
          {sizeText}
          needsImage={needsSlotImage ?? (field.variant === 'dark' ? needsLocaleImage : undefined)}
          {blockedReasonId}
          error={errorFields.includes(field.name) ? t('adminApp.branding.errors.imageMissing') : undefined}
          {describedBy}
          onChange={field.variant === 'light'
            ? (value) => (chosenOver[code] = value ? field.url : undefined)
            : undefined}
          testId="{testIdPrefix}-file-{slug(field.name)}"
          removal={removal(field)} />
      {/each}
    {/each}
  </div>
</details>
