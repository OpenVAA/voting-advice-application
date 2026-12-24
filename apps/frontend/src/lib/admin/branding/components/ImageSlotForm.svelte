<!--@component

# Image slot

One image slot of the branding editor (the logo, the favicon, one of the three app posters, the link preview image or a content page's hero image): an image input for the light and the dark image, each previewed in its own scheme, a Remove for each stored one, and for a poster, the link preview image or a page hero its alt text in a multilingual input. A save posts to the page's `saveImage` action, or `savePageHero` for a page hero slot; a removal posts its own form to `removeImage`, or `removePageHero`.

- Each image is a `BrandingImageField`, whose input belongs to the save form and whose Remove posts a form of its own.
- The dark input is disabled until the slot has a light image, stored or chosen.
- Removing the light image removes the dark one too, and its confirmation says so.
- The slot ends in the kit's save row, `FormActions`: Save and the outcome of the slot's latest save or removal stay in view at the bottom of the window while the slot is on screen.
- Save and each Remove stay in the Tab order while `blockedReasonId` is given, blocked and described by that box; pressing Save then moves focus to the box.

### Properties

- `imageSlot`: the slot.
- `current`: the slot as stored.
- `pending`: whether a save of the slot is in progress.
- `version`: the settings row's version, posted as `expectedVersion`.
- `blockedReasonId`: the id of the box saying why this group cannot be saved.
- `submit`: the enhance callback of the slot's forms.
- `status`: the outcome of the latest save or removal, shown above Save, as `FormActions` takes it. The caller announces it.
- `issues`: the validation issues of the latest refused save, each shown at its field, and by path and message above Save where it concerns none. The first field in error takes focus. Default: `[]`
- `note`: a note shown before the inputs and describing the slot. Default: `undefined`
- Any valid attributes of a `<fieldset>` element.

### Usage

```tsx
<ImageSlotForm
  imageSlot="poster"
  current={data.images.poster}
  pending={submitting === 'saveImage:poster'}
  version={data.version}
  {submit} />
```
-->

<script lang="ts">
  import { staticSettings } from '@openvaa/app-shared';
  import { untrack } from 'svelte';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import BrandingImageField from './BrandingImageField.svelte';
  import { imageMaxBytes, imageSizeText, imageTypes, SLOT_LABELS } from './imageSlotInfo';
  import IssueList from './IssueList.svelte';
  import { isPageHeroSlot, isPosterSlot, pageOfHeroSlot } from '../brandingGroups';
  import type { TranslationKey } from '#types/generated/translationKey.ts';
  import type { ImageSlotFormProps } from './ImageSlotForm.type';

  type Variant = 'light' | 'dark';

  let {
    imageSlot,
    current,
    pending,
    version,
    blockedReasonId,
    submit,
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

  const VARIANT_KEYS: Record<Variant, { label: TranslationKey; word: TranslationKey }> = {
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
  const isPoster = $derived(isPageHero || isPosterSlot(imageSlot));
  const saveAction = $derived(isPageHero ? '?/savePageHero' : '?/saveImage');
  const removeAction = $derived(isPageHero ? '?/removePageHero' : '?/removeImage');
  const slotName = $derived(t(SLOT_LABELS[imageSlot].name));
  const accept = $derived(imageTypes(imageSlot).accept);
  const sizeText = $derived(imageSizeText(imageSlot, ctx.locale, t));
  const maxFilesize = $derived(imageMaxBytes(imageSlot));

  /** The supported locales, whose alt text each posts as a field of the save form. */
  const altLocales = staticSettings.supportedLocales.map(({ code }) => code);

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

  /** Where the slot's image is stored, as the issues name it. */
  const storedPath = $derived(isPageHeroSlot(imageSlot) ? `pages.${pageOfHeroSlot(imageSlot)}.hero.image` : imageSlot);
  /** The fields the issues concern. */
  const fieldsInError = $derived(issues.map(({ path }) => fieldOf(path)));
  const otherIssues = $derived(issues.filter((_, index) => !fieldsInError[index]));

  function fieldOf(path: string): 'light' | 'alt' | undefined {
    if (path === `${storedPath}.path`) return 'light';
    if (isPoster && `${path}.`.startsWith(`${storedPath}.alt.`)) return 'alt';
    return undefined;
  }

  $effect(() => {
    if (issues.length === 0) return;
    untrack(() => {
      if (fieldsInError.includes('light')) document.getElementById(`${uid}-light-image-label`)?.focus();
      else if (fieldsInError.includes('alt')) document.getElementById(`${uid}-alt-${ctx.locale}`)?.focus();
    });
  });

  function removeConfirmKey(variant: Variant): TranslationKey {
    if (variant === 'dark') return 'adminApp.branding.images.removeDarkConfirm';
    return current.urlDark
      ? 'adminApp.branding.images.removeLightWithDarkConfirm'
      : 'adminApp.branding.images.removeLightConfirm';
  }

  function handleBlockedSave(): void {
    if (blockedReasonId) document.getElementById(blockedReasonId)?.focus();
  }
</script>

<fieldset
  {...concatClass(restProps, 'gap-lg flex min-w-0 flex-col')}
  aria-describedby={note ? `${infoId} ${noteId}` : infoId}
  data-testid="branding-image-slot-{imageSlot}">
  <legend class="mb-sm font-bold">{slotName}</legend>
  <p id={infoId} class="text-secondary text-sm">{t(SLOT_LABELS[imageSlot].info)}</p>
  {#if note}
    <p id={noteId} class="text-secondary text-sm" data-testid="branding-image-note">{note}</p>
  {/if}
  {#if imageSlot === 'publisherLogo'}
    <p class="text-secondary text-sm">{t('adminApp.branding.images.slots.logoMailInfo')}</p>
  {/if}

  {#each ['light', 'dark'] as const as variant (variant)}
    <BrandingImageField
      scheme={variant}
      label={t(VARIANT_KEYS[variant].label)}
      id="{uid}-{variant}"
      name={variant}
      form={formId}
      url={variant === 'light' ? current.url : current.urlDark}
      {accept}
      {maxFilesize}
      {sizeText}
      needsLight={variant === 'dark' && darkDisabled}
      {blockedReasonId}
      error={variant === 'light' && fieldsInError.includes('light')
        ? t('adminApp.branding.errors.imageMissing')
        : undefined}
      describedBy={infoId}
      onChange={variant === 'light' ? (value) => (lightChosen = !!value) : undefined}
      testId="branding-image-file-{variant}"
      removal={{
        action: removeAction,
        fields: { slot: imageSlot, variant, expectedVersion: version ?? '' },
        text: t('adminApp.branding.images.removeVariant', { slot: slotName, variant: t(VARIANT_KEYS[variant].word) }),
        question: t(removeConfirmKey(variant)),
        confirmLabel: t(
          variant === 'light' ? 'adminApp.branding.images.removeLight' : 'adminApp.branding.images.removeDark'
        ),
        testId: `branding-image-remove-${variant}`,
        submit
      }} />
  {/each}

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
    {#each altLocales as code (code)}
      <input type="hidden" name="alt.{code}" form={formId} value={altText[code] ?? ''} />
    {/each}
  {/if}

  <form
    id={formId}
    method="POST"
    action={saveAction}
    enctype="multipart/form-data"
    use:enhance={submit}
    aria-busy={pending || undefined}
    class="hidden"
    data-testid="branding-image-form-{imageSlot}">
    <input type="hidden" name="slot" value={imageSlot} />
    <input type="hidden" name="expectedVersion" value={version ?? ''} />
  </form>

  <FormActions
    submitLabel={t('adminApp.branding.images.save', { slot: slotName })}
    form={formId}
    {pending}
    submitDisabled={!!blockedReasonId}
    submitDisabledReasonId={blockedReasonId}
    onDisabledPress={handleBlockedSave}
    {status}
    statusLive={false}
    submitTestId="branding-image-save-{imageSlot}"
    statusTestId="branding-image-status-{imageSlot}">
    {#snippet messages()}
      {#if otherIssues.length > 0}
        <StatusBanner mode="static" tone="error" data-testid="branding-other-issues">
          <IssueList issues={otherIssues} />
        </StatusBanner>
      {/if}
    {/snippet}
  </FormActions>
</fieldset>
