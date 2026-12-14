# The Laitumkhrah Open

A Christmas pub crawl in Laitumkhrah, Shillong. Six pubs, one drink each, two shot
pubs, one rule per pub that you only find out when you walk in.

Live at <https://mawlong.github.io/laitumkhrah-open/>.

Static site: `index.html`, `styles.css`, `app.js`. No build step. Rooms are shared
through Supabase, so two phones can play the same night; everything else is kept in
that browser's `localStorage`, so the night lives on the phone that runs the card.

## The night

Play, three cards of how it works, then a room code. Everyone else types the code
in. Add names, draw the teams, and the map opens on the first pub. The map only ever
names the pub you are at and the one after it.

At each pub you get the drink to order and that pub's rule. The phone is a camera:
tap a label, take the picture, done. No score tapping.

- 2 points for a round photo at a pub
- 3 points for the shot challenge
- 1 point to whoever catches a rule break
- 1 point for a photo list item
- 2 points for shot of the night

The tally comes at the end of the sixth pub.

## Changing the route

Open `app.js` and edit `PUBS_SOURCE` at the top. That is the only place the route
lives: the map, the stop counter, the drink, the challenge and the rules all follow.

Each entry takes `name`, `drink` (what you see on the pub screen), `order` (what to
order), and optionally `challenge` for the shot pubs.

## Rooms

The config block at the top of `app.js` holds the Supabase URL and the public anon
key. Three tables carry a night: `rooms` (code, and the stop the room is on),
`teams`, and `entries` (one row per photo, with its label and points). Pictures go
to the public `photos` bucket. If the network is down the game keeps playing on the
phone and syncs what it can.

## Running it locally

Open `index.html` in a browser, or `python3 -m http.server` in this folder.
