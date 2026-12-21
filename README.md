**Live:** https://daftar.maracana-coffee.workers.dev/

# دفتر · Daftar — recipe notebook demo

A small recipe notebook. Each recipe card shows the cuisine, the time it takes, the ingredients and
how many times it has been cooked. You add a recipe, mark one as cooked, filter by cuisine, and
delete one — and every change is written to a database on the server, so it is still there after a
reload.

**This is a demo.** The seeded recipes are made up, there is no login, and nothing personal is
collected or stored: no phone numbers, no emails, no user accounts.

- Screenshot: [screenshot.png](screenshot.png)
- Demo video: [demo.mp4](demo.mp4)
- Live demo: https://daftar.maracana-coffee.workers.dev/

![Daftar recipe notebook](screenshot.png)

## What it does

- Grid of recipe cards: title, cuisine tag, minutes, servings, ingredients, and a cooked counter.
- Add a recipe from a slide-over form; the API validates the fields and rejects bad input with `400`.
- "طبختها" (cooked it) increments a counter in the database, and the stats strip recomputes
  total recipes, total cooks, average minutes and the most-cooked dish.
- Filter chips by cuisine, each with its own count.
- Delete a recipe.
- Arabic right-to-left interface, with a fixed demo tag so it never looks like a real product page.

## API

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/api/recipes?cuisine=` | Recipes (optionally filtered) plus the stats block |
| `POST` | `/api/recipes` | Add a recipe: `{ title, cuisine, minutes, servings, ingredients, steps }` |
| `POST` | `/api/recipes/:id/cook` | Increment the cooked counter |
| `DELETE` | `/api/recipes/:id` | Delete a recipe |

## How it is built

- **One Cloudflare Worker module** (`worker.js`) serves the JSON API and the HTML page. No build
  step, no bundler.
- The page is plain **HTML + CSS + JavaScript** — no framework, no dependencies, one `<script>` tag.
- **Cloudflare D1** (SQLite) stores the recipes. One table, one index.

```
recipes
  id          integer primary key
  title       text
  cuisine     text     -- مصري / شامي / خليجي / إيطالي / هندي
  minutes     integer
  servings    integer
  ingredients text     -- one ingredient per line
  steps       text
  cooked      integer  -- default 0
  created_at  text     -- default datetime('now')
```

## Run it locally

```bash
npm install
npx wrangler d1 execute daftar --local --file=schema.sql
npx wrangler dev
```

`wrangler dev` serves the app on `http://localhost:8787` with a local D1 database. `schema.sql`
also seeds seven fictional recipes so the page has something to show.

## Deploy it

```bash
npx wrangler d1 create daftar          # put the returned id in wrangler.toml
npx wrangler d1 execute daftar --remote --file=schema.sql
npx wrangler deploy
```

## Notes

- Personal side project, built to try D1 and Workers as a full back end without a server to manage.
  No client or company work is involved.
- Every recipe in the seed data is invented for the demo.
