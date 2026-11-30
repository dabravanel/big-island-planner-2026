# Big Island Trip Planner

Interactive map and planner for a month on Hawaiʻi Island (Dec 4, 2026 – Jan 4, 2027): state parks, AllTrails hikes, biking routes, beaches, food, sights, things to book, events, weather and surf.

- `index.html` is the whole app (no build step).
- `api/db.js` is a Vercel function that stores the shared plan (statuses, days, notes, votes, added places, names, who's-in picks, the book-by list and packing ticks) so everyone who opens the site sees the same plan.
- The page has five sections: Today, Map, Plan (who's in), Lists (book by and packing) and Info (urgent care, pharmacy and groceries near the house).

## Deploying on Vercel

1. Import this repo. Framework Preset: **Other**. No build command.
2. In the project, open **Storage** and add **Upstash for Redis** (free plan) from the Marketplace, connected to this project. That adds the `KV_REST_API_URL` and `KV_REST_API_TOKEN` environment variables.
3. Redeploy so the function picks them up.
4. Optional: add an environment variable `TRIP_CODE`. Then anyone can view, but making changes asks for that code once per device.

Without storage connected the page still works, saving changes on each device only.
