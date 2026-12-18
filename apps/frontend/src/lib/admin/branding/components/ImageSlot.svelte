<!--@component

# Image slot

One image slot of the branding editor (the logo, the favicon, one of the three app posters or the link preview image): an image input for the light and the dark image, each previewed in its own scheme, a Remove for each stored one, for every slot but the favicon a light and a dark replacement image for each supported locale, and for a poster or the link preview image its alt text in a multilingual input. A save posts to the page's `saveImage` action; a removal posts its own form to `removeImage`.

- The inputs belong to the save form through their `form` attribute, so the removal controls, which are not part of it, sit beside them without submitting it.
- The dark input, and every locale's inputs, are disabled until the slot has a light image, stored or chosen; a locale's dark input also waits for that locale's light image.
- Removing a locale's light image removes its dark one too, and its confirmation says so.
- Removing the light image removes the dark one too, and its confirmation says so.
- Save stays in the Tab order while `blockedReasonId` is given, described by that box; pressing it then moves focus to the box.

### Properties

- `imageSlot`: the slot.
- `current`: the slot as stored.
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
  pending={submitting === 'saveImage:poster'}
  version={data.version}
  {submit} />
```
-->

<script lang="ts">
  import { staticSettings } from '@openvaa/app-shared';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import { imageMaxBytes, imageSizeText, imageTypes, SLOT_LABELS } from './imageSlotInfo';
  import type { TranslationKey } from '#types/generated/translationKey.ts';
  import type { ImageSlotProps } from './ImageSlot.type';

  type Variant = 'light' | 'dark';

  /** One file input of a locale's replacement: its posted name, label and stored image, the variant its removal posts, and the light input it waits for. */
  type LocaleField = {
    name: string;
    label: string;
    url: string | null;
    removeVariant: string;
    removeConfirm: string;
    needsLight?: string;
  };

  let { imageSlot, current, pending, version, blockedReasonId, submit, ...restProps }: ImageSlotProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const formId = `${uid}-save`;
  const infoId = `${uid}-info`;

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

  const isPoster = $derived(
    imageSlot === 'poster' ||
      imageSlot === 'contestantPoster' ||
      imageSlot === 'adminPoster' ||
      imageSlot === 'shareImage'
  );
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

  /** Whether the slot takes a replacement per locale: every slot but the favicon. */
  const isLocalized = $derived(imageSlot !== 'favicon');
  /** The locale light inputs a file is chosen in. */
  let localeChosen = $state<Record<string, boolean>>({});

  const localeFields = $derived<Array<LocaleField>>(
    altLocales.flatMap((code) => {
      const language = t(assertTranslationKey(`lang.${code}`));
      const stored = current.byLocale[code];
      const light = t('adminApp.branding.images.locale.light', { language });
      return [
        {
          name: `locale.${code}.light`,
          label: light,
          url: stored?.url ?? null,
          removeVariant: `locale.${code}`,
          removeConfirm: t(
            stored?.urlDark
              ? 'adminApp.branding.images.locale.removeWithDarkConfirm'
              : 'adminApp.branding.images.locale.removeConfirm',
            { image: light }
          )
        },
        {
          name: `locale.${code}.dark`,
          label: t('adminApp.branding.images.locale.dark', { language }),
          url: stored?.urlDark ?? null,
          removeVariant: `locale.${code}.dark`,
          removeConfirm: t('adminApp.branding.images.locale.removeConfirm', {
            image: t('adminApp.branding.images.locale.dark', { language })
          }),
          needsLight: stored?.url ? undefined : `locale.${code}.light`
        }
      ];
    })
  );

  let localeRemoveForms: Record<string, HTMLFormElement | undefined> = $state({});

  function slug(name: string): string {
    return name.replaceAll('.', '-');
  }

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
  {/each}

  {#if isLocalized}
    <details class="gap-sm flex flex-col" data-testid="branding-image-locales">
      <summary class="cursor-pointer font-bold">{t('adminApp.branding.images.locale.images')}</summary>
      <p class="text-secondary mt-sm text-sm">{t('adminApp.branding.images.locale.info')}</p>
      <div class="gap-md mt-md flex flex-col">
        {#each localeFields as field (field.name)}
          {@const disabled = darkDisabled || (!!field.needsLight && !localeChosen[field.needsLight])}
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
              {maxFilesize}
              imageInfo={disabled ? `${t('adminApp.branding.images.darkNeedsLight')} ${sizeText}` : sizeText}
              {disabled}
              aria-describedby={infoId}
              onChange={(value) => (localeChosen[field.name] = !!value)}
              containerProps={{ 'data-testid': `branding-image-file-${slug(field.name)}` }} />
            {#if field.url}
              <ButtonWithConfirmation
                confirmationType="inline"
                variant="secondary"
                color="warning"
                icon="trash"
                text={t('adminApp.branding.images.locale.remove', { image: field.label })}
                modalTitle={field.removeConfirm}
                confirmLabel={t('adminApp.branding.images.remove')}
                onConfirm={() => localeRemoveForms[field.removeVariant]?.requestSubmit()}
                data-testid="branding-image-remove-{slug(field.removeVariant)}" />
            {/if}
          </div>
        {/each}
      </div>
    </details>
  {/if}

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

  {#each localeFields as field (field.name)}
    {#if field.url}
      <!-- The form holds no button: the confirmation outside it submits it. -->
      <form
        method="POST"
        action="?/removeImage"
        use:enhance={submit}
        bind:this={localeRemoveForms[field.removeVariant]}
        class="hidden">
        <input type="hidden" name="slot" value={imageSlot} />
        <input type="hidden" name="variant" value={field.removeVariant} />
        <input type="hidden" name="expectedVersion" value={version ?? ''} />
      </form>
    {/if}
  {/each}

  {#each ['light', 'dark'] as const as variant (variant)}
    <!-- The form holds no button: the confirmation outside it submits it. -->
    <form method="POST" action="?/removeImage" use:enhance={submit} bind:this={removeForms[variant]} class="hidden">
      <input type="hidden" name="slot" value={imageSlot} />
      <input type="hidden" name="variant" value={variant} />
      <input type="hidden" name="expectedVersion" value={version ?? ''} />
    </form>
  {/each}
</fieldset>
