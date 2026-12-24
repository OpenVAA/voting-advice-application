# VideoSettings

The video player's settings dialog: caption size, caption colour, caption background and playback speed, the size and the speed as stepped sliders, the colour and the background as groups of thumbnails, and a caption sample styled as the captions are.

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
  onChange={(next) => writeVideoViewerPreferences(next)}
/>
```

## Source

- Component: [apps/frontend/src/lib/components/video/VideoSettings.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/VideoSettings.svelte)
- Types: [apps/frontend/src/lib/components/video/VideoSettings.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/VideoSettings.type.ts)
