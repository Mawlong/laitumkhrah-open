# The Uncs Pub Crawl 2026

A one-night Christmas pub crawl game for six bars. Static site, no build step.
Room state lives in Supabase (`rooms`, `teams`, `entries` as an append-only event
log) and pictures go to the public `photos` bucket.

Open `index.html`, or the live page. Create a room, share the five-letter code.
