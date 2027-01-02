# Agent rules

## Where code goes

Strata draws this app as eight layers, and refuses code that skips one. Put each part where its row says:

| Layer | Where | What belongs | What goes elsewhere |
| --- | --- | --- | --- |
| App | `app/_layout.tsx` | Navigation and the title. Choosing the page. State that must outlive a page | What one screen shows → Pages. Rules about data → Operations |
| Pages | `app/` | The layout of a screen. View state, such as a filter. Links to other pages | A control used on two pages → Components. Deciding whether a change is allowed → Operations |
| Components | `components/`. Private parts go in `components/internal/` | A form, list or control. Its own loading and error states | Putting components together → Pages. A rule that other callers must follow too → Operations |
| Services | `services/` | The list of operations. Checking input and output. Transactions and sign-in checks | The steps of one request → Operations. Reading and writing records → Data Access |
| Operations | `operations/`, one file each | The order of the steps. Checks that involve more than one record. Clear refusals | A rule several operations share → Domains. Query or storage code → Data Access |
| Domains | `domains/` | Which operations it owns. Shared rules, written as plain functions | The shape of a record → Models. Saving a record → Data Access |
| Data Access | `data-access/`, listed in `data-access.ts` | Create, read, update and delete functions. Queries. Checks before a write and after a read | Whether this caller may do it → Domains. The fields, their types and limits → Models |
| Models | `models/` | Fields, types and limits. Defaults. Links to other models | The shape of a request or reply → Services. Rules that depend on who is asking → Domains. Reading and writing records → Data Access |

Files at the top of the folder, such as `client.ts` and `storage.ts`, support the layers.

## What may import what

- Screens call `service`, which `client.ts` hands them. They never import `services/`, `operations/` or `data-access/`.
- Pages do not import each other, and components do not import each other. Put a part that several components share in `components/internal/`.
- An operation reads and writes records only through the functions it names in `operation([...])`. From `data-access.ts` it imports `operation` and nothing else. Operations do not call each other.
- A domain holds rules as plain functions. The operation reads the records and passes them in.
- Only `client.ts` uses `localStorage` or `fetch`.

## Packages

This is a phone app, so it may import:

- `react` — Screens and components. Not in `services/` or any layer below it.
- `react-native, expo-*` — Phone screens and the phone’s own features. Add one with `npx expo install`. Not in `services/` or any layer below it.
- `zod` — The shape of a record or a request.
- `neverthrow` — Returning a refusal as a value instead of throwing it.
- `@eddy-works/never-rest` — Contracts for a service that other programs call.

These come from this app’s own `node_modules`. For anything else, write the small part you need.

## Add a feature

Work from the data up. Skip a step that needs no change.

1. **Model.** Give each field its type and limits in `models/`.
2. **Data access.** Add the functions that read and write it in `data-access/`, list each one in `methods`, and add them to `data-access.ts`.
3. **Domain.** Write its rules as plain functions in `domains/`, and list the operations it `owns`.
4. **Operation.** Write one file for each request, in this form:

   ```ts
   export const renameItem = {
     id: 'renameItem',
     title: 'Rename item',
     purpose: 'Gives an item a new name. Refuses a name that is taken.',
     ...operation(['readItems', 'updateItem'], (db, input: { id: number; name: string }) => {
       checkName(db.readItems(), input.name)
       return db.updateItem(input.id, { name: input.name })
     }),
   }
   ```

   Strata reads these files without running them, so keep the `id`, `title`, `purpose` and list of functions as plain text. The `id` matches the name of the export.
5. **Service.** Add the operation to `actions` in `services/`.
6. **Component.** Call `service.renameItem(...)` from one file in `components/`.
7. **Page.** Show the component on a screen in `app/`. Export each screen by name and as the default.
8. **Preview and test.** Add `previews/<Component>.tsx` if the component needs sample data. Test the operation in `test/`, including one request it refuses.

## Writing code

- Export each screen and component as a named function: `export function ItemList() {…}`.
- Write the whole name of a file you import: `'../client.ts'`.
- Use `if` statements and early returns instead of ternary operators.
- Refuse a request by throwing an `Error` whose message tells the person what to do.

## Check your work

Before you say a change is done, run both and fix what they report:

```sh
node .strata/strata.mjs check   # structure and types
node .strata/strata.mjs test    # the tests in test/
```

If `.strata/` is missing, open the app in Strata once.

## When someone says “this” or “here”

They may mean the card they have open in Strata. `node .strata/strata.mjs selection` prints it, with its file and what uses it.

## Yatma

- Read the Expo docs for the version in `package.json`, at `https://docs.expo.dev/versions/v58.0.0/`, before you use an Expo module. Add one with `npx expo install`.
- Every write is told `now` and `today`. A rule never reads the clock. In a screen, pass `...at()`.
- Screens call `useWorkspace()`, read through `service` while they render, and write with `change(() => service.…)`. Wrap a request that may be refused in `attempt()`.
- An operation that changes tasks, entries or preferences ends with `settleDay`, so breaks and order stay right.
- Every write except time spent can be undone. A new table that people change joins the list in `models/changes.model.ts`. If a field names another record, or only makes sense beside another field, add it to `pointers` or `together` in `domains/history.domain.ts`.
- A new field on a model gets a `.default(…)`, so work saved by an earlier version still opens. `test/everyday.test.ts` opens one.
- An operation that changes a task finds it with `liveTask()`, which refuses a deleted one, and sets `updated: now`.
- Everything a drag or a swipe does is also a button. Use `aria-checked` and the like, because a browser ignores `accessibilityState`.
- While developing, look at changes with `npm run web` in a web view. Don’t build for the iPhone simulator unless asked, and say what a browser can’t show, such as notifications.
- Keep the React Compiler off. It would cache what screens read from `service`.
- Pictures are SVG drawn in code. Styles stay in the same file, made with `StyleSheet.create`.

## Releases

Before you open a pull request:

1. **Bump the version** if the change alters what the app does. Use semantic versioning: patch for a fix, minor for a new feature, major for a change that breaks saved data or removes a feature. Below 1.0.0, a breaking change is a minor bump. Changes to docs or tests alone need no bump.
2. **Check the base branch first**, so two pull requests do not claim the same number. The version is `version` in `package.json` and `expo.version` in `app.json`. Keep them the same. Run `npm install --package-lock-only` if there is a lock file. `version` in `strata.json` is its file format, so leave it.
3. **Add the release to `RELEASES.md`**, newest first: version, date, what changed, and the bundles.
4. **Track each bundle** that was built to ship: platform, file or build id, and the commit it came from. Write “None built” when there is none. Never fill in a build you did not see.
5. **Say the new version** in the pull request description.
