# Handover: The Uncs Pub Crawl 2026

Everything a new person needs to run, change and test this thing. Written 15 December 2026.

## Where it lives

- Live app: https://mawlong.github.io/laitumkhrah-open/
- Promo page (the link to send the group): https://mawlong.github.io/laitumkhrah-open/promo.html
- Repo: https://github.com/Mawlong/laitumkhrah-open (public, branch `main`)
- Owner: Leon Mawlong (GitHub account `Mawlong`)

## How deploy works

GitHub Pages, serving straight from the repo root on `main`. No build step, no CI, no
package manager. Push to `main` and the site updates.

- There is no build. What is in the repo is what the browser gets.
- Pages takes roughly 40 to 60 seconds to serve a new push. Test after a minute, not
  immediately, or you will be looking at the previous version and think the change failed.
- Cache busting is manual: `index.html` loads `styles.css?v=N` and `app.js?v=N`. Bump both
  numbers in `index.html` and the `styles.css` number in `promo.html` whenever CSS or JS
  changes, or phones will keep the old file.
- No token is stored in the repo. Pushes during the build used the vault item named
  "GitHub token" (a fine-grained PAT for `Mawlong`) and pushed with
  `https://x-access-token:$TOKEN@github.com/Mawlong/laitumkhrah-open.git`. If that item is
  gone, mint a new PAT with `repo` scope and push the same way. Nothing else is manual.

Files: `index.html`, `styles.css`, `app.js`, `promo.html`, `group-phone.jpg` (hero),
`group.jpg`, `tune.mp3` (the loop, muted by default), `README.md`, this file.

## Backend

Supabase project ref `vdlttfzczvhmanbnllst`, region Mumbai (`ap-south-1`).

- The URL and the anon key are at the top of `app.js` in the `SUPA` object. The anon key is
  a public client key by design; it is not a secret and is fine in the repo. Do not put the
  service-role key anywhere in this repo.
- If the key is lost: Supabase dashboard, project settings, API, copy the `anon public` key
  back into `app.js`. Same for the URL.
- If the whole project is gone, make a new one in Mumbai and replace `SUPA`. You then need:
  - table `rooms` with `id`, `code`, `name`
  - table `teams` with `id`, `room_id`, `name`, `colour`
  - table `entries` with `id`, `room_id`, `team_id`, `pub_index`, `kind`, `points`,
    `photo_url`, `created_at`
  - a public storage bucket named `photos`
  - permissive policies for the anon role on all three tables and the bucket, since the app
    has no auth and rooms are protected only by their short code
- Every action is one row appended to `entries`. Nothing is updated in place, so two phones
  can never overwrite each other. The event itself is JSON in `photo_url`, prefixed
  `json:`. `teams` holds one `__log` row per room, used as the `team_id` for those rows.

## The night: stops and the count

The only place a stop is defined is the `BARS` array at the top of `app.js`:

```
Ryan's Bar · The Pitch · Poinisuk · Rooftop Bar · Fusion Bar · Stairway 61 · Roma · Ryan's Bar
```

- Eight stops. Ryan's Bar is a house, not a venue: it opens and closes the loop, scores like
  any other stop, and its entry has `choice: true` instead of a `drink` list, so its reveal
  reads "A drink of your choice".
- `const STOPS = BARS.length;` is the single value every count reads: the stop screen
  ("Stop 4 of 8"), the story frame ("STOP 4/8"), the board ("3 of 8 bars"), and the map.
  Changing the shape of the night is editing `BARS`, nothing else. Add or remove an entry
  and the counts follow.
- The map drawing uses `PTS`, one point per stop, in `viewBox="0 0 340 520"`. The last point
  repeats the first, which is what draws the closing leg of the loop. If you change the
  number of stops, `PTS` must match, and the last point must equal the first for the loop.
- Scoring: `SCORE = { bar: 2, shot: 3, hand: 1, phrase: 1, letter: 2 }`. A penalty only ever
  deducts from the offender; the team that catches them gets nothing. A revealed missing
  letter costs the team 2.
- Shot bars: `Fusion Bar` and `Roma`. A shot bar holds the team until the shot is logged or
  skipped, so the last +3 can never be walked past.
