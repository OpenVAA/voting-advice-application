<!--@component

# Image slot

One image slot of the branding editor (the logo, the favicon, one of the three app posters, the link preview image or a content page's hero image): an image input for the light and the dark image, each previewed in its own scheme, a Remove for each stored one, and for a poster, the link preview image or a page hero its alt text in a multilingual input. A save posts to the page's `saveImage` action, or `savePageHero` for a page hero slot; a removal posts its own form to `removeImage`, or `removePageHero`.

- The inputs belong to the save form through their `form` attribute, so the removal controls, which are not part of it, sit beside them without submitting it.
- The dark input is disabled until the slot has a light image, stored or chosen.
- Removing the light image removes the dark one too, and its confirmation says so.
- The slot ends in the kit's save row, `FormActions`: Save and the outcome of the slot's latest save or removal stay in view at the bottom of the window while the slot is on screen.
- Save stays in the Tab order while `blockedReasonId` is given, described by that box; pressing it then moves focus to the box.

### Properties

- `imageSlot`: the slot.
- `current`: the slot as stored.
- `pending`: whether a save of the slot is in progress.
- `version`: the settings row's version, posted as `expectedVersion`.
- `blockedReasonId`: the id of the box saying why this group cannot be saved.
- `submit`: the enhance callback of the slot's forms.
- `status`: the outcome of the latest save or removal, shown above Save, as `FormActions` takes it. The caller announces it.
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
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import { imageMaxBytes, imageSizeText, imageTypes, SLOT_LABELS } from './imageSlotInfo';
  import { isPageHeroSlot } from '../brandingGroups';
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
  const isPoster = $derived(
    isPageHero ||
      imageSlot === 'poster' ||
      imageSlot === 'contestantPoster' ||
      imageSlot === 'adminPoster' ||
      imageSlot === 'shareImage'
  );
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

  let lightChosen = $state(false);
  const darkDisabled = $derived(!current.url && !lightChosen);

  let removeForms: Record<Variant, HTMLFormElement | undefined> = $state({ light: undefined, dark: undefined });

  function urlOf(variant: Variant): string | null {
    return variant === 'light' ? current.url : current.urlDark;
  }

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
    {@const url = urlOf(variant)}
    {@const disabled = variant === 'dark' && darkDisabled}
    <!-- Each image is previewed in its own scheme, whatever the editor's, so a light logo meant for the dark scheme stays visible. -->
    <div class="gap-sm p-md flex flex-col rounded-lg" data-theme={variant}>
      <Input
        type="image"
        id="{uid}-{variant}"
        label={t(VARIANT_KEYS[variant].label)}
        value={url ? { url } : null}
        name={variant}
        form={formId}
        {accept}
        imageFit="contain"
        {maxFilesize}
        imageInfo={disabled ? `${t('adminApp.branding.images.darkNeedsLight')} ${sizeText}` : sizeText}
        {disabled}
        aria-describedby={infoId}
        onChange={variant === 'light' ? (value) => (lightChosen = !!value) : undefined}
        containerProps={{ 'data-testid': `branding-image-file-${variant}` }} />
      {#if url}
        <ButtonWithConfirmation
          variant="secondary"
          color="warning"
          icon="trash"
          text={t('adminApp.branding.images.removeVariant', {
            slot: slotName,
            variant: t(VARIANT_KEYS[variant].word)
          })}
          modalTitle={t(removeConfirmKey(variant))}
          confirmLabel={t(
            variant === 'light' ? 'adminApp.branding.images.removeLight' : 'adminApp.branding.images.removeDark'
          )}
          onConfirm={() => removeForms[variant]?.requestSubmit()}
          data-testid="branding-image-remove-{variant}" />
      {/if}
    </div>
  {/each}

  {#if isPoster}
    <Input
      type="text-multilingual"
      id="{uid}-alt"
      label={t('adminApp.branding.images.alt.legend')}
      info={t('adminApp.branding.images.alt.info')}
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

  {#each ['light', 'dark'] as const as variant (variant)}
    <!-- The form holds no button: the confirmation outside it submits it. -->
    <form method="POST" action={removeAction} use:enhance={submit} bind:this={removeForms[variant]} class="hidden">
      <input type="hidden" name="slot" value={imageSlot} />
      <input type="hidden" name="variant" value={variant} />
      <input type="hidden" name="expectedVersion" value={version ?? ''} />
    </form>
  {/each}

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
    statusTestId="branding-image-status-{imageSlot}" />
</fieldset>
