# Video content

This page is for the developer, deployer or content author who adds videos to the questions and question categories of an OpenVAA instance. It describes the stored shape of a video, the caption files the player reads, the rule for videos without speech, the transcript, the viewer's own settings, fullscreen and the duty to provide audio description. The publisher's view of the same work is on [Additional data for the voter application](/publishers-guide/data-collection/additional-data-for-the-voter).

## Where videos are stored

A video is stored in the `custom_data.video` of a question or a question category. A question's video shows on the question page; a category's video shows on the category's intro page. The value is parsed with `StoredVideoFieldSchema` from `@openvaa/app-shared` and resolved for the current locale with `resolveVideoContent`.

The value takes one of two forms:

- **One video**, an object with a `sources` key. Its texts and caption files may be given per locale, so one video file serves every language.
- **A whole video per locale**, a map of locale keys to single videos, such as `{ "fi": { … }, "en": { … } }`. Use it when each language has its own recording.

Every level is strict: an unknown key anywhere is refused, never silently dropped.

### Fields of one video

| Field            | Required                 | Type                             | Description                                                                                                                                                                                                                    |
| ---------------- | ------------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `title`          | yes                      | text                             | The video's title, used as its label.                                                                                                                                                                                          |
| `sources`        | yes                      | array of URLs, at least one      | The video files in order of preference, for example a `webm` and an `mp4`.                                                                                                                                                     |
| `poster`         | yes                      | URL                              | The image shown before playback.                                                                                                                                                                                               |
| `captions`       | unless `noSpeech` is set | map of locale to URL, or one URL | The caption files, one per locale. An empty string stands for a locale without a file. A single URL (the older form) is read as the file of the per-locale video's key, or of the project's default locale for a single video. |
| `noSpeech`       | no                       | `true`                           | Marks a video with no speech or meaningful audio. See [Videos without speech](#videos-without-speech).                                                                                                                         |
| `description`    | when `noSpeech` is set   | text                             | The text alternative of a `noSpeech` video.                                                                                                                                                                                    |
| `transcript`     | no                       | text (HTML)                      | The transcript. See [Transcript](#transcript).                                                                                                                                                                                 |
| `waitingSources` | no                       | array of URLs                    | A short, silent loop that plays muted under a large play button until the voter starts the video.                                                                                                                              |
| `aspectRatio`    | no                       | positive number                  | The width-to-height ratio of the player's box. The box keeps it and letterboxes a video of another shape. Without it the video covers its box and is cropped.                                                                  |
| `alignment`      | no                       | one of the alignments            | The part of the video kept visible when it is cropped. Default: `center`.                                                                                                                                                      |

A _text_ is either a plain string or a map of locale keys to strings, such as `{ "fi": "Otsikko", "en": "Title" }`, with at least one non-empty string.

Every URL must be root-relative (`/videos/q1.mp4`, but not the protocol-relative `//host/…`) or absolute `http://` or `https://`. Every other scheme, `javascript:` and `data:` included, is refused.

### Choosing the locale

Every per-locale choice — the whole video of a per-locale map, the title, the description, the transcript and the caption file — is made with `pickLocalizedKey` from `@openvaa/core` and follows the same order: the current locale, another key of the same language (the bare language first, so `pt-PT` takes `pt` before `pt-BR`, and `fi` takes `fi-FI`), the project's default locale, then the first entry. Only the locales the project offers, and other keys of their languages, are considered, and empty strings are skipped.

### Example

```json
{
  "title": { "fi": "Mitä mieltä olet?", "en": "What do you think?" },
  "sources": ["/videos/q1.webm", "/videos/q1.mp4"],
  "poster": "/videos/q1.jpg",
  "captions": { "fi": "/videos/q1-fi.srt", "en": "/videos/q1-en.vtt" },
  "aspectRatio": 1.7778
}
```

## Captions

The player fetches the caption file itself, parses it and draws the captions over the picture. Browsers' own caption rendering is not used, so captions look the same everywhere and follow the viewer's settings.

### Formats and encodings

A caption file may be **WebVTT** or **SRT**. The format is detected from the content, never from the file name: a file that starts with `WEBVTT` (after a byte-order mark and white space) is WebVTT, any other file is SRT.

The file may be encoded as UTF-8, or as UTF-16 with a byte-order mark. Bytes that are not valid UTF-8 are read as windows-1252, the encoding of many older SRT files.

### Lenient parsing

The parser accepts the mistakes common in hand-made and exported caption files:

- `\r\n` and `\r` line endings and a byte-order mark.
- A timing line may use `,` or `.` before the fraction, omit the hours, use one or two digits for minutes and seconds, carry stray spaces and use `-->`, `->` or a dash and `>` as the arrow.
- The fraction is decimal: `1,5` is 1.5 seconds, so `,5`, `,50` and `,500` all mean half a second.
- Cue numbers are optional, and missing or extra blank lines are fine.
- A broken cue — whose timestamps do not parse, whose end is not after its start, or whose text is empty — is left out, and the rest of the file is still used.
- Cues are sorted by their start time; overlapping cues are kept.

A file larger than 1 MiB is refused, and at most 10 000 cues are read. A file that cannot be loaded or holds no cues is reported to the client error relay, and the video plays without captions. A file with more cues is reported too, and the first 10 000 are shown.

### Supported markup

Caption text is always shown as text; no markup in a caption file reaches the page as HTML.

- `<i>`, `<b>` and `<u>` are shown as italic, bold and underlined text.
- A voice tag (`<v Speaker>`) is shown without the speaker's name, as browsers do. Write the speaker into the text if it matters.
- Line breaks are kept.
- Placement: only top or bottom is honoured. A WebVTT `line` setting that is a non-negative line number or a percentage below 50 places the cue at the top, anything else at the bottom. In SRT, `{\an7}`, `{\an8}` and `{\an9}` place the cue at the top. Finer positioning, other cue settings and `STYLE` blocks are ignored.

### Language

Captions follow the UI locale; the player has no caption-language picker. When the current locale has no caption file, another is chosen in the order of [Choosing the locale](#choosing-the-locale). The caption layer's `lang`, the native track's `srclang` and the `lang` of a transcript built from the captions are always the language of the file actually shown, never the UI's. So a translation tool treats the captions, and a screen reader reads that transcript, in the right language; the caption layer itself is hidden from screen readers (see [Transcript](#transcript)).

### Caption files on another host

The player reads caption files with `fetch`, so a file on another origin than the frontend must be served with an `Access-Control-Allow-Origin` header that allows the frontend's origin. Without it the browser refuses the read, and the video plays without captions. Video files and posters need no such header.

## Videos without speech

A video with no speech and no meaningful audio needs no captions. Flag it with `noSpeech: true` and give it a localized `description`, its text alternative (WCAG 2.1 success criterion 1.2.1, audio-only and video-only). Such a video:

- must not have `captions`;
- must have a non-empty `description`;
- shows no caption button and has no text track;
- carries its description as the video's accessible description, visually hidden;
- shows its `transcript` in the transcript view, or its description when there is no transcript.

A video that has no caption file in any locale and is not flagged `noSpeech` is refused: the dev-seed writer stops before writing anything, naming the template, the row and the path, and the frontend does not show the video and reports the refused value to the client error relay. The waiting loop (`waitingSources`) is decorative, hidden from assistive technology, and needs neither captions nor a description.

## Transcript

The transcript view shows the same words as text, for readers who prefer to read and for screen-reader users, since the caption layer is hidden from assistive technology. The text is chosen in this order:

1. The authored `transcript`, an HTML string, sanitised before it is shown.
2. Otherwise a transcript built from the caption cues, with the same `<i>`, `<b>` and `<u>` handling as the captions and no HTML from the file.
3. For a `noSpeech` video without a transcript, its `description`.

## Viewer settings

The settings button in the video controls opens a dialog where the viewer chooses:

- the caption size: 100 %, 125 %, 150 % or 200 % of the player's font size, so captions also scale with the browser's text size and zoom;
- the caption colour: white, yellow or black text, each with a background colour chosen so that the text keeps at least 4.5:1 contrast;
- the caption background: solid, semi-transparent, or none, which draws an outline around the text instead;
- the playback speed: 0.25, 0.5, 0.75, normal, 1.25, 1.5, 1.75 or 2. Captions follow the video's time, so they stay in sync at every speed. The speed applies to the main video only, never to the waiting loop.

A choice applies at once and is kept on the device, in `localStorage` under the key `video-viewerPreferences`, for every later video. The stored value is checked against the allowed values member by member when it is read, and an invalid member falls back to its default. When the user agent asks for more contrast (`prefers-contrast: more`, for example iOS's Increase Contrast), the caption background is solid whatever the stored choice, and the dialog does not offer it. A video without speech offers only the speed.

These choices could hint at a disability, so they are never sent to the backend and are not part of any analytics event; see [Analytics](/developers-guide/configuration/analytics). The key is on the test suite's allowlist of what the application may leave on the device.

## Fullscreen

The fullscreen button in the controls puts the player's own box in fullscreen through the Fullscreen API, so the app's captions, controls and settings stay with it.

On an iPhone, where the Fullscreen API is not available for elements, the button opens the native fullscreen player instead. The player feeds the native `<track>` a WebVTT file generated from the same parsed cues, in the file's language, and keeps it hidden while the app draws the captions. Before opening the native player it switches the track to showing (when captions are on), and the app's caption layer hides; when the native player closes, the track is hidden again and the app's captions return. In the native player, the captions are drawn by iOS in the style set under the iPhone's Settings > Accessibility > Subtitles & Captioning, not in the app's settings.

## Audio description (WCAG 1.2.5)

Captions and a transcript are not enough for every video. WCAG 2.1 success criterion 1.2.5 (level AA) requires **audio description** for prerecorded video: when a video's picture carries information that its audio does not — text on screen, a chart, a gesture, who is speaking when it matters — a blind viewer must get that information too.

- A transcript that also describes the visual content meets success criterion 1.2.3 (level A) only. It does **not** meet 1.2.5 (level AA), which an instance that aims for WCAG 2.1 AA must meet.
- Meet 1.2.5 by publishing a **described version** of such a video: a recording whose narration also describes the visual content, for example as the video of the locale or as a separate video. OpenVAA does not mix a separate description track into the playback.
- A video whose audio already carries everything its picture shows, such as a person talking to the camera with no on-screen text, needs no separate description.

Plan this when the videos are made: it is far easier to narrate what is shown, or to avoid information that is only visible, than to add description afterwards.

## Known gaps

- The database has no check on `custom_data.video`. The dev-seed writer validates every video before writing, and the frontend refuses an invalid value when it reads it, but `bulk_import` and a direct write to the column (Supabase Studio, the REST API) are not validated. Check a hand-written value with `StoredVideoFieldSchema` before storing it.
- The Admin App has no video editor yet, so videos are written through the data import or dev-seed templates.
