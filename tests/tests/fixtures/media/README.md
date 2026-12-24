# E2E media fixtures

Tiny generated media for the video specs. The dev-seed templates point their videos at `/e2e-placeholder/**` URLs that no server answers; `serveVideoMedia` in `tests/tests/fixtures/shared/video.fixture.ts` intercepts those requests in the test browser and answers each one from a file in this folder. `tests/scripts/device-walk-media.ts` copies the same files into the frontend's static folder for a real device.

| File                | Content                                                                                                                                                                        | Served for                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `main-16x9.webm`    | 320x180, 2 s, VP9 `testsrc` at 10 fps, silent Opus track                                                                                                                       | `q1.webm`, `q3.webm`                                         |
| `main-16x9.mp4`     | the H.264 twin of `main-16x9.webm`, silent AAC track                                                                                                                           | `q1.mp4`, `q3.mp4`                                           |
| `loop-9x16.webm`    | 180x320, 1 s, VP9 `testsrc` at 10 fps, no audio                                                                                                                                | `<label>-loop.webm`                                          |
| `loop-9x16.mp4`     | the H.264 twin of `loop-9x16.webm`                                                                                                                                             | `<label>-loop.mp4`                                           |
| `main-16x9-8s.webm` | 320x180, 8 s, VP9 `testsrc` at 10 fps (40 kb/s), silent Opus track                                                                                                             | an override, e.g. `{ q1: 'main-16x9-8s' }`                   |
| `main-16x9-8s.mp4`  | the H.264 twin of `main-16x9-8s.webm`, silent AAC track                                                                                                                        | an override, e.g. `{ q1: 'main-16x9-8s' }`                   |
| `main-0p8.webm`     | 288x360 (ratio 0.8), 2 s, VP9 `testsrc` at 10 fps, silent Opus track                                                                                                           | `q5.webm`                                                    |
| `main-0p8.mp4`      | the H.264 twin of `main-0p8.webm`, silent AAC track                                                                                                                            | `q5.mp4`                                                     |
| `one-cue.vtt`       | one cue, `00:00.000 --> 00:01.500`, "Fixture caption"                                                                                                                          | `<label>.vtt`                                                |
| `eight-cues.vtt`    | WebVTT, one cue per second for 8 s: `00:0N.000 --> 00:0(N+1).000` with the text `Cue N+1`                                                                                      | a caption override, e.g. `{ 'q1-en.vtt': 'eight-cues.vtt' }` |
| `poster.jpg`        | 320x180, one `testsrc` frame                                                                                                                                                   | `<label>-poster.jpg`                                         |
| `q1-en.vtt`         | WebVTT, two cues `00:00.000 --> 00:10.000`: "First English caption" at the bottom and a hostile cue (`<img onerror>`, `<script>`) at the top (`line:0`)                        | `q1-en.vtt`                                                  |
| `q1-fi.srt`         | lenient SRT with CRLF line endings: cue 1 `<i>Ensimmäinen</i> <b>suomenkielinen</b> <u>tekstitys</u>`, cue 2 unnumbered after two blank lines, `{\an8}Ylätekstitys` at the top | `q1-fi.srt`                                                  |

Playwright's Chromium is built without the proprietary codecs, so it plays the WebM source; the MP4 twins are there for a WebKit browser that may not decode VP9. Every file stays under 60 KB.

The WebM clips need `-pix_fmt yuv420p`: `testsrc` is RGB, which `libvpx-vp9` otherwise encodes as VP9 Profile 1, and WebKit on macOS loads such a clip but never plays it.

## Regenerating

Run from this folder with the system `ffmpeg` (built with libvpx-vp9, libx264, libopus and aac):

```bash
F="ffmpeg -y -hide_banner -loglevel error"
$F -f lavfi -i testsrc=size=320x180:rate=10 -f lavfi -i anullsrc=r=48000:cl=mono -t 2 -c:v libvpx-vp9 -pix_fmt yuv420p -b:v 100k -c:a libopus -b:a 16k main-16x9.webm
$F -f lavfi -i testsrc=size=180x320:rate=10 -t 1 -c:v libvpx-vp9 -pix_fmt yuv420p -b:v 100k -an loop-9x16.webm
$F -f lavfi -i testsrc=size=288x360:rate=10 -f lavfi -i anullsrc=r=48000:cl=mono -t 2 -c:v libvpx-vp9 -pix_fmt yuv420p -b:v 100k -c:a libopus -b:a 16k main-0p8.webm
$F -f lavfi -i testsrc=size=320x180:rate=10 -f lavfi -i anullsrc=r=48000:cl=mono -t 2 -c:v libx264 -pix_fmt yuv420p -crf 35 -c:a aac -b:a 16k -movflags +faststart main-16x9.mp4
$F -f lavfi -i testsrc=size=180x320:rate=10 -t 1 -c:v libx264 -pix_fmt yuv420p -crf 35 -an -movflags +faststart loop-9x16.mp4
$F -f lavfi -i testsrc=size=288x360:rate=10 -f lavfi -i anullsrc=r=48000:cl=mono -t 2 -c:v libx264 -pix_fmt yuv420p -crf 35 -c:a aac -b:a 16k -movflags +faststart main-0p8.mp4
$F -f lavfi -i testsrc=size=320x180:rate=10 -f lavfi -i anullsrc=r=48000:cl=mono -t 8 -c:v libvpx-vp9 -pix_fmt yuv420p -b:v 40k -c:a libopus -b:a 16k main-16x9-8s.webm
$F -f lavfi -i testsrc=size=320x180:rate=10 -f lavfi -i anullsrc=r=48000:cl=mono -t 8 -c:v libx264 -pix_fmt yuv420p -crf 35 -c:a aac -b:a 16k -movflags +faststart main-16x9-8s.mp4
$F -f lavfi -i testsrc=size=320x180 -frames:v 1 -q:v 5 poster.jpg
printf 'WEBVTT\n\n00:00.000 --> 00:01.500\nFixture caption\n' > one-cue.vtt
{ printf 'WEBVTT\n'; for n in 0 1 2 3 4 5 6 7; do printf '\n00:0%d.000 --> 00:0%d.000\nCue %d\n' $n $((n+1)) $((n+1)); done; } > eight-cues.vtt
printf 'WEBVTT\n\n00:00.000 --> 00:10.000\nFirst English caption\n\n00:00.000 --> 00:10.000 line:0\n<img src=x onerror="window.__captionInjected=1"><script>window.__captionInjected=1</script>Hostile cue\n' > q1-en.vtt
printf '1\r\n00:00:00,000 --> 00:00:10,000\r\n<i>Ensimmäinen</i> <b>suomenkielinen</b> <u>tekstitys</u>\r\n\r\n\r\n00:00:00,000 --> 00:00:10,000\r\n{\\an8}Ylätekstitys\r\n' > q1-fi.srt
```

Check the dimensions with `ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 <file>`.
