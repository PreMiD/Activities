# TypeGG

Shows what you're doing on [TypeGG](https://typegg.io): racing, your live speed and
place, your result, and what you're browsing.

## What it shows

| Where             | Top line                                               | Second line                                    | Big image    |
| ----------------- | ------------------------------------------------------ | ---------------------------------------------- | ------------ |
| Solo quote        | `Solo · <source>`                                      | `by <author> · <type> · <year>`                | Source cover |
| Daily quote       | `Daily Quote #456 · <source>`                          | same as solo                                   | Source cover |
| Quickplay / lobby | `Quickplay · <source>`                                 | `Waiting for players...`                       | Source cover |
| Lobby room        | `Lobby · <source>`                                     | `Waiting in the lobby` with a `1 of 6` party   | Source cover |
| Countdown         |                                                        | `Counting down...` with a timer to the start   |              |
| Racing            |                                                        | `Word 12 of 40 · 128 WPM · 2nd/4`              |              |
| Finished          |                                                        | `Finished 2nd/4 · 128 WPM · 100% acc · 512 pp` |              |
| Quote leaderboard | `Viewing a quote leaderboard`                          | the source                                     |              |
| Profile           | `Viewing joshu's profile`                              | `#1 Global · 233 nWPM · Level 47`              | Their avatar |
| Spectating        | `Spectating joshu`                                     |                                                | Their avatar |
| Other pages       | leaderboards, news, quotes, lobbies, championship, GG+ |                                                | Logo         |

When you're logged in, your own avatar sits in the small circle, and hovering it shows
`<you> · #rank Global · Level`. After a race the pp you earned is added, and a solo race
shows the tag TypeGG puts on its result card: `New PB` (only when you had an earlier
score on that quote to beat), `New Top Play` or `New Top Speed`.

Buttons: `Race This Quote` on any race with a known quote, `Join Lobby` on public lobbies,
and `View Profile` for your profile. Discord takes two at most, in that order.

Numbers are whole, like Monkeytype and TypeRacer show them. Accuracy is only on the
result, to keep the racing line short.

Discord only lets a status change a few times every 20 seconds. PreMiD runs the activity
every 100ms and sends the newest status as soon as Discord's rate limit allows, so the
activity spends updates carefully to keep the ones that matter instant:

- Mid-race matters least, so the line changes when you reach a new word or your place
  changes. The first change after the start comes after 3 seconds (that's when your speed
  shows up), then at most once every 7 seconds. Nothing is sent mid-race when you're
  about 4 seconds from the end, since the finish is coming anyway. The race timer counts
  up live in Discord without using any updates.
- Starting, finishing and opening a page go out straight away. When you're logged in,
  the finish waits up to 3 seconds for the result card's pp, so both go as one update.
- A page that's still loading its data or images waits up to 1.5 seconds, so Discord
  gets one complete update instead of a partial one followed by the rest.
- After a race, the pp and the tag come from TypeGG's result card, which shows them when
  you're logged in. If the card has no pp, the API is asked every 3 seconds for a
  minute at most. It has the pp of multiplayer races, and of a solo race only when it's
  your best on that quote. The race is matched by its ID and speed, so an earlier race on
  the same quote (say, the PB you set a minute ago) is never taken for this one.

## Settings

| Setting                    | Default        |                                                                |
| -------------------------- | -------------- | -------------------------------------------------------------- |
| Show What I'm Browsing     | on             | Off shows `Browsing TypeGG` outside races                      |
| Show My Avatar             | on             | Your avatar, rank and profile button                           |
| Show Cover Art and Avatars | on             | Off keeps the TypeGG logo as the big image                     |
| Show Buttons               | on             |                                                                |
| Member List Status         | Playing TypeGG | `What I'm Doing` shows the top line in the member list instead |

## Where the data comes from

- The page itself, for everything about the race you're in.
- TypeGG's [public API](https://api.typegg.io/v1/docs) for quote sources, covers and
  text, profiles, the daily quote, your earlier best on a quote, and the pp of your last
  race. The text matters on long quotes: the page only holds about ten lines at a time,
  while progress counts from the start of the whole quote. Every request is cached
  (quotes for an hour, profiles for 5 minutes) and a slow request never holds up an
  update.
- Avatars are TypeGG's own 256x256 thumbnails, which come already cropped square. Any
  other size gets the original file, which can be a several megabyte GIF.
- Covers are portrait, so the whole cover is drawn on a blurred copy of itself instead of
  being cropped to a square. That's drawn once per quote, saved as a small JPEG and
  uploaded to PreMiD's image host. Until it's ready (about a second) Discord gets
  TypeGG's own thumbnail of the cover.
- Every image reaches PreMiD as a link. Handing PreMiD the image itself makes it upload
  the image before every update until the first upload finishes, which held everything
  up.

Nothing is sent anywhere except TypeGG's own API and, for the drawn covers, PreMiD's
image host. Keystrokes are never read.

## Files

- `presence.ts` reads the page and builds the status
- `typegg.ts` has the rules for what the status says. No DOM or network, so it's unit tested
- `api.ts` has the API calls, the cache and the image drawing
- `typegg.spec.ts` and `api.spec.ts` have the unit tests
- `presence.test.ts` has the end to end tests

## Tests

```sh
npx vitest run websites/T/TypeGG/typegg.spec.ts websites/T/TypeGG/api.spec.ts
npx pmd test TypeGG
```

`pmd test` runs against the live site. Two tests need you: one waits for you to type a
solo quote to the end, and one waits for you to log in. Skip them from the bar pmd puts
on the page if you can't.

## If TypeGG changes

These are the parts of the page the activity reads. If something stops showing, check
these first.

| What                                | Selector                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------- |
| Logged in, and who you are          | `nav.navbar-v2.is-loggedin .avatar-cluster img.photo` (alt is the username) |
| Typing area, finished when disabled | `#typegame-input`, `#typegame-view`                                         |
| Racers and how far they've typed    | `[data-lane-slot][data-lane-user][data-lane-ci]`, yours has `.lane-you`     |
| Solo progress                       | `[data-lane-wpm][data-ci]`                                                  |
| Quote text (until the API answers)  | `.quote-letters letter`                                                     |
| Result pp and tag                   | `.rt-hero-name` ("Performance Points"), `.rt-hero-value`, `.pb-tag`         |
| Live WPM                            | `.hud .hud-num-stat` (the first one)                                        |
| Countdown                           | `[class*="countdown-display-"]`                                             |
| Result                              | `.rt-row .rt-row-label` and `.rt-row-value`                                 |
| Multiplayer quote card              | `.names p.title[title]`, `.cover-inner img`, `a[aria-label="Open in solo"]` |
| Lobby room and its size             | `.lounge-page`, `.lobby-sidebar .panel-count`, `.lounge-tags .v2tag-label`  |
| Page headings and profile tabs      | `main h1, main h2`, `main [data-tabs-trigger][data-state="active"]`         |
| Solo source while the API loads     | the tab title, `Solo - <title> by <author> \| TypeGG`                       |
