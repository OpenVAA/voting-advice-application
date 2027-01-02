# Commands

A Command is one thing a person can do in an app. It has a name, a description in words, a payload schema (Zod) and an effect, `read` or `change`. Everything that changes something goes through one, whether a button, a form or a program asks for it. Commands that run on the server and those that run in the browser have the same form, and their callers see no difference.

| Commands                                                    | Definitions                            | Carried out by                                       | Called through                                                                      |
| ----------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------- |
| What a voter does: `answerQuestion`, `goTo`, `saveEntity` … | `src/lib/commands/voter/`              | The browser, in `voterFlow/commandHandlers.ts`       | `getVoterContext().commands`                                                        |
| What a contestant stores                                    | `src/lib/commands/contestant/`         | The server, in `src/lib/server/commands/contestant/` | The methods of `getContestantContext()`                                             |
| Where a contestant goes                                     | `src/lib/commands/contestant/moves.ts` | The browser, in `contestantFlow/moveHandlers.ts`     | `getContestantContext().flow.moves`                                                 |
| What every app has: feedback and a support request          | `src/lib/commands/app/`                | The browser, with the data adapter's writers         | The methods of `getAppContext()`                                                    |
| What an administrator does                                  | `src/lib/commands/admin/`              | The server, in `src/lib/server/commands/admin/`      | `getAdminContext().commands`, see [Admin app](/developers-guide/admin-app#commands) |

The commands of the contestants' data are described in [Data API and adapters](/developers-guide/frontend/data-api-and-adapters#commands-of-the-contestant-app).

## Call one

```ts
const { commands } = getVoterContext();

const result = await commands.answerQuestion({ questionId, value });
if (result.type !== 'success') {
  // `failure`: refused, with the reason in `result.data.type`.
  // `error`: not carried out.
}
```

Components mostly call a method of their context, such as `answers.setAnswer`, which calls the Command. The states that hold the voter's data are given to nobody else, so there is no way around the Commands.

A Command that moves the user answers the view that is then shown and, when it is not the asked one, the condition that was not met:

```ts
const moved = await commands.goTo({ view: 'results' });
// data: { shows: 'elections', unmet: 'electionsSettled', reason: '…' }
```

## The port

A program that reads and drives the app, such as a chat assistant, a guided tour or a test, needs no component. It gets the port: `getVoterContext().port`, or `getContestantContext().flow.port`.

- `describe()` answers where the user is, why, what is open and what comes next, in plain data.
- `tools()` lists the Commands as tools: name, description, effect and the JSON Schema of the payload. A Command whose `programUse.tool` is `false` is left out.
- `guide()` explains the views and the conditions in words, for the program's instructions (Voter App).
- `commands`, or `moves` in the Contestant App, carry them out.

The port can reach nothing that the user cannot. On the development server the Voter App's port is also `window.__voterFlow`, for browser tests and for trying it in the console. No other build opens it.

## Add a Command

1. Add its definition to the app's folder in `src/lib/commands/`. Write the description for a reader who sees only it: a program does.
2. Add what carries it out, under the same name. In the browser a handler gets the payload already checked, answers the data of a success, and refuses with `refuse({ type })`. It does not read a Svelte context itself, because it also runs outside a component. On the server it makes every read and write through the `writer` it is given.
3. Put the rule itself where it holds for every caller: in the database for stored data, in the [view controller](/developers-guide/frontend/view-controllers) for what is open.
4. Call it from a method of the context, and let the components call that.
