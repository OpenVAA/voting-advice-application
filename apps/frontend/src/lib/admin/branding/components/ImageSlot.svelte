<!--@component

# Image slot

One image slot of the branding editor (the logo, the favicon or one of the two front page images): the stored light and dark images previewed on their scheme's background, a file input for each, a Remove for each stored one, and for a front page image its alt text in each supported locale. A save posts to the page's `saveImage` action; a removal posts its own form to `removeImage`.

- The inputs belong to the save form through their `form` attribute, so the removal controls, which are not part of it, sit beside them without submitting it.
- The dark input is disabled until the slot has a light image, stored or chosen.
- Removing the light image removes the dark one too, and its confirmation says so.
- Save stays in the Tab order while `blockedReasonId` is given, described by that box; pressing it then moves focus to the box.

### Properties

- `imageSlot`: the slot.
- `current`: the slot as stored.
- `previewBackground`: the light and dark `base-100` the previews are shown on.
- `pending`: whether a save of the slot is in progress.
- `version`: the settings row's version, posted as `expectedVersion`.
- `blockedReasonId`: the id of the box saying why this group cannot be saved.
- `submit`: the enhance callback of the slot's forms.
- Any valid attributes of a `<fieldset>` element.

### Usage

```tsx
<ImageSlot
  imageSlot="poster"
  current={data.images.poster}
  previewBackground={backgrounds}
  pending={submitting === 'saveImage:poster'}
  version={data.version}
  {submit} />
```
-->

