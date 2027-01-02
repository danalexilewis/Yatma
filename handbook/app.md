# App

**Yatma turns a list of tasks into one stack for today, then times you as you work down it.** The name is short for Yet Another Task Management App. It is a phone app built with Expo.

### The shape of it

```text
 Screens in app/ ──props──▶ Components
        │
        │ service.x(…)        client.ts ──▶ saves the workspace
        ▼                        │
    Yatma service ◀──────────────┘
        │
    Operations ──▶ Domain rules
        │
      Data access
        │
    The workspace
```

There is no server and there are no accounts. Everything stays on the phone.

### Where do I look?

| I want to change… | Start in |
| --- | --- |
| When a break goes in | [Today domain](domains.md#domain:today) |
| How time is counted | [Focus domain](domains.md#domain:focus) |
| What the review suggests | [Review domain](domains.md#domain:review) |
| Where a sorted task lands | [Tasks domain](domains.md#domain:tasks) |
| A screen | [Pages](pages.md), in `app/` |
| What Undo puts back | [History domain](domains.md#domain:history) |
| Dragging and swiping | `Drag.tsx` and `SwipeRow.tsx` in `components/internal/` |
| What is stored | [Models](models.md) |
| Colours, light, dark and the Focus scenes | `theme.ts` |
| What a brain dump says | `capture.ts` |
| Reminders and the Lock Screen | `notices.ts` says what, `notify.ts` and `liveActivityView.tsx` show it |
| When a sound plays | `ambience.ts`. How it plays is in `sound.ts` |
| The menu, and what **Jump to…** finds | `places.ts` |

### Rules that always hold

1. One clock runs at a time.
2. An open task scheduled for today is in the stack once.
3. A break follows each stretch of work, and never ends the day.
4. Undo keeps what was changed later, and the time already spent on an item for as long as the item is there.
5. The rules never read a clock. The caller passes `now` and `today`.
6. Colours come from `theme.ts` through `useStyles`, so every part follows the look. A test checks that each pair can be read.

### Light and dark

```text
 look.ts ──▶ client.ts ──▶ useColors ──▶ each component’s styles
 what was      keeps it       theme.ts
 chosen        on the device  works the colours out
```

The look isn’t in the workspace. It belongs to the device, and Undo leaves it alone. In a browser, `public/index.html` reads it before the app has loaded, so the first thing you see has the right colours.

### Wide windows

From 769 points wide, a menu at the side takes the place of the tabs. From 1,000 it has whole names and your projects.

### Run it

```bash
npm install
npm run web          # browser, at http://localhost:8083
npx expo start       # phone, with Expo Go
npm test             # the operations and rules
```
