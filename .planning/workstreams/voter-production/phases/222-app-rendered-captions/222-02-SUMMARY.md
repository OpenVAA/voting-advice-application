---
phase: 222-app-rendered-captions
plan: 02
subsystem: frontend
tags: [video, captions, vtt, srt, parser, security]
requires: []
provides:
  - Cue, CueNode, CuePlacement, ParsedCaptions (captions/cue.type.ts)
  - parseCaptions, MAX_CAPTION_CUES, MAX_CAPTION_TEXT_LENGTH (captions/parseCaptions.ts)
  - parseCueText, cueNodesToText (captions/cueText.ts)
  - decodeCaptionBytes (captions/decodeCaptionBytes.ts)
affects: [222-04 serializer and transcript blocks, 222-05 CueText and VideoCaptions, 222-08 player wiring]
tech-stack:
  added: []
  patterns: [one-pass line state machine, sticky-regex tokenizer, prefiltered anchored timing regex]
key-files:
  created:
    - apps/frontend/src/lib/components/video/captions/cue.type.ts
    - apps/frontend/src/lib/components/video/captions/parseCaptions.ts
    - apps/frontend/src/lib/components/video/captions/parseCaptions.test.ts
    - apps/frontend/src/lib/components/video/captions/cueText.ts
    - apps/frontend/src/lib/components/video/captions/cueText.test.ts
    - apps/frontend/src/lib/components/video/captions/decodeCaptionBytes.ts
    - apps/frontend/src/lib/components/video/captions/decodeCaptionBytes.test.ts
    - apps/frontend/src/lib/components/video/captions/__fixtures__/ (8 VTT/SRT files)
  modified: []
key-decisions:
  - "Fractions are decimal (`,5` = 0.5 s), documented in the parseCaptions TSDoc (research A11)"
  - "A line that starts with a digit and holds an arrow but is not a valid timing line, outside a payload, counts as a skipped cue and its text block is skipped"
  - "Minutes or seconds above 59 make a timestamp unparseable (cue skipped)"
  - "Timing settings are captured as `\\s(.*)$` (no lazy quantifier before a trailing `\\s*$`), so a timing line followed by a megabyte of spaces stays linear"
  - "decodeCaptionBytes also honours a UTF-16BE BOM; empty i/b/u elements are pruned and adjacent text merged"
metrics:
  duration: ~25min
  completed: 2026-12-16
  tasks: 2
  files: 15
---

# Phase 222 Plan 02: Lenient caption parser, cue-text tokenizer and byte decoder Summary

An in-house VTT/SRT parser that detects the format by content, accepts every D-11 malformation, skips and counts broken cues, reads only top/bottom placement and caps input at 1 MiB / 10 000 cues; a sticky-regex tokenizer whose output holds only text, `i`, `b` and `u` nodes (voice names dropped, unknown tags literal text); and a byte decoder (UTF-16 BOM, strict UTF-8, windows-1252 fallback).

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | RED: malformed-file corpus, tokenizer and decoder tests | 6b2b60483 |
| 2 | GREEN: cue types, parser, tokenizer, decoder | a1d28abdd |

No refactor commit was needed.

## Verification

- RED: the three test files failed on the missing modules.
- GREEN: `yarn workspace @openvaa/frontend test:unit src/lib/components/video/captions` 78/78; whole `video` folder 394/394.
- `npx eslint apps/frontend/src/lib/components/video/captions` exit 0; `yarn workspace @openvaa/frontend check` 0 errors, 0 warnings; `yarn assert:comment-hygiene` exit 0.
- `grep -rn "innerHTML\|DOMParser\|@html" captions/*.ts` prints nothing; `cue.type.ts` has 4 exports; 8 fixture files.
- Extra linearity check (scratch script, not committed): 1 MB lines of spaces after a timing line, spaces before `>`, digits before `>`, `<i ` repeats, `{\a` repeats and timestamp-tag repeats all parse in under 110 ms.
- No E2E run: nothing served imports these modules yet (delta 0 against `220-full-3`).

## Deviations from Plan

**1. [Rule 1 - Bug] Lint and hygiene fixes to the RED commit's tests landed in the GREEN commit**
- The RED commit carried literal BOM/NBSP characters (the file write turned `\u` escapes into characters, which eslint `no-irregular-whitespace` refused), a `func-style` arrow helper, wrapped comment lines that the comment-hygiene guard refuses, and a fixture path built from `import.meta.url` (which resolves to `/src/...` under vitest). All fixed in a1d28abdd; the source uses `String.fromCharCode` for the BOM, NBSP, LRM and RLM for the same reason.

**2. [Rule 2 - Hardening] Polynomial-backtracking-free settings capture**
- The research's timing regex shape ended in a lazy settings group followed by `\s*$`; replaced by `(?:\s(.*))?$` and a `>` prefilter so pathological lines stay linear.

## Threat Flags

None: the modules add no network, auth or storage surface. T-222-01 (text/i/b/u only, hostile payloads pinned, no HTML APIs) and T-222-03 (caps plus a timed 200 000-character test) are mitigated as planned.

## Self-Check: PASSED
