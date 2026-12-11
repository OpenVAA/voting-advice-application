# InfoAnswer

Used to display a possibly wrapped entity's answer to an info question. Depending on the question type it is rendered as a `<span>`, `<a>` or `<figure>` element, or, for a ranking, as a `RankingDisplay`: an ordered list followed by the unranked choices. In the `tag` format a ranking is one tag per ranked choice, in rank order.

### Properties

- `answer`: The possibly missing answer to the question.
- `question`: The info question object.
- `format`: How to format the answer. Default: `'default'`
  - `default`: use the same format as in `<EntityDetails>`.
  - `tag`: format the answers as a pill or tag. Nb. links are always rendered as tags.
- Any valid common attributes of an HTML element.

### Usage

```tsx
<InfoAnswer answer={candidate.getAnswer(question)} {question}/>
```

## Source

- Component: [apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte)
- Types: [apps/frontend/src/lib/components/infoAnswer/InfoAnswer.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/infoAnswer/InfoAnswer.type.ts)
