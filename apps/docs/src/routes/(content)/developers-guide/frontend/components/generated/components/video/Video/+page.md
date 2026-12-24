# Video

A video player that also includes a switcher between the video and a text transcript. The player also supports a variety of controls that mimic social media video controls.

The player can be initialized without providing any content in which case it will be hidden until the content is provided using the `load` function.

It's best to supply a number of sources, such as `mp4` and `webm` to support different browsers and devices. You also need to supply a `poster` image and `captions`, a WebVTT or SRT file, for accessibility reasons, unless the video is flagged `noSpeech`. With an `aspectRatio` the player keeps that ratio and letterboxes a video of another shape; without one it fills its container and the video covers it, cropped at `alignment`. A text `transcript` is recommended to be supplied, but if it's missing, one will be created from the `captions`.

### Captions

The player fetches the caption file itself, parses it and draws the active cues over the picture. The overlay is hidden from assistive technology and is never a live region: the transcript is the text path to the same words. Cue text is rendered as text, with only `<i>`, `<b>` and `<u>` built as elements, so no markup in a caption file reaches the page. The native `<track>` is fed a WebVTT file generated from the same cues and is kept `hidden`, so the browser draws no captions of its own; it serves the native fullscreen player of an iPhone (see Fullscreen). A caption load belongs to the `load` that started it and is aborted by the next one. A file that cannot be loaded or holds no cues is reported to the client error relay and the video plays without captions; a file cut at a parse limit is reported too, and the cues read before the cut are shown.

You can hide some of the controls using the `hideControls` property, in which case you should implement the functionality otherwise by binding to the control functions (see below).

The player will try to unmute the video when the user first interacts with it. You can disable this by setting `autoUnmute` to `false`.

### Fullscreen

The fullscreen button in the controls puts the player's own box in fullscreen through the Fullscreen API, so the app's captions, controls and settings stay; the box then fills the screen and letterboxes the video. Where the API is missing but the video has `webkitEnterFullscreen`, as on an iPhone, the button opens the native fullscreen player instead: the native track is set `showing` first when the captions are on, and the app's caption layer hides while the native player is open. When the native player closes, the track returns to `hidden` and the app's captions show again. A refused request is logged at debug level and changes nothing. Where the browser offers neither way, the button is not shown.

### Viewer settings

The settings button in the controls opens `VideoSettings`, where the viewer chooses the caption size, colour and background and the playback speed. A choice applies at once and is kept on the device, in `localStorage`, for every later video; it is never sent to the backend or to analytics. The speed applies to the main video only, never to the waiting loop. When the user agent asks for more contrast (`prefers-contrast: more`), the caption background is solid whatever the stored choice, and the dialog does not offer it. A video without speech offers only the speed.

User choices are held in the in-memory `videoSessionChoices` rune handle for the page session; a page reload starts afresh. The preferences included are `muted`, `captionsHidden` and `transcriptVisible`. Until the user has shown or hidden the captions or the transcript, `showCaptions` and `showTranscript` decide; a `showCaptions` or `showTranscript` given to `load` applies to the video it loads.

### Content properties

If not provided, the `video` element will be hidden until these properties are provided using the `load` function.

- `title`: The title of the video for labelling.
- `titleLang`, `descriptionLang`, `transcriptLang`: Optional languages of the `title`, `description` and `transcript`, set as the `lang` of the elements that carry them, for a text that fell back to another language than the UI's.
- `sources`: The source URLs of the video.
- `captions`: The caption file as an object `{ src, lang }`: its URL and the language of the file itself, resolved from the stored per-locale caption map. The file may be WebVTT or SRT. The overlay's `lang` and the native track's `srclang` are that language, not the UI locale.
- `poster`: The poster image URL for the video.
- `noSpeech`: Optional flag of a video with no speech or meaningful audio. Such a video needs no `captions`: it has no caption control and no text track, and its `description` is the video's accessible description.
- `description`: The text alternative of a `noSpeech` video. It is rendered visually hidden as the video's accessible description, and as plain text in the transcript view when there is no `transcript`.
- `aspectRatio`: Optional aspect ratio of the player's box. The box keeps it, also once the video has loaded, and the video is letterboxed inside it if its own ratio differs. Without it the box fills its container at a height of `min(36rem, 100cqw)` and the video covers it.
- `transcript`: Optional transcript text for the video as a HTML string. If empty, `captions` will be used instead, or the `description` of a `noSpeech` video.
- `waitingSources`: Optional source URLs of a short, silent loop that plays muted while the voter has not yet pressed play.
- `alignment`: Optional part of the video that stays visible when it covers a box without an `aspectRatio`. Default: `center`