- The mystery rule: nothing about a pub is revealed before the team is at it, except the
  name of the next stop. The map labels only done, now, next.

## Done

- Room creation with a busy state, join by code, teams drawn at random, per-member unlock
  letters, the drink reveal, the selfie exit, the story frame with the 2026 banner, the
  album, penalties and witness-only points, the leaderboard, End the night.
- Both phones in a team now get the drink reveal and the beat. This was two real bugs found
  on a two-phone walk: the teammate's phone used to jump straight to the selfie prompt and
  then straight to the next stop.
- A failed action says "That didn't send. Tap to try again." and the banner itself retries by
  resending the exact event that failed. Proved by cutting `window.fetch` mid-action.
- The route, the stop screens, the board, the reveal panel, the frame and the promo all read
  the eight-stop list. The promo hero is the group photo in its own band with the title
  below it, so no face sits under the type; checked at 390x844 and 390x667.
- Bar names corrected: Stairway 61 (not 66), Fusion Bar (was Deja Vu), Rooftop Bar (was The
  Yeastern Civilization).

## Outstanding

Both are waiting on the user, not on code.

1. **Route home screen.** Researched, not built. Findings: Laitumkhrah closes around 10pm
   (The Pitch 1-10pm, Roma 10am-10pm, Roof Top Lounge 1-10pm; Poinisuk, Fusion Bar and
   Stairway 61 publish no hours). No Uber or Ola in Shillong. MeghGo is the state taxi and
   bike-taxi app (launched November 2026, may or may not find a ride). BTaxi Shillong has an
   app, city rides from about Rs 450. Police Bazar is the reliable late pickup. Do not build
   UI for this until the user asks.
2. **The promo date.** `promo.html` shows "Date to confirm" in the `WHEN` line, marked with
   an HTML comment right above it. That is the one value to fill in. Nothing else on the page
   needs editing. Do not invent a date.

Also worth knowing: the promo's link-preview description still reads "Six bars in
Laitumkhrah, one night, teams drawn at random." The hero says "Six bars, one house, one
night." Both are true; nobody has asked to change the preview text.

## Walking a room on two phones

The real flow, which is what the lads will do:

1. Phone A opens the live URL, taps Create a room, picks the team size, names the room.
2. Phone A reads the code out. Phone B opens the same URL and joins with that code.
3. Everyone names themselves. The host starts the night; teams are drawn at random.
4. At a stop, each member sees only their own letter. Type the teammates' letters to unlock.
   The screen names who it is still waiting on.
5. Unlock, both phones get the drink, one phone takes the team selfie, both phones get the
   beat and the next stop.
6. Board, Photos and Route are the tabs along the bottom.

To test without four people, seed a room over the REST API from the browser console with the
anon key, then put an identity in `localStorage["uncs-pub-crawl-2026"]` as
`{room, roomId, logTeam, me:{p,n}, view}` on each browser and open `?room=CODE`. Post events
to `entries` as `{room_id, team_id: logTeam, pub_index, kind:"round", points:0,
photo_url:"json:"+JSON.stringify(event)}`. Events used by the app: `settings`, `player`,
`start`, `unlock`, `exit`, `shot`, `shot_skip`, `reveal`, `penalty`, `bonus`, `end`, `room`,
`host`. Use two different browser profiles (or two cloud browser configs), not two tabs.

Photos: `#shotFile` accepts a File built from a canvas via `DataTransfer`, which is how the
selfie and shot steps were tested without a camera.

## Known limits

- **Old rooms carry stale stop numbers.** Stops are stored as an index into `BARS`. Every
  room created before the eight-stop change will mislabel its stops, because index 3 used to
  be one bar and is now another. Rooms are throwaway; make a fresh one after any change to
  the list. There is no migration and none is planned.
- Phones sync on a 3 second poll, not a socket. A teammate's screen can lag by up to 3
  seconds. That is deliberate: it is cheap and it survives a bad bar connection.
- No auth. Anyone with the room code can join, and the code is short on purpose.
- Penalties and points are witness-driven; there is no server-side referee.
- `tune.mp3` is muted until someone unmutes it in the room.
- The promo page is separate and is not linked from inside the app. It only exists to be
  sent to the group.
