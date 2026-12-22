# Second Brain design system

One look for every screen, in the owner's app and in everyone else's. Built for people with ADHD: less on the screen, more space, nothing that moves without a reason.

- Parts: `src/components/kit.tsx`
- Tokens (colours, text, motion): `src/app/globals.css`
- Pop-ups and menus: `src/components/pen.ts`, used by `src/components/ui/*`
- Check: `pnpm check:design` lists any screen that draws its own look

## Rules

1. One main button on a screen. It has the white pen box. Everything else is a thin grey pen box or plain grey words.
2. Space keeps things apart, not boxes. Rows get a thin line between them.
3. No filled buttons or blur, and no shadow on a page. Menus and short messages are the only filled boxes, because they float over words.
4. Every icon you can tap has a spoken name (`label`).
5. The app never explains itself on the page. How something works goes behind the "i" in a circle (`Info`): tap it, or rest the mouse on it.
6. If a part is missing, add it to the kit. Don't draw it inside a page.

## Which part to use

| You need | Use |
| --- | --- |
| The one main button | `PenButton main` (`wide` when it is alone on the screen) |
| Another button that matters | `PenButton` |
| A button that deletes | `PenButton danger` |
| A second choice | `QuietButton` (`strong` for Done at the top of a writer) |
| An icon to tap | `IconButton` |
| A link inside a sentence | `TextLink` |
| The name of the screen | `PageTitle` (one per page) |
| The end of a review | `OneThing` with `DoneTitle` |
| A part of the page | `SectionHeading`, or `GroupLabel` for a small grey name |
| A list or settings | `Rows` with `Row` (`framed` when no heading is above) |
| A choice in a pop-up | `PickSheet` with `PickRow` or `MenuRow` |
| Switching between parts | `Tabs` |
| Explaining something | `WithInfo` around a heading, or `Info` alone (`components/info.tsx`) |
| A text box | `Field`, or `PenInput` with no name above it |
| The title while writing | `TitleInput` |
| Reading, writing, cards, import | `FocusScreen` |
| A review | `ReviewScreen`, `Stage`, `Dock` (`review/parts.tsx`) |
| Logged-out pages | `OpenScreen` |
| How far along | `InkLine` |

All of these take `href` when they go to a page, so links and buttons look the same.

## What goes behind the "i"

- Behind it: what something is, how it works, tips and shortcuts. Three short lines at most.
- Never behind it: errors, what a delete will remove, a password's rules, and facts ("Next review: tomorrow"). People need those before they tap.
- A text box's grey words are an example or a name, not a lesson.
- Leave the "i" out when the screen is clear without it.

## Text

Lexend for words, JetBrains Mono for code. Regular and medium only.

| Class | Size | For |
| --- | --- | --- |
| `type-display` | 42px, 56px on a laptop | Log in and sign up |
| `type-title` | 28px | The name of a screen |
| `type-heading` | 18px | A part of a page, a pop-up's title |
| `text-lg` | 18px | A card's answer, the main idea |
| `type-reading` | 17px, lots of line space | Notes and pages |
| `text-base` | 16px | Everything else |
| `text-sm` | 14px | Small grey details |

## Sizes

- Main button alone on a screen: 56px tall. Other pen buttons: 48px. Quiet buttons and icons: 44px. Rows: 56px.
- Widths: `max-w-md` for one thing to do, `max-w-read` (680px) for anything you read or fill in, `max-w-5xl` for the app, `max-w-6xl` for code side by side.
- Corners: `rounded-lg`, or `rounded-full` for a round icon. Pen boxes have none.
- Sides of the page: 24px.

## Colours

Black, white and greys: `foreground`, `muted-foreground`, `border`, `card`, `accent`, and `mark` for pen strokes. `good`, `okay` and `bad` only for results and deleting. Never a colour code inside a page.

## Motion

- 150ms for a colour or a press, 200ms for something that arrives: `press`, `enter`, `enter-up`, `enter-side`.
- Only opacity and transform move. No animation library in the app.
- The phone's "reduce motion" setting turns all of it off.

## Speed

- Load heavy things when they are needed: search, the page writer, the code editor, coding a problem.
- Search and the page writer also load quietly after the page is on screen (`lib/use-warm.ts`), so they open at once.
- If one can't load, say so in a short message and leave the page as it is.
- A screen never waits on an empty page: the old one stays until the new one is ready.

## Not covered

The landing page (`public/landing`) has its own look and its own builder.