### Starting playback

The main video never starts by itself through the `autoplay` attribute: `load` decides how it starts. When the content has `waitingSources`, `waitingLoop` is on, and the voter neither prefers reduced motion nor saves data, the loop plays muted and hidden from assistive technology under a large play button. Otherwise, with `startMode` `'autoplay'` the main video starts muted, and with `'click'` its poster shows with the play button. When the browser refuses to play, the poster and the play button show; a refusal by the autoplay policy is logged at debug level only, and any other failure is reported to the client error relay.

While the loop shows, a toggle in its bottom-left corner pauses and resumes it. Once the voter pauses a loop, every later loop starts paused for the rest of the tab's session, also after a reload.

Pressing the play button starts the main video from the beginning with sound and removes the loop. Focus on the button moves to the controls that replace it. While the button is shown, nothing else starts the main video. Resuming, replaying and the controls' play button keep the voter's mute choice.

### Other properties

- `hideControls`: The controls to hide. All are shown if the list is not defined. Default: `undefined`
- `startMode`: How the main video of content without a waiting loop starts: `'autoplay'` (muted) or `'click'` (poster and play button). Default: `'autoplay'`
- `waitingLoop`: Whether a video's waiting loop may play. Default: `true`
- `autoUnmute`: Whether to automatically try to unmute the video when the user interacts with it. Default: `true`
- `showCaptions`: Whether to show captions by default. Default: `true`
- `showTranscript`: Whether to show the transcript instead of the video by default. Default: `false`
- `skipByCue`: Whether to skip using the captions' cues. Default: `true`
- `skipAmount`: The amount in seconds to skip if not using cues. Default: `10`

### Callbacks

- `onTrack`: A callback triggered when the video tracking event should be sent. Send to `TrackingService.track` to track.
- `endTrackingOnNavigate`: Whether a navigation ends the open tracking event. Default: every navigation does.
- `onEnded`: Forwarded from the `<video>` element.

### Bindable properties

- `atEnd`: Bindable: Whether the video is at the end (with a small margin)
- `mode`: Bindable: Whether the video or the transcript is visible.

### Bindable functions

- `togglePlay`: Toggle video playback or replay.
- `toggleSound`: Toggle sound
- `toggleCaptions`: Show or hide captions.
- `toggleTranscript`: Toggle transcript visibility.
- `toggleFullscreen`: Enter or leave fullscreen (see Fullscreen).
- `jump`: Skip the video a number of steps based on the caption cues or `skipAmount` if cues are not available. If the video is at the end, a `steps` of `-1` skips to the beginning of the last cue. If `steps` would result in a negative index or one greater than the number of cues, the video will be scrolled to the beginning or the end.
- `gotoAndPlay`: Scroll the video to the given time and play.
- `seek`: Move the video to the given time, clamped to the video, and keep it paused or playing. The controls' seek slider calls it.
- `load`: Change the video contents, i.e. sources, captions, poster and transcript, and optionally other properties.

### Tracking events

- `video`: The video player creates an analytics event for each video shown, whether or not it is started, which combines a number of properties. See the `VideoTrackingEventData` in `Video.type.ts` for a complete description. The event is started when the component mounts with content and when `load` has loaded a video, and submitted when `load` replaces the video and before a navigation, leaving the page included, unless `endTrackingOnNavigate` returns `false` for it.

### Usage

```tsx
<Video
  title="Video title"
  sources={['https://openvaa.org/video.webm', 'https://openvaa.org/video.mp4']}
  captions={{ src: 'https://openvaa.org/video.vtt', lang: 'en' }}
  poster="https://openvaa.org/video.jpg"
  aspectRatio={4 / 5}
  transcript="<p>Transcript text</p>"
/>
```

## Source

- Component: [apps/frontend/src/lib/components/video/Video.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/Video.svelte)
- Types: [apps/frontend/src/lib/components/video/Video.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/Video.type.ts)
