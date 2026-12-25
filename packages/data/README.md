# `@openvaa/data`: A universal data model for voting advice applications

The module defines an abstract data model for Voting Advice Applications encompassing (simultaneous) elections; candidates, parties and other entities; the constituencies in which these may be nominated and such nominations; questions or statements posed for the entities and voters to answer; the entities’ answers to these questions.

The module can be used by itself to build an easily traversable, hierarchical model of these data, but it is also designed to work seamlessly with the `@openvaa/matching` and `@openvaa/filters` modules as well as the OpenVAA voting advice application frontend and backend.

## Dependencies

- `@openvaa/core`: Definitions related to ids, answers, missing values and matching distances to these are shared between this and other `vaa` modules.
- Node or browser: `console` for debugging. The `tsconfig` includes the `dom` lib for this purpose.
- If used with Node: `crypto` and `Intl`.

## Developing

- The module uses [`tsup`](https://tsup.egoist.dev/) for building ESM output with automatic import resolution.
- See also note on [Exports](#exports).

### Test data

Test data is available in [testData.ts](./src/testUtils/testData.ts) and is read with `getTestData()` from [`testUtils`](./src/testUtils/index.ts), which is not exported. It’s in a tree-like format and can be exported into multiple json files with the [`exportTestData`](./tools/exportTestData.ts) tool:

```bash
yarn tsx ./tools/exportTestData.ts path/to/export-folder
```

## Quick start

```ts
import { DataRoot } from '@openvaa/data';
import type { FullVaaData } from '@openvaa/data';

// Your own data: elections, constituencies, entities, nominations and questions
declare const data: FullVaaData;

const root = new DataRoot({ data, locale: 'en' });
for (const e of root.elections) console.info(`- ${e}`);
// Output, e.g.:
// > - Election 'Hyrule Parliamentary Elections 2033' • id: election-1
// > - Election 'Hyrule Municipal Elections 2033' • id: election-2
```

For more interactions, see [example.ts](./examples/example.ts), which builds the root from the package's [test data](#test-data).

## Features

- Single source of truth: all objects are accessed by reference and are never copied
- Smart default values for all properties: all missing values are converted to empty literals of the same data type, e.g. empty strings. In the rare cases, where an explicitly missing value is needed, `null` is returned, or in the case of methods related to `@openvaa/matching`, the `MISSING_VALUE` constant defined in `@openvaa/core`
- Utility getters for accessing other objects within the same hierarchy, e.g. all objects have the `root` getter returning the [`DataRoot`](./src/root/dataRoot.ts)
- [`Question`](./src/objects/questions/base/question.ts) and [`Entity`](./src/objects/entities/base/entity.ts) classes implement the required interfaces defined in `@openvaa/matching` for seamless use with the matching algorithm
- Support for multiple simultaneous elections with possibly linked constituencies
- Texts are plain strings in one locale. The data is translated before it is provided: the localized types, such as `LocalizedString`, and `getLocalized` are in `@openvaa/app-shared`, and the locale resolution it uses, `pickLocalized` and `matchLocale`, is in `@openvaa/core`
- Idempotent data provision

## Exports

The default exports contain a set of non-abstract classes, some abstract base classes, types and utilities.

Imports are handled internally from [`/internal`](./src/internal.ts), which collects all exports from the source files in an order that prevents errors due to circular dependencies. When editing the source code, always route internal imports from this file. Note that these exports should not be used by external consumers of the module, because their availability may change in future versions.

## Constraints and future developments

- The constructors for the `Entity`, `Nomination` and `Question` variants require a redundant `type` to be passed in the arguments, although this could be added by default. This could be changed in the future.
- Currently no way to define the internals of the `customData` property all [`DataObjectData`](./src/core/dataObject.type.ts) share
- Currently no way to extend the model with new subclasses _ad hoc_. This could perhaps be remedied by making provision methods of objects user-definable such that their return types would be used to type the `children` collections.
- Data passed to the provision methods is only partially validated with [`checkObject`](./src/root/dataRoot.ts).
- An object is only added to the [`DataRoot`](./src/root/dataRoot.ts)’s collection when using the data provision methods. Thus, it’s possible to create dangling objects by just using the [`DataObject`](./src/core/dataObject.ts) constructors. An option would be to register each object with [`DataRoot`](./src/root/dataRoot.ts) directly in the [`DataObject`](./src/core/dataObject.ts) constructor.
- The `value` property of [`Answer`](./src/objects/questions/base/answer.type.ts)s is generic and not connected to the type of [`Question`](./src/objects/questions/base/question.ts). It might be good to offer typing for the `value` in the form of either an accompanying reference to the [`QuestionType`](./src/objects/questions/base/questionTypes.ts) or different property names for different value kinds, e.g. `stringValue` and `idArrayValue`.

## Source file organisation

- [`index.ts`](./src/index.ts): provides public exports
- [`internal.ts`](./src/internal.ts): provides all exports used internally, ordered such that the module can be built without errors
- [`core/`](./src/core/): contains the abstract base classes [`Updatable`](./src/core/updatable.ts) and [`DataObject`](./src/core/dataObject.ts) as well as atomic data types and some interfaces
- [`objects/`](./src/objects/):
  - [`constituency/`](./src/objects/constituency/): [`Constituency`](./src/objects/constituency/constituency.ts) and [`ConstituencyGroup`](./src/objects/constituency/constituencyGroup.ts)
  - [`election/`](./src/objects/election/): [`Election`](./src/objects/election/election.ts), and the [nomination shapes](./src/objects/election/nominationShape.ts) with the two functions that say which entity types a shape admits and which parent each may name
  - [`entities/`](./src/objects/entities/): the abstract [`Entity`](./src/objects/entities/base/entity.ts) base class and its descendants: [`Candidate`](./src/objects/entities/variants/candidate.ts), [`Organization`](./src/objects/entities/variants/organization.ts), [`Faction`](./src/objects/entities/variants/faction.ts), [`Alliance`](./src/objects/entities/variants/alliance.ts)
    - [`base/`](./src/objects/entities/base/): the abstract base classes for all entities and common types
    - [`variants/`](./src/objects/entities/variants/): the concrete entity subclasses that can be instantiated
  - [`nominations/`](./src/objects/nominations): the abstract [`Nomination`](./src/objects/nominations/base/nomination.ts) base class which connects [`Entity`](./src/objects/entities/base/entity.ts)s to [`Election`](./src/objects/election/election.ts)-[`Constituency`](./src/objects/constituency/constituency.ts) pairs
    - [`base/`](./src/objects/nominations/base/): the abstract base classes for all nominations and common types
    - [`variants/`](./src/objects/nominations/variants/): the concrete nomination subclasses that can be instantiated
  - [`questions/`](./src/objects/questions/): [`Question`](./src/objects/questions/base/question.ts) and [`QuestionCategory`](./src/objects/questions/category/questionCategory.ts) as well as subclasses of the former
    - [`base/`](./src/objects/questions/base/): the abstract base classes for all questions and question categories and common types
    - [`category/`](./src/objects/questions/category): the class for question categories
    - [`variants/`](./src/objects/questions/variants): the concrete question subclasses that can be instantiated
- [`root/`](./src/root/): [`DataRoot`](./src/root/dataRoot.ts)
- [`testUtils/`](./src/testUtils/): utilities and data used for testing (not exported)
- [`utils/`](./src/utils/): utilities that are mostly used internally, but a few are exported by default, e.g. the `ensure*` value guards, `isImage`, `order` and `removeDuplicates`

See boxes in the class diagram below to see in which folder the classes are located.

The [`DataObjectData`](./src/core/dataObject.type.ts) subtype for each class using such is defined in the accompanying `type.ts` file, e.g. `ElectionData` is defined in [election.type.ts](./src/objects/election/election.type.ts). However, if the data type is inherited unchanged, see the superclass’ `type.ts` file.

## General structure

All of the data is contained in the [`DataRoot`](./src/root/dataRoot.ts) object. Objects are added to the root using the data provision methods described below. The data provided is JSON-serializable and is converted into rich [`DataObject`](./src/core/dataObject.ts)s upon provision. The objects are accessed via [`DataRoot`](./src/root/dataRoot.ts) or other [`DataObject`](./src/core/dataObject.ts)s.

### Object data

Each [`DataObject`](./src/core/dataObject.ts) is associated with a matching [`DataObjectData`](./src/core/dataObject.type.ts) type, which is used to provide the object with JSON-serializable data.

The data passed to the objects is accessed via getters mandated by the [`DataAccessor<TData extends DataObjectData>`](./src/core/dataAccessor.type.ts) interface. The getters always provide a sensible default for the values of the same data type. Thus, for example, getters for optional `string` data properties always return an empty string (`''`).

The data is expected to be immutable and no setters are provided for the properties.

### Providing data

The [`DataRoot`](./src/root/dataRoot.ts) exposes data provision methods like `provideElectionData(data: Readonly<Array<ElectionData>>)`, which are used to build the child [`DataObject`](./src/core/dataObject.ts)s. The objects are stored in the root’s `children` collections.

Data provision is designed to be idempotent and for this reason whenever data is provided the whole collection is rewritten, along with those depending on it. See the `DataRoot` implementation for details on dependent collections. This means that data should be provided in this order:

1. Elections
2. Constituency groups
3. Constituencies
4. In either order:
   1. Entities and the Nominations
   2. Question categories and then Questions

### Accessing data objects

The objects are stored internally in the [`DataRoot`](./src/root/dataRoot.ts) in `Id`-mapped collections. These collections cannot be accessed directly, but the [`DataRoot`](./src/root/dataRoot.ts) provides two main ways for accessing them:

- collection getters, such as `DataRoot.elections`, which return an `Array` of the objects, sorted by their `order` property (ascending) and, among equal `order`s, by `id`, the order in which the database returns its lists. The [`order`](./src/utils/order.ts) comparator that does this is exported
- `Id`-based getters, such as `DataRoot.getElection(id: Id)`, which return the individual object and throw a `DataNotFoundError` if the object is not found.

In addition to accessing the objects via the root, many objects provide getters and methods for accessing related objects. The [`Election`](./src/objects/election/election.ts) object, for example, provides a `constituencyGroups` getter for the [`ConstituencyGroup`](./src/objects/constituency/constituencyGroup.ts)s available for that election as well as a `getCandidateNominations(constituency)` method which returns the [`CandidateNomination`](./src/objects/nominations/variants/candidateNomination.ts)s for the [`Constituency`](./src/objects/constituency/constituency.ts) passed as the argument. [`OrganizationNomination.allCandidateNominations`](./src/objects/nominations/variants/organizationNomination.ts) returns the candidates on a list, those directly on it and those on each of its factions, and [`DataRoot.getElectionsHeldIn(constituencies)`](./src/root/dataRoot.ts) returns the elections held in any of the given constituencies.

None of these utility getters store references to the objects, but use the [`DataRoot`](./src/root/dataRoot.ts)’s getters when called.

#### NB: Always reference objects by `id`

The objects are always compared and referenced by their `id` instead of proper object equality. This is to prevent errors in cases where the data for is accidentally provided twice and the objects are recreated.

Dynamically created objects – implied [`Entity`](./src/objects/entities/base/entity.ts)s (see also below) and [`Nomination`](./src/objects/nominations/base/nomination.ts)s – will be given a deterministic `Id` based on their hashed properties:

- For [`Nomination`](./src/objects/nominations/base/nomination.ts)s a hash of:
  1. Keyword `nomination`
  2. `electionId`
  3. `constituencyId`
  4. `electionRound`
  5. `entityType`
  6. `entityId`
  7. possible `parentNominationId`
- For implied [`Alliance`](./src/objects/entities/variants/alliance.ts)s or [`Faction`](./src/objects/entities/variants/faction.ts)s:
  1. Keyword `alliance` or `faction`
  2. `electionId`
  3. `constituencyId`
  4. `electionRound`
  5. `entityType`
  6. `parentNominationId` for `FactionNomination`s
  7. `Id`s of the entities in the child nominations:
     - `Organization`s for `AllianceNomination`s
     - `Candidate`s for `FactionNomination`s

### [`ConstituencyGroup`](./src/objects/constituency/constituencyGroup.ts)s and [`Constituency`](./src/objects/constituency/constituency.ts)s

The [`Constituency`](./src/objects/constituency/constituency.ts) objects represent constituencies or [electoral districts](https://en.wikipedia.org/wiki/Electoral_district), which are most commonly the geographical areas into which nominees and voters are grouped.

[`ConstituencyGroup`](./src/objects/constituency/constituencyGroup.ts)s are groups of [`Constituency`](./src/objects/constituency/constituency.ts) objects that the voter can choose from. An [`Election`](./src/objects/election/election.ts) usually has only one such group, but in some cases the voters may be eligible to cast their vote in both a geographical and an ethnic [`Constituency`](./src/objects/constituency/constituency.ts).

For consistency, a [`ConstituencyGroup`](./src/objects/constituency/constituencyGroup.ts) with one [`Constituency`](./src/objects/constituency/constituency.ts) must be defined for [`Election`](./src/objects/election/election.ts)s only having one, e.g. countrywide, constituency.

#### Nested [`Constituency`](./src/objects/constituency/constituency.ts)s

[`Constituency`](./src/objects/constituency/constituency.ts) objects may have a `parentConstituency`, which can be used in situations where multiple elections take place on differing levels of a country’s regional hierarchy, such as regional and municipal. In these cases, the VAA use may be shown only the lowest-level [`Constituency`](./src/objects/constituency/constituency.ts)s for selecting from and the parentage used to deduce the higher-level ones. (See [Recipes](#recipes), below.)

### [`Nomination`](./src/objects/nominations/base/nomination.ts)s and [`Entity`](./src/objects/entities/base/entity.ts)s

In order to provide an accurate description of an election, the model maintains a distinction between entities and nominations. As an example, a candidate standing in an election is represented by a combination of a [`Candidate`](./src/objects/entities/variants/candidate.ts) (a subclass of [`Entity`](./src/objects/entities/base/entity.ts)) and a [`CandidateNomination`](./src/objects/nominations/variants/candidateNomination.ts) (a subclass of [`Nomination`](./src/objects/nominations/base/nomination.ts)) object.

- The [`Entity`](./src/objects/entities/base/entity.ts) represents the entity itself and can exist without an associated [`Nomination`](./src/objects/nominations/base/nomination.ts), a person in the case of a [`Candidate`](./src/objects/entities/variants/candidate.ts). The [`Entity`](./src/objects/entities/base/entity.ts) has the `name` and the possible [`Answers`](#answers) to the [VAA questions](#questions-and-questioncategorys).
- The [`Nomination`](./src/objects/nominations/base/nomination.ts) in turn represents the nomination of the associated [`Entity`](./src/objects/entities/base/entity.ts) in a [`Constituency`](./src/objects/constituency/constituency.ts) in an [`Election`](./src/objects/election/election.ts). It is basically just a combination of references to those three objects, but may also defined an `electionSymbol`, e.g. a candidate number marked on the ballot.

The reason for not collating these two object types is that the same [`Entity`](./src/objects/entities/base/entity.ts) may have multiple [`Nomination`](./src/objects/nominations/base/nomination.ts)s, even in the same [`Election`](./src/objects/election/election.ts).

The nominated [`Entity`](./src/objects/entities/base/entity.ts) can be accessed via the [`Nomination`](./src/objects/nominations/base/nomination.ts)’s `entity` property.

#### Explicit and implied [`Entity`](./src/objects/entities/base/entity.ts) **objects**

There are four types of [`Entity`](./src/objects/entities/base/entity.ts) objects. Two of them are _explicit_, meaning that when providing the [`NominationData`](./src/objects/nominations/base/nomination.type.ts) for them, the associated [`EntityData`](./src/objects/entities/base/entity.type.ts) must also be (separately) provided:

- [`Candidate`](./src/objects/entities/variants/candidate.ts), a person
- [`Organization`](./src/objects/entities/variants/organization.ts), a political party, constituency association or similar organization nominating candidates.

The other two may be _implied_, which means that they can be defined with just the [`NominationData`](./src/objects/nominations/base/nomination.type.ts). For these, the [`Nomination`](./src/objects/nominations/base/nomination.ts) constructor will create an implied [`Entity`](./src/objects/entities/base/entity.ts) for these, if the data does not contain an `entityId`.

- [`Faction`](./src/objects/entities/variants/faction.ts), a grouping of candidates inside a party, used in ’ley de lemas’ election systems
- [`Alliance`](./src/objects/entities/variants/alliance.ts), an electoral alliance between [`Organization`](./src/objects/entities/variants/organization.ts)s

In the case of implied entities, this means that they will be specific to a [`Constituency`](./src/objects/constituency/constituency.ts) and an [`Election`](./src/objects/election/election.ts), which is in line with actual elections. Electoral alliances, for example, are most often constituency-specific. If, however, the alliance is an election-wide one (or its representatives have provided answers to the VAA questions), one can provide [`AllianceData`](./src/objects/entities/variants/alliance.type.ts) for an explicit [`Alliance`](./src/objects/entities/variants/alliance.ts) and link the [`AllianceNomination`](./src/objects/nominations/variants/allianceNomination.ts) to that by specifying the `entityId` the same way as for [`Candidate`](./src/objects/entities/variants/candidate.ts)s.

The implied entities are created for consistency of the data model.

### [`Question`](./src/objects/questions/base/question.ts)s and [`QuestionCategory`](./src/objects/questions/category/questionCategory.ts)s

The [[`Question`](./src/objects/questions/base/question.ts)](./src/objects/questions/base/question.ts) objects represent, naturally enough, the questions or statements posed by the VAA. They’re grouped into categories and are expect belong to one and only one [`QuestionCategory`](./src/objects/questions/category/questionCategory.ts).

There are subclasses for many different types of questions, dubbed [`AnyQuestionVariant`](./src/objects/questions/variants/variants.ts)s. The data for each of these is differentiated by the [`type: QuestionType`](./src/objects/questions/base/questionTypes.ts) property. The subclasses differ in the type of [`Answer`](./src/objects/questions/base/answer.type.ts)s they accept. If they can be used in matching, they also implement the `MatchableQuestion` interface defined by the `@openvaa/core` module and required by `@openvaa/matching`.

Both [`Question`](./src/objects/questions/base/question.ts)s and [`QuestionCategory`](./src/objects/questions/category/questionCategory.ts)s can be made specific to an [`Election`](./src/objects/election/election.ts), [`Constituency`](./src/objects/constituency/constituency.ts), [`EntityType`](./src/objects/entities/base/entityTypes.ts) or `electionRound` by setting the relavant filters in the data. The [`QuestionAndCategoryBase.appliesTo(targets: FilterTargets)`](./src/objects/questions/base/questionAndCategoryBase.ts) method can be used to this effect. A [`Question`](./src/objects/questions/base/question.ts)’s `appliesTo` checks the intersection of its category’s filters and its own (see [`effectiveFiltersApplyTo`](./src/utils/intersectFilters.ts)), the rule the database’s `get_questions` RPC applies, so a question whose filter shares no value with its category’s in some dimension applies to nothing. Pass `{ dontInherit: true }` to check the question’s own filters only.

### [`Answer`](./src/objects/questions/base/answer.type.ts)s

The answers of [`Entity`](./src/objects/entities/base/entity.ts)s to the VAA questions are stored as a `Id`-[`Answer`](./src/objects/questions/base/answer.type.ts) record in their data. The `Answer<TValue>` interface is defined by the `@openvaa/core` module. The type parameter defines the type of the [`Answer`](./src/objects/questions/base/answer.type.ts)’s `value` property, which is used to store the answer proper. [`Answer`](./src/objects/questions/base/answer.type.ts)s may also contain an `info: string` property, which usually is the respondent’s freeform explanation for their answer.

While the `value` types of the [`Entity`](./src/objects/entities/base/entity.ts)s [`Answer`](./src/objects/questions/base/answer.type.ts)s are currently not checked when the object is initialised, the [`Entity.getAnswer(question: AnyQuestionVariant)`](./src/objects/entities/base/entity.ts) method does that and will return `undefined` if the stored [`Answer`](./src/objects/questions/base/answer.type.ts)’s `value` is not valid for the [`AnyQuestionVariant`](./src/objects/questions/variants/variants.ts) in case. This way the consumers of the `@openvaa/data` model do not have to perform further checks when accessing the answers.

#### Formatting [`Answer`](./src/objects/questions/base/answer.type.ts)s for output

For convenience, [`Entity`](./src/objects/entities/base/entity.ts)s also have a `getFormattedAnswer({ question })` method, which can be used to retrieve the `Answer.value` and format it as a string, regardless of the `value` type. To overwrite the default formats, the [`DataRoot.setFormatter(...)`](./src/root/dataRoot.ts) method can be used. The optional [`DataRoot.locale`](./src/root/dataRoot.ts) property also affects some of the formats (e.g. [`formatDateAnswer`](./src/utils/formatAnswer.ts)).

### [`Updatable`](./src/core/updatable.ts) and subscribictions

All objects, including [`DataRoot`](./src/root/dataRoot.ts), inherit from the abstract [`Updatable`](./src/core/updatable.ts) class, which allows others to `subscribe` to an `onUpdate` event triggered whenever the object’s data or children change.

## Nomination rules: the data model and the database

The rules a nomination obeys are stated twice: by this package, for the application, and by the database in [`apps/supabase`](../../apps/supabase/), which refuses a write that breaks one whoever makes it. The table says where each side states each rule and which test holds it. "Not stated" means that the side does not know the rule.

On the data model's side a file is given relative to [`src/objects/`](./src/objects/). On the database's side a function, a trigger or a constraint is given by name: the functions are in [`011-validation-functions.sql`](../../apps/supabase/supabase/schema/011-validation-functions.sql), the table with its triggers and constraints is in [`104-nominations.sql`](../../apps/supabase/supabase/schema/104-nominations.sql), and the tests are the pgTAP files of [`tests/database/`](../../apps/supabase/supabase/tests/database/).

| Rule                                                                                                                                                                  | Data model                                                                                                                                                                                                    | Its test                                                   | Database                                                                                                                                                                                                                                                   | Its test                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| A parent is named by its type and its id together, or not at all                                                                                                      | The constructor of `Nomination` in `nominations/base/nomination.ts` throws a `DataProvisionError`                                                                                                             | None                                                       | Cannot be broken: a row names its parent by the one column `parent_nomination_id`, and the parent's type is read from the parent's row                                                                                                                     | None needed                                                                                    |
| A faction's nomination has a parent                                                                                                                                   | The constructor of `FactionNomination` in `nominations/variants/factionNomination.ts` throws a `DataProvisionError`; neither member is optional in `FactionNominationData`                                    | None of the refusal                                        | `public.validate_nomination`, run by the trigger `validate_nomination_before_insert_or_update`                                                                                                                                                             | `08-triggers.test.sql`, `26-uniqueness-keys.test.sql`                                          |
| Which entity type a parent may be: an organization or a faction for a candidate, an organization for a faction, an alliance for an organization, none for an alliance | The type parameters of `CandidateNominationData`, `FactionNominationData`, `OrganizationNominationData` and `AllianceNominationData`: checked by the compiler and by nothing at run time                      | None at run time                                           | `public.validate_nomination`, which also requires a faction's parent to be the nomination of the faction's own organization                                                                                                                                | `08-triggers.test.sql`, `26-uniqueness-keys.test.sql`                                          |
| A child shares its parent's election, constituency and round                                                                                                          | `Nomination.getInheritableData` in `nominations/base/nomination.ts`: a nomination nested in its parent's data inherits the three. A nomination provided on its own with a `parentNominationId` is not checked | None of its own                                            | `public.validate_nomination`                                                                                                                                                                                                                               | `08-triggers.test.sql`, for the election                                                       |
| An entity is nominated at most once at a contest — an election, a constituency and a round — under one parent                                                         | Not stated                                                                                                                                                                                                    | None                                                       | The constraint `nominations_entity_parent_contest_key`                                                                                                                                                                                                     | `26-uniqueness-keys.test.sql`                                                                  |
| Which entity type an election's shape admits                                                                                                                          | `isNominableInShape` in `election/nominationShape.ts`, asked with `Election.nominationShape`. It tells the application what to offer; providing a nomination the shape does not admit is not refused          | `election/nominationShape.test.ts`, one case for each cell | `public.nomination_shape_rule`, asked by `public.validate_nomination`                                                                                                                                                                                      | `08-triggers.test.sql`: the function cell by cell, one write for each cell, and no role exempt |
| A candidate's parent is required in a closed-list election (`organization_list`), unless the name of a party was typed instead                                        | `allowedParentTypes` in `election/nominationShape.ts`, in the `required` member of its answer. The typed name is not stated                                                                                   | `election/nominationShape.test.ts`                         | `public.validate_nomination_parent_required`, run by the constraint trigger of the same name at the end of the transaction. A row whose `custom_data` holds `requestedParentOrganization` satisfies it                                                     | `08-triggers.test.sql`, `43-set-entity-nominations.test.sql`                                   |
| The election round a nomination is for                                                                                                                                | `Nomination.electionRound`, 1 by default; `Election.getNominations` returns the nominations of the election's own `round`. No lower bound                                                                     | `election/election.test.ts`                                | The column `election_round`, 1 by default, with the constraint `nominations_election_round_check`; the round is part of the uniqueness key                                                                                                                 | `10-schema-migrations.test.sql`                                                                |
| The confirmed state: a nomination is public only once an administrator has confirmed it                                                                               | Not stated                                                                                                                                                                                                    | None                                                       | The column `confirmed`, false by default, and `public.enforce_nomination_confirmation`: only a holder of `nomination.confirm` turns it on, an edit by a user who does not hold it turns it off, and a row that holds a typed party name is never confirmed | `27-parent-nomination-queue.test.sql`, `32-level1-confirmation-flow.test.sql`                  |

### The shape matrix, stated twice

`public.nomination_shape_rule` answers a member of the enum `public.nomination_admission`, `refused`, `parent_required` or `admitted`, for a shape and an entity type. The two functions of this package answer the same matrix as follows:

- `isNominableInShape` is true exactly where the database's function answers anything but `refused`.
- The `required` member of `allowedParentTypes` for a candidate is true exactly where the database's function answers `parent_required`.
- The other answers of `allowedParentTypes` restate the two parent rules of the table above for the entity types the shape admits: an organization may name an alliance and need not, a faction must name an organization, and an alliance names none.

The database admits a faction's nomination as a candidate's parent. `allowedParentTypes` offers a faction only when it is asked with `{ factions: true }`, as the Admin App does; the Contestant App asks without it, since no screen of it lets a candidate choose a faction's list.

The two statements are held together by two grids over the same sixteen cells: `election/nominationShape.test.ts` in this package, and the section on the nomination-shape rule in `08-triggers.test.sql`. The four names of `NOMINATION_SHAPE` are held equal to the members of the generated database enum `nomination_shape` by the Supabase adapter's test in the frontend, `supabaseDataProvider.test.ts`. A change to either matrix is a change to both, and to both grids.

## Classes

Note that the diagrams below does not contain all defined types, only object classes as well as some central interfaces and types.

The hierarchy is split into two diagrams with [`Question`](./src/objects/questions/base/question.ts)s in their own diagram.

### Classes and inheritance without [`Question`](./src/objects/questions/base/question.ts)s

```mermaid
---
title: VAAData class inheritance (with Questions collapsed)
---
classDiagram
  direction TD

  %% CLASS DEFINITIONS

  namespace core {

    class Updatable {
      <<Abstract>>
      Provides methods for updates and subscribing to changes in this object
    }

    class DataAccessor~DataObjectData~ {
      <<Interface>>
      Mandates getters for all properties of DataObjectData
      All subclasses implement this for their own data type
    }

    class DataObject {
      <<Abstract>>
      Mandates an id and provides getters for other properties common to all DataObjects
      Implements the DataAccessor interface
      Provides access to DataRoot
    }
  }

  namespace objects_constituency {

    class Constituency {
      An electoral district, usually representing a geographical area, in which candidates can be nominated
    }

    class ConstituencyGroup {
      A group of Constituencies that the voter can choose from.
    }
  }

  namespace objects_election {

    class Election {
      Defines the name of the election and possible dates
    }
  }

  namespace objects_entities_base {

    class Entity {
      <<Abstract>>
      Any entity standing in an Election
      Can have Answers
    }
  }

  namespace objects_entities_variants {

    class Alliance {
      An electoral alliance of Organizations
      Usually specific to an Election and a Constituency
      May be implied by an AllianceNomination
    }

    class Candidate {
      A person that can be nominated
    }

    class Faction {
      A subgroup of an Organization, used in ’ley de lemas’ electoral systems
      Usually specific to an Election and a Constituency
      May be implied by an FactionNomination
    }

    class Organization {
      A political organization that can nominate Candidates or Factions
      Usually a party or a constituency association
    }
  }

  namespace objects_nomination_base {
    class Nomination {
      <<Abstract>>
      Defines an Entity nominated for an Election in a Constituency
      Defines the electionSymbol and possible electionRound
    }
  }

  namespace objects_nomination_variants {

    class AllianceNomination {
      Defines an alliance of OrganizationNominations
      May create an implied Alliance entity
    }

    class CandidateNomination {
      Defines a nomination of a Candidate
    }

    class FactionNomination {
      Defines a faction of nominated Candidates for an Organization
      May create an implied Faction entity
      Must be part of an OrganizationNomination
    }

    class OrganizationNomination {
      Defines a nomination of an Organization
      May contain nominated Candidates
    }
  }

  namespace objects_questions {

    class Answer~TValue~ {
      <<Type>>
      An answer to a Question with value of typoe TValue
      Implements the @openvaa/core Answer interface
    }

    class QuestionAndCategoryBase {
      <<Abstract>>
      A base class for both Questions and QuestionCategories
      Can be made specific to an Election, Constituency, EntityType or electionRound
    }

    class Question {
      <<Abstract>>
      A base class for all questions
      Implements methods for ensuring Answer values match the expected value type
      Implements the @openvaa/core MatchableQuestion interface,
      but for subclasses that can be used for matching the isMatchable property must be true
      See separate diagram for subclasses
    }

    class QuestionCategory {
      A category of Questions
    }

  }

  namespace root {
    class DataRoot {
      Contains all data objects
      Provides id-based and array getters for all objects
      Exposes data provision methods
      Contains formatters for some data objects’ properties
    }
  }

  %% INHERITANCE

  Updatable <|-- DataRoot
  Updatable <|-- DataObject
  DataObject <|.. DataAccessor : implements
  DataObject <|-- Constituency
  DataObject <|-- ConstituencyGroup
  DataObject <|-- Election
  DataObject <|-- Entity
  DataObject <|-- Nomination
  DataObject <|-- QuestionAndCategoryBase
  Entity <|-- Alliance
  Entity <|-- Candidate
  Entity <|-- Faction
  Entity <|-- Organization
  Nomination <|-- AllianceNomination
  Nomination <|-- CandidateNomination
  Nomination <|-- FactionNomination
  Nomination <|-- OrganizationNomination
  QuestionAndCategoryBase <|-- Question
  QuestionAndCategoryBase <|-- QuestionCategory
```

### [`Question`](./src/objects/questions/base/question.ts) and [`QuestionCategory`](./src/objects/questions/category/questionCategory.ts) classes and inheritance

```mermaid
---
title: VAAData Question and QuestionCategory class inheritance
---
classDiagram
  direction TD

  %% CLASS DEFINITIONS

  namespace objects_questions_base {

    class Answer~TValue~ {
      <<Type>>
      An answer to a Question with value of typoe TValue
      Implements the @openvaa/core Answer interface
    }

    class Choice~TValue~ {
      <<Type>>
      An answering option in a ChoiceQuestion with a possible normalizableValue of type TValue
      Referenced in Answers by the Choice’s id
    }

    class QuestionAndCategoryBase {
      <<Abstract>>
      A base class for both Questions and QuestionCategories
      Can be made specific to an Election, Constituency, EntityType or electionRound
    }

    class Question {
      <<Abstract>>
      A base class for all questions
      Implements methods for ensuring Answer values match the expected value type
      Implements the @openvaa/core MatchableQuestion interface,
      but for subclasses that can be used for matching the isMatchable property must be true
    }

    class ChoiceQuestion {
      <<Abstract>>
      A base class for all questions that have enumerated Choices for answering
    }

    class SingleChoiceQuestion {
      <<Abstract>>
      A base class for all ChoiceQuestions for which a single value can be selected
    }

    class MultipleChoiceQuestion {
      <<Abstract>>
      A base class for all ChoiceQuestions for which multiple values can be selected
      A valid Answer selects between minSelections and maxSelections Choices
    }
  }

  namespace objects_questions_variants {

    class BooleanQuestion {
      A matchable Question whose Answer.value is a boolean
    }

    class DateQuestion {
      A matchable Question whose Answer.value is a Date
      The answer is stored as a string in the data but converted to a Date
      when retrieved by Entity.getAnswer(question)
    }

    class ImageQuestion {
      A nonmatchable Question whose Answer.value is an Image
    }

    class MultipleChoiceCategoricalQuestion {
      A matchable Question whose Answer.value is a possibly ordered array of Choice ids
      The Choices are categorical, meaning that they cannot be numerically compared in terms of matching
      E.g. "Pick one or more of your favourite colors"
    }

    class MultipleTextQuestion {
      A nonmatchable Question whose Answer.value is an Array of strings
    }

    class NumberQuestion {
      A possibly matchable Question whose Answer.value is a number
      Matchable if it has a defined min and max range
    }

    class PreferenceOrderQuestion {
      A matchable Question whose Answer.value is an array of Choice ids in rank order, best first
      It may rank only some of the Choices, within the question's minSelections and maxSelections
      E.g. "Rank the policy areas by their importance to you"
    }

    class SingleChoiceCategoricalQuestion {
      A matchable Question whose Answer.value is one Choice id
      The Choices are categorical, meaning that they cannot be numerically compared in terms of matching
      E.g. "Choose your favourite color"
    }

    class SingleChoiceOrdinalQuestion {
      A matchable Question whose Answer.value is one Choice id
      The Choices are ordinal, meaning that they can be numerically compared in terms of matching
      E.g. a Likert question
    }

    class TextQuestion {
      A nonmatchable Question whose Answer.value is a string
    }
  }

  %% INHERITANCE

  QuestionAndCategoryBase <|-- Question
  Question <|-- BooleanQuestion
  Question <|-- ChoiceQuestion
  Question <|-- ImageQuestion
  Question <|-- MultipleTextQuestion
  Question <|-- NumberQuestion
  Question <|-- TextQuestion
  ChoiceQuestion <|-- MultipleChoiceQuestion
  ChoiceQuestion <|-- SingleChoiceQuestion
  MultipleChoiceQuestion <|-- MultipleChoiceCategoricalQuestion
  MultipleChoiceQuestion <|-- PreferenceOrderQuestion
  SingleChoiceQuestion <|-- SingleChoiceCategoricalQuestion
  SingleChoiceQuestion <|-- SingleChoiceOrdinalQuestion

  %% LINKAGES

  ChoiceQuestion ..> Choice : has
```

### Links between objects without [`Question`](./src/objects/questions/base/question.ts)s

> Accessors inherited from subclasses of [`DataObject`](./src/core/dataObject.ts), [`Entity`](./src/objects/entities/base/entity.ts) and [`Nomination`](./src/objects/nominations/base/nomination.ts), are only shown for the superclass.
> Also exluded from the diagram are the getters for all objects that [`DataRoot`](./src/root/dataRoot.ts) provides.

```mermaid
---
title: VAAData links between classes
---
classDiagram
  direction TD

  %% CLASS DEFINITIONS

  namespace core {

    class Updatable {
      <<Abstract>>
      Provides methods for updates and subscribing to changes in this object
    }

    class DataAccessor~DataObjectData~ {
      <<Interface>>
      Mandates getters for all properties of DataObjectData
      All subclasses implement this for their own data type
    }

    class DataObject {
      <<Abstract>>
      Mandates an id and provides getters for other properties common to all DataObjects
      Implements the DataAccessor interface
      Provides access to DataRoot
    }
  }

  namespace objects_constituency {

    class Constituency {
      An electoral district, usually representing a geographical area, in which candidates can be nominated
    }

    class ConstituencyGroup {
      A group of Constituencies that the voter can choose from.
    }
  }

  namespace objects_election {

    class Election {
      Defines the name of the election and possible dates
    }
  }

  namespace objects_entities_base {

    class Entity {
      <<Abstract>>
      Any entity standing in an Election
      Can have Answers
    }
  }

  namespace objects_entities_variants {

    class Alliance {
      An electoral alliance of Organizations
      Usually specific to an Election and a Constituency
      May be implied by an AllianceNomination
    }

    class Candidate {
      A person that can be nominated
    }

    class Faction {
      A subgroup of an Organization, used in ’ley de lemas’ electoral systems
      Usually specific to an Election and a Constituency
      May be implied by an FactionNomination
    }

    class Organization {
      A political organization that can nominate Candidates or Factions
      Usually a party or a constituency association
    }
  }

  namespace objects_nomination_base {
    class Nomination {
      <<Abstract>>
      Defines an Entity nominated for an Election in a Constituency
      Defines the electionSymbol and possible electionRound
    }
  }

  namespace objects_nomination_variants {

    class AllianceNomination {
      Defines an alliance of OrganizationNominations
      May create an implied Alliance entity
    }

    class CandidateNomination {
      Defines a nomination of a Candidate
    }

    class FactionNomination {
      Defines a faction of nominated Candidates for an Organization
      May create an implied Faction entity
      Must be part of an OrganizationNomination
    }

    class OrganizationNomination {
      Defines a nomination of an Organization
      May contain nominated Candidates
    }
  }

  namespace objects_questions {

    class Answer~TValue~ {
      <<Type>>
      An answer to a Question with value of typoe TValue
      Implements the @openvaa/core Answer interface
    }

    class QuestionAndCategoryBase {
      <<Abstract>>
      A base class for both Questions and QuestionCategories
      Can be made specific to an Election, Constituency, EntityType or electionRound
    }

    class Question {
      <<Abstract>>
      A base class for all questions
      Implements methods for ensuring Answer values match the expected value type
      Implements the @openvaa/core MatchableQuestion interface,
      but for subclasses that can be used for matching the isMatchable property must be true
      See separate diagram for subclasses
    }

    class QuestionCategory {
      A category of Questions
    }

  }

  namespace root {
    class DataRoot {
      Contains all data objects
      Provides id-based and array getters for all objects
      Exposes data provision methods
      Contains formatters for some data objects’ properties
    }
  }

  %% LINKAGES

  DataObject ..> DataRoot : links to

  Election ..> ConstituencyGroup : has
  ConstituencyGroup ..> Constituency : has
  Constituency ..> Constituency : may belong to

  Entity ..> Answer : has
  Candidate ..> Organization : may belong to

  Nomination ..> Constituency : links to
  Nomination ..> Election : links to

  AllianceNomination ..> OrganizationNomination : has
  AllianceNomination ..> Alliance : links to
  CandidateNomination ..> Candidate : links to
  OrganizationNomination ..> CandidateNomination : may have
  OrganizationNomination ..> Organization : links to
  OrganizationNomination ..> FactionNomination : may have
  FactionNomination ..> CandidateNomination : has
  FactionNomination ..> Faction : links to

  QuestionAndCategoryBase ..> Constituency : may link to
  QuestionAndCategoryBase ..> Election : may link to
  Question ..> QuestionCategory : belongs to
```
