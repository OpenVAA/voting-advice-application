# VideoPlayButton

The large round play button centred over a video's poster or waiting loop. Pressing it is the voter's gesture that starts the main video with sound.

The button has no visible text: `text` is its accessible name and tooltip. A disabled button is dimmed.

### Properties

- `text`: The button's accessible name and tooltip.
- `onclick`: Called when the button is pressed.
- Any valid attributes of a `<button>` element, including `class` and `disabled`.

### Usage

```tsx
<VideoPlayButton text={t('components.video.playVideo')} disabled={!loadSettled} onclick={() => startMain('press')} />
```

## Source

- Component: [apps/frontend/src/lib/components/video/VideoPlayButton.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/VideoPlayButton.svelte)
- Types: [apps/frontend/src/lib/components/video/VideoPlayButton.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/VideoPlayButton.type.ts)
