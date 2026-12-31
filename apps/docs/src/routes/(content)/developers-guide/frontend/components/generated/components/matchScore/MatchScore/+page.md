# MatchScore

Display an entity's match score. When the score changes in view, its digits turn to the new one as on a wheel, except under reduced motion.

### Properties

- `score`: The match score as a `string` or a `number`. Note that `t('components.matchScore.label')` will be used display the score.
- `label`: The label to display under the score. Default: `t('components.matchScore.label')`
- `showLabel`: Whether to show the label. Default: `true`
- Any valid attributes of a `<div>` element

### Usage

```tsx
<MatchScore score="25%" />
```

## Source

- Component: [apps/frontend/src/lib/components/matchScore/MatchScore.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/matchScore/MatchScore.svelte)
- Types: [apps/frontend/src/lib/components/matchScore/MatchScore.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/matchScore/MatchScore.type.ts)
