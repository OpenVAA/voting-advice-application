# CueText

The text of one caption cue, rendered from its parsed node tree. It is shared by the caption overlay, the transcript and the caption settings sample.

Cue text is never parsed as HTML: text nodes are rendered by text interpolation, and the only elements drawn are `i`, `b` and `u`, built by Svelte. A cue holding markup such as `<script>` shows that markup as visible text.

The component adds no wrapper element, so it inherits the layout and style of its parent. Line breaks stay in the text, so the parent decides with `white-space` whether they show.

### Properties

- `nodes`: The cue's node tree, as parsed by `parseCueText`.

### Usage

```tsx
<span class="whitespace-pre-line">
  <CueText nodes={cue.nodes} />
</span>
```

## Source

- Component: [apps/frontend/src/lib/components/video/CueText.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/CueText.svelte)
- Types: [apps/frontend/src/lib/components/video/CueText.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/video/CueText.type.ts)
