#!/usr/bin/env bash
# Serve the E2E video fixtures to a real device: copy them into the frontend's static folder under the names the `perm-question-video` dataset requests (`/e2e-placeholder/<name>`), or remove them again.
#
# The names are those of `serveVideoMedia` in tests/tests/fixtures/shared/video.fixture.ts. q1 and q3 get the eight-second clip, as the VoiceOver walk serves q1, so there is time to walk a playing video by hand. `page-en.vtt` is the caption file of the page video that tests/tests/utils/deviceWalkStates.ts puts on the results.
# The target folder is gitignored.
#
# Usage, from the repository root:
#   bash tests/scripts/device-walk-media.sh           # copy
#   bash tests/scripts/device-walk-media.sh --clean   # remove the folder
set -euo pipefail

MEDIA_DIR="tests/tests/fixtures/media"
TARGET_DIR="apps/frontend/static/e2e-placeholder"

if [[ ! -f package.json || ! -d "$MEDIA_DIR" || ! -d apps/frontend/static ]]; then
  echo "device-walk-media: run this from the repository root" >&2
  exit 2
fi

case "${1:-}" in
  --clean)
    rm -rf "$TARGET_DIR"
    echo "device-walk-media: removed $TARGET_DIR"
    exit 0
    ;;
  '') ;;
  *)
    echo "device-walk-media: unknown argument '$1'; expected none or --clean" >&2
    exit 2
    ;;
esac

# served name -> fixture file
PAIRS=(
  "q1.webm main-16x9-8s.webm"
  "q1.mp4 main-16x9-8s.mp4"
  "q3.webm main-16x9-8s.webm"
  "q3.mp4 main-16x9-8s.mp4"
  "q5.webm main-0p8.webm"
  "q5.mp4 main-0p8.mp4"
  "q1-loop.webm loop-9x16.webm"
  "q1-loop.mp4 loop-9x16.mp4"
  "q3-loop.webm loop-9x16.webm"
  "q3-loop.mp4 loop-9x16.mp4"
  "q5-loop.webm loop-9x16.webm"
  "q5-loop.mp4 loop-9x16.mp4"
  "q1.vtt one-cue.vtt"
  "q3.vtt one-cue.vtt"
  "q5.vtt one-cue.vtt"
  "q1-en.vtt q1-en.vtt"
  "q1-fi.srt q1-fi.srt"
  "page-en.vtt eight-cues.vtt"
  "q1-poster.jpg poster.jpg"
  "q3-poster.jpg poster.jpg"
  "q5-poster.jpg poster.jpg"
)

mkdir -p "$TARGET_DIR"
for pair in "${PAIRS[@]}"; do
  read -r served fixture <<<"$pair"
  cp "$MEDIA_DIR/$fixture" "$TARGET_DIR/$served"
done
echo "device-walk-media: copied ${#PAIRS[@]} files into $TARGET_DIR"
