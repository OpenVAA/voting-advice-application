# `@openvaa/filters`: Filters for candidates and other entities

The filters in this module allow basic filtering of entities, e.g. candidates or parties, using criteria, such as their answers to designated question or their other properties.

**This documentation is incomplete and will be updated later!**

## 🚧 To Do:

- Refactor the complicated `entityGetter`, built-in `property` or `Question` accessors and the stored objects in `EnumeratedFilter` into a single value getter callback (possibly with another callback for processing values for display). Also remove `locale` from properties and leave sorting to the consumers.
- Add global locale changing to group
- Possibly move isMissing check to filter method so it can be overriden

## Dependencies

- `@openvaa/core`: Definitions related to ids, answers and entities having answers to these are shared between this and other `vaa` modules.
- `@openvaa/data`: Definitions related to questions.

## Developing

The module uses [`tsup`](https://tsup.egoist.dev/) for building ESM output with automatic import resolution.

## Basic use

1. Choose from one of the implemented filters: `ChoiceQuestionFilter` for single and multiple choice questions, `NumberQuestionFilter` for number questions, `TextQuestionFilter` and `TextPropertyFilter` for free text, and `ObjectFilter` for a property holding one of a list of objects, such as a candidate's party.
2. Depending on the filter, they take different constructor parameters and type generics. `ChoiceQuestionFilter` takes an options object with the `question`, which must be a single or multiple choice question from `@openvaa/data`, an optional `name` and an optional `entityGetter`, and a `locale` code, which is used in sorting the choices by their labels.
3. After creating the filter, set its rules to filter down the results. The rules are accessors: an enumerated filter has `exclude` and `include`, a number filter `min`, `max` and `excludeMissing`, and a text filter `include`, `exclude` and `caseSensitive`. Setting a rule to `undefined` turns it off, and `reset()` turns them all off.
4. To apply the filter, use the `apply` method.
5. To list the value options, use the `parseValues` method on the available targets.
6. You can also add an event handler with `onChange`, which is called each time the filter's rules change.

An entity without a value for the filtered question or property has the value `MISSING_FILTER_VALUE`, which `isMissing` tests for. It is listed last by `parseValues` and can be passed to the rules like any other value.

```ts
import { ChoiceQuestionFilter } from '@openvaa/filters';

// Get candidates from somewhere: a Candidate from @openvaa/data has answers
const candidates: Array<Candidate> = getCandidates();

// Create the filter: genderQuestion is a SingleChoiceCategoricalQuestion
const filter = new ChoiceQuestionFilter<Candidate>({ question: genderQuestion }, locale);

// Add an event handler
filter.onChange(() => console.info(filter.apply(candidates)));

// Show the values present in candidates with their counts, sorted in a localized order with a possible missing value at the end. These can be used in the frontend to create form inputs
console.info(filter.parseValues(candidates));

const male = genderQuestion.choices.find((c) => c.label === 'Male');
const others = genderQuestion.choices.filter((c) => c.label === 'Female' || c.label === 'Nonbinary');

// Change the filter. Expect the handler to be called
if (male) filter.exclude = [male.id];

// Reset the filter. Expect the handler to be called and apply to return all candidates, because the rules are now reset
filter.reset();

// Change the filter. Expect the handler to be called
filter.include = others.map((c) => c.id);
```

## Filter group

You can also use the [`FilterGroup`](./src/group/filterGroup.ts) class to combine multiple filters, subscribe to all of their changes and use `apply`
to get combined results for all of the filters.
