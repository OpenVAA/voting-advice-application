# VideoControls

The controls drawn over a video: three invisible tap zones, a row of icon buttons and a progress bar. Holds no playback state: the player passes its state down and handles the presses.

The tap zones are hidden from assistive technology and left out of the Tab order, because every action they offer is also an icon button.

### Properties

- `currentTime`: The playback position in seconds.
- `duration`: The length of the video in seconds. May be `NaN` or `Infinity` before the metadata has loaded.
- `atEnd`: Whether the video is at the end (with a small margin).
- `muted`: Whether the sound is off.
- `textTracksHidden`: Whether the captions are hidden.
- `playButtonAction`: The current action of the combined play/pause/replay button.
- `hideControls`: The controls to hide. All are shown if the list is not defined. Default: `undefined`
- `jumpBackPressed`, `jumpForwardPressed`, `togglePlayPressed`: Whether to highlight the matching button while a tap zone is pressed. Default: `false`
- `onTranscript`, `onCaptions`, `onJump`, `onTogglePlay`, `onSound`: Called when the matching button is pressed.
- `onScreenJump`: Called in the capture phase when a tap zone is pressed with `-1`, `0` or `1` for the left, middle or right zone.
- `onTryUnmute`: Called on any press of a tap zone, and before the caption, jump and play buttons' own handlers.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<VideoControls
  {currentTime}
  {duration}
  atEnd={!!atEnd}
  {muted}
  {textTracksHidden}
  {playButtonAction}
  onTranscript={() => toggleTranscript(true)}
  onCaptions={() => toggleCaptions()}
  onJump={jump}
  onTogglePlay={() => togglePlay()}
  onSound={() => toggleSound()}
  onScreenJump={screenJump}
  onTryUnmute={tryUnmute} />
```

## Source

- Component: [apps/frontend/src/lib/components/video/VideoControls.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/VideoControls.svelte)
- Types: [apps/frontend/src/lib/components/video/VideoControls.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/VideoControls.type.ts)
