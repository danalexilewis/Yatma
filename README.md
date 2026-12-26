# Yatma

Yet another task management app. It turns your tasks into one stack for today, puts breaks in as the work adds up, and times you while you work down it.

It is a phone app built with Expo SDK 58. The code is in eight layers, from screens down to stored records. [AGENTS.md](AGENTS.md) says what belongs in each.

## Run it

```bash
npm install
npm run web          # browser, at http://localhost:8083
npx expo start       # phone: scan the QR code with Expo Go, on the same Wi-Fi
npm run typecheck
npm test             # the operations and rules, with node --test
```

## Try this

1. On **Today**, choose **Open Focus** and press play. Finish **Mindfulness**, and the next item is ready.
2. Choose **Review the day**. Add **Pay for the stall**, then lower the time you have until the bar turns red.
3. Drag a task by the dots at its side, from today to the suggestions and back.
4. On **Tasks**, choose **Select**, then a few tasks, then **Priority**.
5. In **Settings → Appearance**, choose **Dark** and another colour.
6. In **Focus**, choose **View and sound**, then **Rain**.
7. Press **⌘K** or **Ctrl K** in a browser, and type `quote`. On a phone, choose **More → Jump to…**.
8. Choose **Undo** at the top right. For several changes together, open **More → Recent changes**.

## What came across from the original

This is a rewrite of the first Yatma, for the eight layers of a tool called Strata. The original has an assistant, sync and a server. This one has the planning rules so far. The [plan](docs/plan.md) lists every feature of the original, and which step adds it. The original’s code is in this repository’s history, at commit [`66cb2c9`](https://github.com/danalexilewis/Yatma/tree/66cb2c9).

| Here now | Changed | Not here yet |
| --- | --- | --- |
| Tasks, codes, steps, filters and the matrix | Pictures are web addresses, or drawn in code | Cogsworth, the AI assistant |
| Projects, their bookmarks and how each is getting on | Tasks are saved as text on the phone, instead of Markdown files | Sign-in, sync and the server |
| Today’s stack, dragging and automatic breaks | Views behind Focus are drawn in code. Their sounds are the original’s | Gmail and contacts |
| The Focus clock, and carrying time to tomorrow | Undo goes back 20 changes, in any order, and only for today | Project handbooks and skills |
| The review and its suggestions | Finishing from the stack always asks how long a task took. You can skip it | Dictation |
| Waiting for a reply, and routines | | Reminders and files |
| Light, dark and eight colours | | |
| Forest, rain and sea sounds in Focus | | |
| A menu for wide windows, and jumping straight to a task | | |

## Layout

| Path | What it holds |
| --- | --- |
| `app/` | Expo Router screens. `_layout.tsx` files hold the stack and the tabs |
| `components/` | The stack, the matrix, the Focus player, the menu and forms |
| `components/internal/` | Icons, scenes, the day picker and shared controls |
| `services/`, `operations/` | The 51 things Yatma can be asked to do |
| `domains/` | The rules: where breaks go, how time is counted, what to suggest |
| `data-access/`, `models/` | Reading, writing and the shape of eight kinds of record |
| `settle.ts` | Puts the day in order, at the end of many operations |
| `saved.ts` | Reads a saved workspace, including one from an earlier version |
| `drop.ts`, `cover.ts` | Where a dragged row lands, and which picture a task shows |
| `theme.ts`, `look.ts` | Every colour, in light and dark, and which of them were chosen |
| `ambience.ts`, `sound.ts` | When a sound plays, and how a phone or a browser plays it |
| `places.ts` | Everywhere the menu and **Jump to…** can take you |
| `assets/ambience/`, `scripts/` | The three sounds, and the program that makes them |
| `public/` | The web page the app loads into |
| `rows.ts` | What every model’s functions are built on |
| `client.ts` | Opens and saves the workspace, and says what day it is |
| `handbook/` | How it all fits together, shown on each card in Strata |

## Where things are saved

The workspace is saved as text in `localStorage` after every change. On a phone, `expo-sqlite/localStorage/install` provides that. A browser gives it about 5 MB, which is thousands of tasks. Pictures aren’t saved in it, only their addresses. When there is no room left, Yatma says so. **Settings → This device → Start again with the samples** deletes everything made here. Light, dark and the colour are saved beside it.

## License

[MIT](LICENSE), like the original. That covers the sounds too: [a program made them](assets/ambience/README.md), and they hold no recordings.
