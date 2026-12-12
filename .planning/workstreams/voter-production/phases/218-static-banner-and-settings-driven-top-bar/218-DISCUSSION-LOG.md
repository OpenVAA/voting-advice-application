# Phase 218: Static Banner and Settings-Driven Top Bar - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.

**Date:** 2026-12-12

## Actions API
The options were a snippet from the app layout ✓, a typed action list, or both.

## Header style
The options were deriving per-scheme variables from the theme, moving the colours to customization now, or keeping the settings with CSS variables only.
**User (free text):** "Remove the over image variant and always use the same named col for the header bg or allow one to pick one."
Follow-ups:
- Over an image: transparent, fixed ✓. This became moot after the next answer.
- Allowed colours: base shades only ✓.
- Image size and position: the user wrote (free text) "Remove the whole logic of including the image in the header. The header stays static with frontpage containing the img."

## Hide items (L8)
The options were one list, two lists, or hiding the route as well. **User:** "Don't implement now" → deferred.

## Results search (L9)
The options were a boolean or `searchProperty`. **User:** "Dont implement" → deferred.
