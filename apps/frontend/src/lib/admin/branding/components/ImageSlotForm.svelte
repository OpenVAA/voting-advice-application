<!--@component

# Image slot

One image slot of the branding editor (the logo, the favicon, one of the three app posters, the link preview image or a content page's hero image): an image input for the light and the dark image, each previewed in its own scheme, a Remove for each stored one, for every slot but the favicon the `BrandingLocaleImages` disclosure with a light and a dark replacement for each locale the project offers, and for a poster, the link preview image or a page hero its alt text in a multilingual input. A save calls the Command `saveBrandingImage`, or `savePageHero` for a page hero slot; a removal, a form of its own, `removeBrandingImage` or `removePageHero`.

- Each image is a `BrandingImageField`, whose input belongs to the save form and whose Remove has a form of its own.
- The dark input, and every locale's inputs, are disabled until the slot has a light image, stored or chosen; each says which image to add first.
- Removing a light image, the slot's or a locale's, removes its dark one too, and removing the slot's light image the replacements of every locale. The confirmation says so.
- The slot ends in the kit's save row, `FormActions`: Save and the outcome of the slot's latest save or removal stay in view at the bottom of the window while the slot is on screen.
- Save and each Remove stay in the Tab order while `blockedReasonId` is given, blocked and described by that box; pressing Save then moves focus to the box.

### Properties

- `imageSlot`: the slot.
- `current`: the slot as stored.
- `pending`: whether a save of the slot is in progress.
- `version`: the settings row's version, sent as `expectedVersion`.
- `blockedReasonId`: the id of the box saying why this group cannot be saved.
- `send`: how the slot's forms call their Commands.
- `status`: the outcome of the latest save or removal, shown above Save, as `FormActions` takes it. The caller announces it.
- `issues`: the validation issues of the latest refused save, each shown at its field, and by path and message above Save where it concerns none. The first field in error takes focus. Default: `[]`
- `note`: a note shown before the inputs and describing the slot. Default: `undefined`
- Any valid attributes of a `<fieldset>` element.

### Usage

```tsx
<ImageSlotForm
  imageSlot="poster"
  current={data.images.poster}
  pending={submitting === 'saveBrandingImage:poster'}
  version={data.version}
  {send} />
```
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { commandForm } from '#lib/commands/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { labelClass } from '#lib/components/input/shared.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import BrandingImageField from './BrandingImageField.svelte';
  import BrandingLocaleImages from './BrandingLocaleImages.svelte';
  import { createChosenFiles } from './chosenFiles.svelte';
  import { focusImageField, slug } from './imageFields';
  import { imageMaxBytes, imageSizeText, imageTypes, SLOT_LABELS } from './imageSlotInfo';
  import IssueList from './IssueList.svelte';
  import { isLocalizedSlot, isPageHeroSlot, isPosterSlot, pageOfHeroSlot } from '../brandingGroups';
  import { altOf, filesOf } from '../brandingSend';
  import { IMAGE_VARIANTS, localeFileName } from '../imageFileName';
  import type { TranslationKey } from '#types/generated/translationKey.ts';
  import type { ImageSlot, PageHeroSlot } from '../brandingGroups';
  import type { BrandingFormOptions } from '../brandingSend';
  import type { ImageFileName, ImageVariant } from '../imageFileName';
  import type { BrandingImageRemoval } from './BrandingImageField.type';
  import type { BrandingLocaleImage } from './BrandingLocaleImages.type';
  import type { ImageSlotFormProps } from './ImageSlotForm.type';

  let {
    imageSlot,
    current,
    pending,
    version,
    blockedReasonId,
    send,
    note,
    status,
    issues = [],
    ...restProps
  }: ImageSlotFormProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const formId = `${uid}-save`;
  const infoId = `${uid}-info`;
  const noteId = `${uid}-note`;

  const VARIANT_KEYS: Record<ImageVariant, { label: TranslationKey; word: TranslationKey }> = {
    light: {
      label: 'adminApp.branding.images.light',
      word: 'adminApp.branding.images.variants.light'
    },
    dark: {
      label: 'adminApp.branding.images.dark',
      word: 'adminApp.branding.images.variants.dark'
    }
  };

  const isPageHero = $derived(isPageHeroSlot(imageSlot));
  const isLocalized = $derived(isLocalizedSlot(imageSlot));
  const isPoster = $derived(isPageHero || isPosterSlot(imageSlot));
  const slotName = $derived(t(SLOT_LABELS[imageSlot].name));
  const accept = $derived(imageTypes(imageSlot).accept);
  const sizeText = $derived(imageSizeText(imageSlot, ctx.locale, t));
  const maxFilesize = $derived(imageMaxBytes(imageSlot));

  /** The locales the project offers, each with an alt text field and, in a slot that takes them, replacement images in the save form. */
  const locales = projectLocales();

  /** The stored alt text, compared by content: reloaded data with the same alt leaves an edit in progress alone. */
  const storedAlt = $derived(JSON.stringify(current.alt ?? {}));
  /** The poster's alt text as edited, reset to the stored one whenever that changes. */
  let altText = $derived<LocalizedString>(JSON.parse(storedAlt));

  /** The stored light address, compared by value: reloaded data with the same address leaves the choice alone. */
  const storedUrl = $derived(current.url);
  /** Whether a light file is chosen, reset whenever the stored address changes, which empties the file input. */
  let lightChosen = $derived.by(() => {
    void storedUrl;
    return false;
  });
  // `lightChosen` is read first, so it is read at every stored address: a derived that is not read misses an address that comes and goes.
  const darkDisabled = $derived(!lightChosen && !current.url);

  let saveForm = $state<HTMLFormElement | undefined>();
  const chosenFiles = createChosenFiles(
    () => saveForm,
    () => version
  );
  const dirty = $derived(
    chosenFiles.any || locales.some((code) => (altText[code] ?? '') !== (current.alt?.[code] ?? ''))
  );

  /** Where the slot's image is stored, as the issues name it. */
  const storedPath = $derived(isPageHeroSlot(imageSlot) ? `pages.${pageOfHeroSlot(imageSlot)}.hero.image` : imageSlot);
  /** The fields the issues concern. */
  const fieldsInError = $derived(issues.map(({ path }) => fieldOf(path)));
  const otherIssues = $derived(issues.filter((_, index) => !fieldsInError[index]));

  /** The field an issue concerns: `light`, `alt` or the name of a locale's light input. */
  function fieldOf(path: string): string | undefined {
    if (path === `${storedPath}.path`) return 'light';
    if (isPoster && `${path}.`.startsWith(`${storedPath}.alt.`)) return 'alt';
    const code = isLocalized ? locales.find((each) => path === `${storedPath}.byLocale.${each}.path`) : undefined;
    return code && localeFileName(code, 'light');
  }

  $effect(() => {
    if (issues.length === 0) return;
    untrack(() => {
      const file = ['light', ...locales.map((code) => localeFileName(code, 'light'))].find((name) =>
        fieldsInError.includes(name)
      );
      const id = file
        ? `${fileId(file)}-image-label`
        : fieldsInError.includes('alt')
          ? `${uid}-alt-${ctx.locale}`
          : undefined;
      focusImageField(id);
    });
  });

  function fileId(name: string): string {
    return `${uid}-${slug(name)}`;
  }

  function removeConfirmKey(variant: ImageVariant): TranslationKey {
    if (variant === 'dark') return 'adminApp.branding.images.removeDarkConfirm';
    if (Object.keys(current.byLocale).length > 0) return 'adminApp.branding.images.removeLightWithLocalesConfirm';
    return current.urlDark
      ? 'adminApp.branding.images.removeLightWithDarkConfirm'
      : 'adminApp.branding.images.removeLightConfirm';
  }

  function saveOf(slot: ImageSlot | PageHeroSlot): BrandingFormOptions {
    function edited(fields: FormData) {
      return { files: filesOf(fields), alt: altOf(fields), expectedVersion: version };
    }
    return isPageHeroSlot(slot)
      ? send('savePageHero', (fields) => ({ slot, ...edited(fields) }))
      : send('saveBrandingImage', (fields) => ({ slot, ...edited(fields) }));
  }

  function removalOf(slot: ImageSlot | PageHeroSlot, variant: ImageFileName): BrandingFormOptions {
    return isPageHeroSlot(slot)
      ? send('removePageHero', () => ({ slot, variant, expectedVersion: version }))
      : send('removeBrandingImage', () => ({ slot, variant, expectedVersion: version }));
  }

  function localeRemoval({ name, variant, label, removesDark }: BrandingLocaleImage): BrandingImageRemoval {
    return {
      options: removalOf(imageSlot, name),
      text: t('adminApp.branding.images.locale.remove', { image: label }),
      question: t(
        removesDark
          ? 'adminApp.branding.images.locale.removeWithDarkConfirm'
          : 'adminApp.branding.images.locale.removeConfirm',
        { image: label }
      ),
      confirmLabel: t(
        variant === 'light' ? 'adminApp.branding.images.removeLight' : 'adminApp.branding.images.removeDark'
      ),
      testId: `branding-image-remove-${slug(name)}`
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

<fieldset
  {...concatClass(restProps, 'gap-lg flex min-w-0 flex-col')}
  onchange={() => void chosenFiles.check()}
  aria-describedby={note ? `${infoId} ${noteId}` : infoId}
  data-testid="branding-image-slot-{imageSlot}">
  <legend class={labelClass}>{slotName}</legend>
  <p id={infoId} class="text-secondary text-sm">{t(SLOT_LABELS[imageSlot].info)}</p>
  {#if note}
    <p id={noteId} class="text-secondary text-sm" data-testid="branding-image-note">{note}</p>
  {/if}
  {#if imageSlot === 'publisherLogo'}
    <p class="text-secondary text-sm">{t('adminApp.branding.images.slots.logoMailInfo')}</p>
  {/if}

  {#each IMAGE_VARIANTS as variant (variant)}
    <BrandingImageField
      scheme={variant}
      label={t(VARIANT_KEYS[variant].label)}
      id={fileId(variant)}
      name={variant}
      form={formId}
      url={variant === 'light' ? current.url : current.urlDark}
      {accept}
      {maxFilesize}
      {sizeText}
      needsImage={variant === 'dark' && darkDisabled ? t('adminApp.branding.images.darkNeedsLight') : undefined}
      {blockedReasonId}
      error={variant === 'light' && fieldsInError.includes('light')
        ? t('adminApp.branding.errors.imageMissing')
        : undefined}
      describedBy={infoId}
      onChange={variant === 'light' ? (value) => (lightChosen = !!value) : undefined}
      testId="branding-image-file-{variant}"
      removal={{
        options: removalOf(imageSlot, variant),
        text: t('adminApp.branding.images.removeVariant', { slot: slotName, variant: t(VARIANT_KEYS[variant].word) }),
        question: t(removeConfirmKey(variant)),
        confirmLabel: t(
          variant === 'light' ? 'adminApp.branding.images.removeLight' : 'adminApp.branding.images.removeDark'
        ),
        testId: `branding-image-remove-${variant}`
      }} />
  {/each}

  {#if isLocalized}
    <BrandingLocaleImages
      byLocale={current.byLocale}
      summary={t('adminApp.branding.images.locale.images')}
      info={t('adminApp.branding.images.locale.info')}
      lightLabel={(language) => t('adminApp.branding.images.locale.light', { language })}
      darkLabel={(language) => t('adminApp.branding.images.locale.dark', { language })}
      form={formId}
      {accept}
      {maxFilesize}
      {sizeText}
      {blockedReasonId}
      describedBy={infoId}
      idPrefix={uid}
      testIdPrefix="branding-image"
      disabled={darkDisabled}
      errorFields={fieldsInError}
      removal={localeRemoval} />
  {/if}

  {#if isPoster}
    <Input
      type="text-multilingual"
      id="{uid}-alt"
      label={t('adminApp.branding.images.alt.legend')}
      info={t('adminApp.branding.images.alt.info')}
      error={fieldsInError.includes('alt') ? t('adminApp.branding.errors.alt') : undefined}
      value={altText}
      onChange={(value) => (altText = { ...((value as LocalizedString | null) ?? {}) })}
      containerProps={{ 'data-testid': 'branding-image-alt' }} />
    {#each locales as code (code)}
      <input type="hidden" name="alt.{code}" form={formId} value={altText[code] ?? ''} />
    {/each}
  {/if}

  <form
    method="POST"
    id={formId}
    bind:this={saveForm}
    data-save
    use:commandForm={saveOf(imageSlot)}
    aria-busy={pending || undefined}
    class="hidden"
    data-testid="branding-image-form-{imageSlot}">
  </form>

  <FormActions
    submitLabel={t('adminApp.branding.images.save', { slot: slotName })}
    form={formId}
    {dirty}
    guardsLeave={false}
    {pending}
    submitDisabled={!!blockedReasonId}
    submitDisabledReasonId={blockedReasonId}
    onDisabledPress={handleBlockedSave}
    {status}
    statusLive={false}
    messages={otherIssues.length > 0 ? otherMessages : undefined}
    submitTestId="branding-image-save-{imageSlot}"
    statusTestId="branding-image-status-{imageSlot}" />
</fieldset>