<script lang="ts">
  import { staticSettings } from '@openvaa/app-shared';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import { imageSizeText, imageTypes, SLOT_LABELS } from './imageSlotInfo';
  import type { TranslationKey } from '#types/generated/translationKey.ts';
  import type { ImageSlotProps } from './ImageSlot.type';

  type Variant = 'light' | 'dark';

  let {
    imageSlot,
    current,
    previewBackground,
    pending,
    version,
    blockedReasonId,
    submit,
    ...restProps
  }: ImageSlotProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const formId = `${uid}-save`;
  const infoId = `${uid}-info`;

  const VARIANT_KEYS: Record<Variant, { label: TranslationKey; choose: TranslationKey; word: TranslationKey }> = {
    light: {
      label: 'adminApp.branding.images.light',
      choose: 'adminApp.branding.images.chooseLight',
      word: 'adminApp.branding.images.variants.light'
    },
    dark: {
      label: 'adminApp.branding.images.dark',
      choose: 'adminApp.branding.images.chooseDark',
      word: 'adminApp.branding.images.variants.dark'
    }
  };

  /** The preview's image size, per slot. */
  const PREVIEW_CLASS: Record<ImageSlotProps['imageSlot'], string> = {
    publisherLogo: 'max-h-12 w-auto',
    favicon: 'size-8',
    poster: 'max-h-40 object-contain',
    contestantPoster: 'max-h-40 object-contain'
  };

  const isPoster = $derived(imageSlot === 'poster' || imageSlot === 'contestantPoster');
  const slotName = $derived(t(SLOT_LABELS[imageSlot].name));
  const accept = $derived(imageTypes(imageSlot).accept);
  const sizeText = $derived(imageSizeText(imageSlot, ctx.locale, t));

  /** The supported locales, the default one first. */
  const altLocales = [...staticSettings.supportedLocales].sort((a, b) => Number(!!b.isDefault) - Number(!!a.isDefault));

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
  aria-describedby={infoId}
  data-testid="branding-image-slot-{imageSlot}">
  <legend class="mb-sm font-bold">{slotName}</legend>
  <p id={infoId} class="text-secondary text-sm">{t(SLOT_LABELS[imageSlot].info)}</p>
  {#if imageSlot === 'publisherLogo'}
    <p class="text-secondary text-sm">{t('adminApp.branding.images.slots.logoMailInfo')}</p>
  {/if}

  {#each ['light', 'dark'] as const as variant (variant)}
    {@const url = urlOf(variant)}
    {@const inputId = `${uid}-${variant}`}
    {@const inputInfoId = `${uid}-${variant}-info`}
    {@const disabled = variant === 'dark' && darkDisabled}
    <div class="gap-sm flex flex-col">
      <span class="font-bold">{t(VARIANT_KEYS[variant].label)}</span>
      <div
        class="border-md p-sm flex min-h-12 items-center rounded-lg"
        style:background-color={previewBackground?.[variant]}
        data-preview={variant}>
        {#if url}
          <img
            src={url}
            alt={t('adminApp.branding.images.previewAlt', {
              slot: slotName,
              variant: t(VARIANT_KEYS[variant].word)
            })}
            class={PREVIEW_CLASS[imageSlot]} />
        {:else}
          <!-- The text keeps the app's own background, so its contrast does not depend on the colours being edited. -->
          <p class="bg-base-100 text-base-content px-xs rounded-md text-sm">
            {t(variant === 'light' ? 'adminApp.branding.images.none' : 'adminApp.branding.images.noneDark')}
          </p>
        {/if}
      </div>
      <div class="gap-sm flex flex-col sm:flex-row sm:items-end">
        <div class="flex grow flex-col">
          <label for={inputId} class="whitespace-normal">{t(VARIANT_KEYS[variant].choose)}</label>
          <input
            id={inputId}
            type="file"
            name={variant}
            form={formId}
            {accept}
            {disabled}
            aria-describedby="{inputInfoId} {infoId}"
            onchange={variant === 'light'
              ? (event) => (lightChosen = (event.currentTarget.files?.length ?? 0) > 0)
              : undefined}
            class="file-input file-input-bordered w-full"
            data-testid="branding-image-file-{variant}" />
          <p id={inputInfoId} class="text-secondary mt-xs text-sm">
            {disabled ? `${t('adminApp.branding.images.darkNeedsLight')} ` : ''}{sizeText}
          </p>
        </div>
        {#if url}
          <ButtonWithConfirmation
            confirmationType="inline"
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
    </div>
  {/each}

  {#if isPoster}
    <fieldset class="gap-sm flex min-w-0 flex-col" aria-describedby="{uid}-alt-info">
      <legend class="mb-sm font-bold">{t('adminApp.branding.images.alt.legend')}</legend>
      {#each altLocales as { code, name } (code)}
        {@const id = `${uid}-alt-${code}`}
        <div class="flex flex-col">
          <label for={id} class="whitespace-normal"
            >{t('adminApp.branding.images.alt.label', { language: name })}</label>
          <input
            {id}
            type="text"
            name="alt.{code}"
            form={formId}
            lang={code}
            maxlength="300"
            value={current.alt?.[code] ?? ''}
            class="input input-bordered w-full"
            data-testid="branding-image-alt-{code}" />
        </div>
      {/each}
      <p id="{uid}-alt-info" class="text-secondary text-sm">{t('adminApp.branding.images.alt.info')}</p>
    </fieldset>
  {/if}

  <form
    id={formId}
    method="POST"
    action="?/saveImage"
    enctype="multipart/form-data"
    use:enhance={submit}
    aria-busy={pending || undefined}
    data-testid="branding-image-form-{imageSlot}">
    <input type="hidden" name="slot" value={imageSlot} />
    <input type="hidden" name="expectedVersion" value={version ?? ''} />
    <Button
      type="submit"
      variant="main"
      color="primary"
      icon={null}
      text={t('adminApp.branding.images.save', { slot: slotName })}
      loading={pending}
      disabled={!!blockedReasonId}
      disabledReasonId={blockedReasonId}
      onDisabledPress={handleBlockedSave}
      data-testid="branding-image-save-{imageSlot}" />
  </form>

  {#each ['light', 'dark'] as const as variant (variant)}
    <!-- The form holds no button: the confirmation outside it submits it. -->
    <form method="POST" action="?/removeImage" use:enhance={submit} bind:this={removeForms[variant]} class="hidden">
      <input type="hidden" name="slot" value={imageSlot} />
      <input type="hidden" name="variant" value={variant} />
      <input type="hidden" name="expectedVersion" value={version ?? ''} />
    </form>
  {/each}
</fieldset>
