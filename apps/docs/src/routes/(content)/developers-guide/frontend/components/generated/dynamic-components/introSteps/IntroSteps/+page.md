# IntroSteps

# Intro steps

The numbered list of the steps a voter takes in the Voter App: choosing the elections and the constituency, when the voter will meet each step (see `selectionStepsOf` of `#lib/routes`), then answering the opinion questions, saying how important each question is while the project offers question weights, seeing the results and reading the details. Shown on `/intro` and, with `frontPage.showSteps`, on the front page.

The wording is the `dynamic.intro.list.*` messages. The list depends on the elections the data root holds, so it renders nothing until the election data has loaded, as on a server render.

### Properties

- `nominationCounts`: The project's nomination counts, which decide the elections on offer. Without them every election counts as on offer. Default: `undefined`
- Any valid attributes of an `<ol>` element, such as `class` and `data-testid`.

### Settings

- `elections.disallowSelection`: Affects whether the select elections step is shown.
- `elections.startFromConstituencyGroup`: Affects whether the elections are chosen before or after the constituency. While it names a constituency group, the constituency step is always listed; otherwise it is listed only when the constituency is a choice.
- `results.sections`: The entity types whose nominations put an election on offer.
- `matching.questionWeights`: When it offers weight options, the step about the importance of each question is shown after the opinions step.

### Usage

```tsx
<IntroSteps nominationCounts={data.nominationCounts} data-testid="voter-intro-steps" />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/introSteps/IntroSteps.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/introSteps/IntroSteps.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/introSteps/IntroSteps.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/introSteps/IntroSteps.type.ts)
