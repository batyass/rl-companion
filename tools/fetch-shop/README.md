# fetch-shop — the shop data fetcher

All files here are standard-library Python (no pip install, no API key).

| File | What it does |
| --- | --- |
| `fetch-itemshop.py` | Calls `GET https://itemshop.gg/api/v1/shop/rocket-league` and writes `app/public/shop.json` in the shape the app reads. |
| `check-unchanged.py` | Compares the fresh `app/public/shop.json` with the live Pages site and sets `changed=true\|false` (workflow only). |
| `auto-refresh.mjs` | Loaded by `server.js` and `app/vite.config.js`. Re-runs the fetcher in the background when the snapshot is older than 2 hours or the next rotation is due. |

## Run it

```bash
python3 tools/fetch-shop/fetch-itemshop.py
```

Output: `app/public/shop.json` (78 items on 2026-12-14). Exit code is 1 on any
fetch or parse error, and the existing file is left untouched. The write is
atomic (temp file + rename), and the script refuses to replace a file with a
much smaller or older answer.

## API notes

- Endpoint: `https://itemshop.gg/api/v1/shop/rocket-league` (docs:
  <https://itemshop.gg/developers>). No key for today's shop. Limit: 30
  requests a minute per address; on `429` the script waits for `Retry-After`.
- The script sends a `User-Agent` that names this project, as the API asks.
- `meta.attribution` ("Data from itemshop.gg", link to the Rocket League page
  on itemshop.gg) is copied into the snapshot and shown in the app footer, as
  the API terms require.
- Fields that can be null are handled: `price.amount` null with `price.label`
  text (for example "200–700 Credits each" or "Free") becomes `price: null` +
  `priceLabel`; a section with `upcoming: true` is skipped; `contents` entries
  become the bundle's `contents` list.

## Field mapping

| itemshop.gg | app `shop.json` |
| --- | --- |
| section `title` | `shop` / `category` slug (`featured`, `shop`, `supersonic`, `bundles`, `rlcs`, or the slugified title for a collab) |
| `item.itemKey` / `id` | `id` (`itemshop-<slug>-<key>`, de-duplicated) |
| `name`, `type`, `paint.name` | same names |
| `rarity.name` | `rarity` (`Unknown` when the API sends null) |
| `price.amount` > 0 | `price` (number, Credits) |
| `price.label` (amount null) | `priceLabel` |
| `images.card` (or `render`) | `image` (remote URL on itemshop.gg's CDN) |
| `availability.until` (or section `endsAt`) | `endDate` (unix seconds) |
| `contents[]` (non-empty) | `bundle: true` + `contents[]` |

The old rlshop.gg scraper (Go + Python) was removed when the data source
changed; it remains in git history. See the repo README for credits.

## Serving

- Dev: `app/vite.config.js` serves `app/public/shop.json` at `/api/shop`.
- Production: `server.js` does the same and serves `app/dist`.
- Static build (GitHub Pages): the app reads `shop.json` from the built site
  (`app/public/` is copied into `dist/` by Vite).
