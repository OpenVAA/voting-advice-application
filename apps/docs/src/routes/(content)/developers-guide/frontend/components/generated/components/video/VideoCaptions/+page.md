# VideoCaptions

The captions of a video, drawn by the app over the picture. It shows the cues active at the current time: top cues at the top of the picture rectangle, bottom cues at its bottom, lifted above the controls while they show.

The overlay is `aria-hidden` and never a live region: the transcript is the screen-reader path to the same text. It carries the caption file's language, centres its text and ignores pointer events, so the controls under it stay usable.

It reads the media time only, so it follows any playback rate and any seek. Size, colour and background come from the viewer's preferences through `captionStyle`, whose values are all lookups; with `prefersMoreContrast` the background is solid. Cue text is rendered by `CueText`, never as HTML.

### Properties

- `cues`: The parsed cues, sorted by start.
- `currentTime`: The media's current time in seconds.
- `lang`: The language of the caption file.
- `preferences`: The viewer's caption preferences.
- `prefersMoreContrast`: Whether the user agent reports `prefers-contrast: more`. Default: `false`
- `rect`: The picture rectangle inside the video box, in percent of the box. Default: the full box
- `liftForControls`: Whether the controls show, lifting the bottom cues above them. Default: `false`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<VideoCaptions
  {cues}
  currentTime={video.currentTime}
  lang="fi"
  {preferences}
  rect={pictureRect(boxRatio, mediaRatio)}
  liftForControls={controlsShown} />
```

## Source

- Component: [apps/frontend/src/lib/components/video/VideoCaptions.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/VideoCaptions.svelte)
- Types: [apps/frontend/src/lib/components/video/VideoCaptions.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/VideoCaptions.type.ts)
