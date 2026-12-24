<!--
@component The video player's settings dialog: caption size, caption colour, caption background and playback speed, the size and the speed as stepped sliders, the colour and the background as groups of thumbnails, and a caption sample styled as the captions are.

A choice applies at once through `onChange`; the dialog has no save button, and the video keeps playing behind it. For a video without speech, which has no captions, only the playback speed is offered and the sample is left out.

### Properties

- `preferences`: The viewer's current preferences, shown as the chosen options.
- `showCaptionOptions`: Whether to offer the caption size, colour and background.
- `prefersMoreContrast`: Whether the user agent asks for more contrast. The captions then have a solid background whatever the stored choice, so the sample shows one and the background is not offered. Default: `false`

### Callbacks

- `onChange`: Called with the whole changed preferences each time the viewer chooses an option.

### Bindable functions

- `openModal`: Opens the dialog

### Accessibility

- The dialog is a `Modal`: it takes focus when it opens, closes on Escape and returns focus to where it was.
- The speed and the caption size are `StepSlider`s. The colour and the background are each a `<fieldset>` of radios named by its `<legend>`, moved through with the arrow keys, Home and End.
- The sample is `aria-hidden`: it only shows what the chosen options look like.

### Usage

```tsx
<VideoSettings
  bind:this={settings}
  preferences={readVideoViewerPreferences()}
  showCaptionOptions={!noSpeech}
  prefersMoreContrast={moreContrast?.current ?? false}
  onChange={(next) => writeVideoViewerPreferences(next)} />
```
-->

<script lang="ts">
  import { handleRadioGroupKeydown, StepSlider } from '#lib/components/input/index.ts';
  import { Modal } from '#lib/components/modal/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { captionStyle } from './captionStyle';
  import {
    CAPTION_BACKGROUNDS,
    CAPTION_COLORS,
    CAPTION_SIZES,
    PLAYBACK_RATES,
    sanitizeVideoViewerPreferences
  } from './videoViewerPreferences';
  import type { TranslationKey } from '#lib/types/generated/translationKey.ts';
  import type { VideoSettingsProps } from './VideoSettings.type';
  import type { CaptionBackground, CaptionColor, VideoViewerPreferences } from './videoViewerPreferences';

  const COLOR_LABELS: Readonly<Record<CaptionColor, TranslationKey>> = {
    white: 'components.video.captionColors.white',
    yellow: 'components.video.captionColors.yellow',
    black: 'components.video.captionColors.black'
  };

  const BACKGROUND_LABELS: Readonly<Record<CaptionBackground, TranslationKey>> = {
    solid: 'components.video.captionBackgrounds.solid',
    translucent: 'components.video.captionBackgrounds.translucent',
    none: 'components.video.captionBackgrounds.none'
  };

  let { preferences, showCaptionOptions, prefersMoreContrast = false, onChange }: VideoSettingsProps = $props();

  let modalRef: Modal | undefined = $state(undefined);

  /** Bind to open the dialog */
  export function openModal() {
    modalRef?.openModal();
  }

  const ctx = getComponentContext();
  const { t } = ctx;

  /** The preferences shown: the given ones, followed by each choice until new ones are given. */
  let shown = $derived(sanitizeVideoViewerPreferences(preferences));

  const sizeOptions = $derived.by(() => {
    const format = new Intl.NumberFormat(ctx.locale, { style: 'percent' });
    return CAPTION_SIZES.map((size) => ({ value: size, label: format.format(Number(size) / 100) }));
  });
  const colorOptions = $derived(CAPTION_COLORS.map((color) => ({ value: color, label: t(COLOR_LABELS[color]) })));
  const backgroundOptions = $derived(
    CAPTION_BACKGROUNDS.map((background) => ({ value: background, label: t(BACKGROUND_LABELS[background]) }))
  );
  const speedOptions = $derived.by(() => {
    const format = new Intl.NumberFormat(ctx.locale, { maximumFractionDigits: 2 });
    return PLAYBACK_RATES.map((rate) => ({
      value: String(rate),
      label: rate === 1 ? t('components.video.normalSpeed') : `${format.format(rate)}×`
    }));
  });

  const sampleStyle = $derived(captionStyle(shown, { prefersMoreContrast }));

  /** The sample text of a thumbnail, a pair of letters drawn in the option's style. */
  const THUMBNAIL_TEXT = 'Aa';

  /**
   * Choose a thumbnail's option from the keyboard: the radios' own arrow keys, and Home and End.
   * @param event - The key event on the group.
   * @param name - The radios' `name`.
   * @param apply - Applies the option of the radio the key lands on.
   */
  function handleThumbnailKeydown(event: KeyboardEvent, name: string, apply: (value: string) => void): void {
    handleRadioGroupKeydown(event, name, (radio) => {
      radio.checked = true;
      apply(radio.value);
    });
  }

  /**
   * Apply one changed member at once.
   * @param patch - The changed member.
   */
  function choose(patch: Partial<VideoViewerPreferences>): void {
    shown = sanitizeVideoViewerPreferences({ ...shown, ...patch });
    onChange(shown);
  }
