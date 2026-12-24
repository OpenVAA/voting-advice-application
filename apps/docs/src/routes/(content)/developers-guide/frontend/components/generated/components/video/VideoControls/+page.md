# VideoControls

The controls drawn over a video: three invisible tap zones, a row of icon buttons and a seek slider. Holds no playback state: the player passes its state down and handles the presses.

The tap zones are hidden from assistive technology and left out of the Tab order, because every action they offer is also an icon button.

In a player narrower than 30rem the buttons shrink from the touch size to 2.25rem, still above the 24 px minimum target size, so that the row fits down to 320 px.

The seek slider is a native range input below the buttons, last in the Tab order. Dragging or tapping it seeks; ArrowLeft and ArrowRight (and ArrowDown and ArrowUp) move 5 seconds, PageDown and PageUp a tenth of the duration, Home to the start and End to the end. It speaks its value as the current time of the total, in `m:ss`, and is disabled until the duration is known.

### Properties

- `currentTime`: The playback position in seconds.
- `duration`: The length of the video in seconds. May be `NaN` or `Infinity` before the metadata has loaded.
- `atEnd`: Whether the video is at the end (with a small margin).
- `muted`: Whether the sound is off.
- `captionsHidden`: Whether the captions are hidden.
- `playButtonAction`: The current action of the combined play/pause/replay button.
- `fullscreen`: Whether the player is in fullscreen. The fullscreen button is named and drawn by the action it performs.
- `hideControls`: The controls to hide. All are shown if the list is not defined. Default: `undefined`
- `pressed`: The button to highlight while the tap zone with the same action is pressed: `'jumpBack'`, `'togglePlay'` or `'jumpForward'`. Default: `undefined`
- `onTranscript`, `onCaptions`, `onSettings`, `onJump`, `onTogglePlay`, `onSound`, `onFullscreen`: Called when the matching button is pressed. The settings button opens the caption and playback speed settings and follows the caption button.
- `onSeek`: Called with the time in seconds, within the video, that the seek slider is moved to.
- `onScreenJump`: Called in the capture phase when a tap zone is pressed with `-1`, `0` or `1` for the left, middle or right zone.
- `onTryUnmute`: Called on any press of a tap zone, and before the caption, jump and play buttons' own handlers.
- Any valid attributes of a `<div>` element.

### Bindable functions

- `focusMainControl`: Moves keyboard focus to the play/pause button, or to the seek slider when that button is hidden.

### Usage

```tsx
<VideoControls
  {currentTime}
  {duration}
  atEnd={!!atEnd}
  {muted}
  {captionsHidden}
  {playButtonAction}
  fullscreen={boxFullscreen}
  onTranscript={() => toggleTranscript(true)}
  onCaptions={() => toggleCaptions()}
  onSettings={() => settingsDialog?.openModal()}
  onJump={jump}
  onTogglePlay={() => togglePlay()}
  onSound={() => toggleSound()}
  onFullscreen={() => toggleFullscreen()}
  onSeek={seek}
  onScreenJump={screenJump}
  onTryUnmute={tryUnmute} />
```

## Source

- Component: [apps/frontend/src/lib/components/video/VideoControls.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/VideoControls.svelte)
- Types: [apps/frontend/src/lib/components/video/VideoControls.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/VideoControls.type.ts)
