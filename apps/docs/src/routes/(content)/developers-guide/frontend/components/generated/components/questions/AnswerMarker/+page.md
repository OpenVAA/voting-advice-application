# AnswerMarker

A small disc with the initials of an entity whose answer is shown beside the voter's. It has the entity's colour, or a neutral one when there is none, and a small dot at its corner when the entity has commented on the answer.

The marker is hidden from assistive technology: the component that places it says whose answer it is.

### Properties

- `answerer`: The entity whose answer the marker stands for, with an optional colour and whether the entity has commented on the answer.
- Any valid attributes of a `<span>` element

The marker has the entity's id in `data-marker`, by which a page can tell whose marker was pressed.

### Usage

```tsx
<AnswerMarker answerer={{ entity: candidate }} />
<AnswerMarker answerer={{ entity: candidate, color: { normal: '#1a5fa0' }, commented: true }} />
```

## Source

- Component: [apps/frontend/src/lib/components/questions/AnswerMarker.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/AnswerMarker.svelte)
- Types: [apps/frontend/src/lib/components/questions/AnswerMarker.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/AnswerMarker.type.ts)