</script>

{#snippet thumbnails<TValue extends string>(
  legend: string,
  name: string,
  options: ReadonlyArray<{ value: TValue; label: string }>,
  selected: TValue,
  styleOf: (value: TValue) => ReturnType<typeof captionStyle>,
  apply: (value: TValue) => void
)}
  <!-- svelte-warning: accepted — the keydown handler serves the arrow, Home and End keys of the radios inside, whose events bubble to the fieldset; the radios stay the interactive elements. -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <fieldset
    class="gap-sm flex min-w-0 flex-col"
    onkeydown={(event) => handleThumbnailKeydown(event, name, (value) => apply(value as TValue))}>
    <legend class="mb-sm font-bold">{legend}</legend>
    <div class="gap-md flex flex-wrap">
      {#each options as { value, label } (value)}
        {@const style = styleOf(value)}
        <label class="gap-xs flex w-[4.5rem] cursor-pointer flex-col items-center text-center text-sm">
          <input
            type="radio"
            class="peer sr-only"
            {name}
            {value}
            checked={selected === value}
            onchange={() => apply(value)} />
          <span
            aria-hidden="true"
            class="bg-neutral ring-offset-base-100 peer-checked:ring-primary peer-focus-visible:outline-primary flex size-[3.5rem] items-center justify-center rounded-sm text-lg ring-offset-2 peer-checked:ring-3 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4">
            <span
              class="px-xs rounded-sm"
              style:color={style.color}
              style:background-color={style.backgroundColor}
              style:text-shadow={style.textShadow}>{THUMBNAIL_TEXT}</span>
          </span>
          <span>{label}</span>
        </label>
      {/each}
    </div>
  </fieldset>
{/snippet}

<Modal bind:this={modalRef} title={t('components.video.settings')} data-testid="video-settings">
  <div class="gap-lg flex flex-col">
    <StepSlider
      label={t('components.video.playbackSpeed')}
      name="video-playback-speed"
      options={speedOptions}
      selected={String(shown.playbackRate)}
      onchoose={(rate) => choose({ playbackRate: Number(rate) as VideoViewerPreferences['playbackRate'] })} />
    {#if showCaptionOptions}
      <div
        class="bg-neutral px-md py-md flex min-h-[6.75rem] items-center justify-center rounded-md text-center text-lg">
        <span
          data-testid="video-settings-sample"
          aria-hidden="true"
          class="px-sm rounded-sm py-2"
          style:font-size={sampleStyle.fontSize}
          style:color={sampleStyle.color}
          style:background-color={sampleStyle.backgroundColor}
          style:text-shadow={sampleStyle.textShadow}>{t('components.video.captionSample')}</span>
      </div>
      <StepSlider
        label={t('components.video.captionSize')}
        name="video-caption-size"
        options={sizeOptions}
        selected={shown.captionSize}
        onchoose={(captionSize) => choose({ captionSize })} />
      {@render thumbnails(
        t('components.video.captionColor'),
        'video-caption-color',
        colorOptions,
        shown.captionColor,
        (captionColor) => captionStyle({ ...shown, captionColor }, { prefersMoreContrast }),
        (captionColor) => choose({ captionColor })
      )}
      {#if !prefersMoreContrast}
        {@render thumbnails(
          t('components.video.captionBackground'),
          'video-caption-background',
          backgroundOptions,
          shown.captionBackground,
          (captionBackground) => captionStyle({ ...shown, captionBackground }, { prefersMoreContrast }),
          (captionBackground) => choose({ captionBackground })
        )}
      {/if}
    {/if}
  </div>
</Modal>
