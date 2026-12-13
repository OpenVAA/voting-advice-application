# E2E media fixtures

Tiny generated media for the video specs. The dev-seed templates point their videos at `/e2e-placeholder/**` URLs that no server answers; `serveVideoMedia` in `tests/tests/fixtures/shared/video.fixture.ts` intercepts those requests in the test browser and answers each one from a file in this folder.

| File             | Content                                                              | Served for           |
| ---------------- | -------------------------------------------------------------------- | -------------------- |
| `main-16x9.webm` | 320x180, 2 s, VP9 `testsrc` at 10 fps, silent Opus track             | `q1.webm`, `q3.webm` |
| `main-16x9.mp4`  | the H.264 twin of `main-16x9.webm`, silent AAC track                 | `q1.mp4`, `q3.mp4`   |
| `loop-9x16.webm` | 180x320, 1 s, VP9 `testsrc` at 10 fps, no audio                      | `<label>-loop.webm`  |
| `loop-9x16.mp4`  | the H.264 twin of `loop-9x16.webm`                                   | `<label>-loop.mp4`   |
| `main-0p8.webm`  | 288x360 (ratio 0.8), 2 s, VP9 `testsrc` at 10 fps, silent Opus track | `q5.webm`            |
| `main-0p8.mp4`   | the H.264 twin of `main-0p8.webm`, silent AAC track                  | `q5.mp4`             |
| `one-cue.vtt`    | one cue, `00:00.000 --> 00:01.500`, "Fixture caption"                | `<label>.vtt`        |
| `poster.jpg`     | 320x180, one `testsrc` frame                                         | `<label>-poster.jpg` |

Playwright's Chromium is built without the proprietary codecs, so it plays the WebM source; the MP4 twins are there for a WebKit browser that may not decode VP9. Every file stays under 60 KB.

## Regenerating

Run from this folder with the system `ffmpeg` (built with libvpx-vp9, libx264, libopus and aac):

```bash
F="ffmpeg -y -hide_banner -loglevel error"
$F -f lavfi -i testsrc=size=320x180:rate=10 -f lavfi -i anullsrc=r=48000:cl=mono -t 2 -c:v libvpx-vp9 -b:v 100k -c:a libopus -b:a 16k main-16x9.webm
$F -f lavfi -i testsrc=size=180x320:rate=10 -t 1 -c:v libvpx-vp9 -b:v 100k -an loop-9x16.webm
$F -f lavfi -i testsrc=size=288x360:rate=10 -f lavfi -i anullsrc=r=48000:cl=mono -t 2 -c:v libvpx-vp9 -b:v 100k -c:a libopus -b:a 16k main-0p8.webm
$F -f lavfi -i testsrc=size=320x180:rate=10 -f lavfi -i anullsrc=r=48000:cl=mono -t 2 -c:v libx264 -pix_fmt yuv420p -crf 35 -c:a aac -b:a 16k -movflags +faststart main-16x9.mp4
$F -f lavfi -i testsrc=size=180x320:rate=10 -t 1 -c:v libx264 -pix_fmt yuv420p -crf 35 -an -movflags +faststart loop-9x16.mp4
$F -f lavfi -i testsrc=size=288x360:rate=10 -f lavfi -i anullsrc=r=48000:cl=mono -t 2 -c:v libx264 -pix_fmt yuv420p -crf 35 -c:a aac -b:a 16k -movflags +faststart main-0p8.mp4
$F -f lavfi -i testsrc=size=320x180 -frames:v 1 -q:v 5 poster.jpg
printf 'WEBVTT\n\n00:00.000 --> 00:01.500\nFixture caption\n' > one-cue.vtt
```

Check the dimensions with `ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 <file>`.
