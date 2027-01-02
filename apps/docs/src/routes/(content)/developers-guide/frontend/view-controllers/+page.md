# View controllers

In the Voter App and in the Contestant App, one pure function decides what a user who asks for a view is shown: the view itself, another view in its place, or another address. The loads, the layouts, the menus and the buttons that continue all ask it with the same facts, so none of them holds a rule of its own.

| App            | Folder                   | Controller               | In the browser                                    |
| -------------- | ------------------------ | ------------------------ | ------------------------------------------------- |
| Voter App      | `src/lib/voterFlow`      | `resolve(facts, intent)` | `getVoterContext().flow`, a `VoterFlow`           |
| Contestant App | `src/lib/contestantFlow` | `resolve(facts, intent)` | `getContestantContext().flow`, a `ContestantFlow` |

The types they share are in the kernel, `src/lib/flow`. Neither controller imports the other. The Admin App has none: its pages are independent of each other, and its [gates](/developers-guide/admin-app) decide who sees them.

## The words

- **View**: what the app can show, such as `questionsIntro` or `gate`. Some can be asked for by an address. Others, such as `full` or `noQuestions`, are only shown in place of another. Each app lists its views in `views.ts`.
- **Intent**: what is asked for: a view, with the question, the election or the entity that names it. An address, a link and a program all say an intent and nothing else. `address.ts` turns a route into an intent and back.
- **Facts**: a plain snapshot of what the decision depends on: settings, what the user has done, what has been read. They hold no data object and no address. A fact that has not been read is left `undefined`.
- **Condition**: what a view needs, such as `electionsSettled` or `gatesPassed`.
- **Resolution**: the answer. `view` is what is shown and `unmet` the first condition that was not met. `forwarded` and `via` say that the address changes, and to which intent first. `pending` names the first fact that was missing for a decision.

## In place, or at another address

An unmet condition has one of two outcomes:

- **Another view in its place.** The address stays, and the asked view appears once the condition is met. This is how the steps of the selection, the gates and the full project work: a voter who opens `/results` chooses an election there and then sees the results, without a `next` parameter in any address.
- **A forward.** The address changes, because the asked view is no part of the app as it is set up, such as an introduction that the project skips. A server answers a forward with a redirect, and the browser follows those that only it can decide.

## Who calls it

- **Loads** call the functions of `follow.ts`, which ask the controller with the facts the load has read and redirect when it says so. A load never calls `redirect` itself.
- **Layouts** read `flow.resolution` and draw its view.
- **Menus and buttons** ask `flow.menuItem(view)` or `flow.availabilityOf(view)` whether a view is open, `flow.steps` for the steps from the view on the screen, and `flow.href(intent)` for an address.
- **Programs** go through the [port](/developers-guide/frontend/commands#the-port).

`src/lib/_guards/view-controllers-guard.test.ts` fails when a load, a page or a screen redirects or moves the user by itself, when a controller imports Svelte, SvelteKit, a context or a data reader, and when one controller imports the other.

## Voter App: how a view is drawn

Every `+page.svelte` under `routes/(voters)` is empty: the route files are only the grammar of the address. `VoterViewHost.svelte`, rendered by the Voter App's layout, draws the view that the controller decides from one table, `SCREENS` in `screens.ts`. An entry names:

- `within`: the frames around the view, the outermost first. A frame stays mounted when the voter moves between views that share it.
- `screen`: one component, or `parts`: the components for each place of the page (`title`, `hero`, `heading`, `body`, `actions` and so on), some with a condition `when`.

The selection of elections and constituencies is kept in a cookie for the visit (`selectionCookie.ts`), so that the server can decide with it and the first response already holds the view. An address that names a selection, such as an old link's, is read once and then cleaned. A load that depends on the selection declares `depends(SELECTION_DEPENDENCY)`, and runs again when it changes.

## Contestant App

The gate list (`#contestant/gates`) and the task state (`#contestant/tasks`) are facts of the controller and keep their own rules. A gate added to the list is shown with no change to the controller. An administrator with nothing to edit here leaves for the Admin App, which the resolution says with `leaves`.

## Add a view to the Voter App

1. Add the view to `views.ts`, with its route in `VIEW_ROUTES` when an address can ask for it.
2. Add the route: an empty `+page.svelte`, and its `ROUTE` entry (see [Routing](/developers-guide/frontend/routing)).
3. Write its screen in `screens/` and its entry in `SCREENS`.
4. If it needs something, add the condition to `ConditionId` and to `decide` in `controller.ts`. If the condition needs a new fact, add it to `facts.ts` and read it in `voterFlow.svelte.ts`, and in the load when the server must decide too.
5. Describe the view and the condition in `notes.ts`, which a program reads.
6. Extend `controller.test.ts`. It tries the combinations of the facts and fails when one goes round in a circle.

A view of the Contestant App is added in the same way, except that its page stays in its route file and steps 3 and 5 fall away.
