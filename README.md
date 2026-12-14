# The Laitumkhrah Open

A Christmas pub crawl in eight holes, played on one phone.

Live at <https://mawlong.github.io/laitumkhrah-open/>.

Static site: `index.html`, `styles.css`, `app.js`. No build step, no backend, no accounts.
Every score, player and team is kept in that browser's `localStorage`, so the night
lives on the phone that runs the card.

## Changing the route

Open `app.js` and edit the `COURSE` array at the top. That is the only place the
route lives. Reorder the lines, add a stop, delete one, and the map, the hole
counter, the scoring rows and the scorecard all follow.

Each entry takes:

- `name` — what the stop is called
- `tag` — the small line under the name on the map
- `challenge` — a key from the `CHALLENGES` table just below, which holds the
  challenge wording and what wins the hole
- `tbc` — optional; prints a "name to come" note

The Pitch keeps `bottlecap`, since the challenge is named for it.

## Scoring

4 points for the hole winner, 3 for second, 1 for any team that played, 0 for
sitting it out. Highest total wins. Each team gets one mulligan for the night:
burn it on a hole and the better of the two scores stands.

## Running it locally

Open `index.html` in a browser, or `python3 -m http.server` in this folder.
