# RL Companion

A viewer for the **Rocket League daily item shop**: what is for sale right now,
for how long, and at what price — without launching the game.

- **Live site:** <https://batyass.github.io/rl-companion/>

## What it does

- Shows today's shop items with prices, paints, rarities and per-item timers.
- Groups items into the shop sections of the current rotation (Featured Shop,
  Shop, Supersonic Customs, Bundles, RLCS, and the active collabs).
- Search, filter by type/paint/rarity, and save favorites in the browser.
- Installs as a progressive web app (home-screen icon, offline shell).
- There is also a native SwiftUI version in [`ios/`](ios/).

Shop data comes from the public API of [itemshop.gg](https://itemshop.gg).
The app footer links back to it, as the API terms require.

## Stack

| Layer | Tech |
| --- | --- |
| Web UI | React 18, Vite 5, plain CSS |
| 3D / effects | three.js, `@react-three/fiber`/`drei`, React Bits glass components |
| Tests | Vitest + Testing Library, jsdom |
| Server | `server.js`, a small Node HTTP server (no framework) |
| Shop data | One Python script with the standard library only |
| Optional native app | SwiftUI, Xcode project in `ios/` |

## Run it locally

You need **Node 22.12 or newer** (`server.js` loads an ES module with
`require`) and npm. No API key and no `.env` file are needed.

```bash
cd app
npm install
npm run dev
```

Open <http://127.0.0.1:5173/>. The dev server serves the shop snapshot at
`/api/shop` and refreshes it in the background when it gets old.

Production build and server:

```bash
cd app
npm install
npm run build
cd ..
node server.js          # http://127.0.0.1:4173
```

The app asks `/api/shop` first. If that fails (for example on static hosting)
it reads the bundled `shop.json` snapshot.

To fetch fresh data yourself:

```bash
python3 tools/fetch-shop/fetch-itemshop.py
```

## Environment variables

No `.env` file is used, and no key is needed for normal use. Everything is
optional:

| Variable | Used by | Default |
| --- | --- | --- |
| `PORT` | `server.js` | `4173` |
| `ITEMSHOP_API_URL` | `tools/fetch-shop/fetch-itemshop.py` | `https://itemshop.gg/api/v1/shop/rocket-league` |
| `LIVE_SHOP_URL` | `tools/fetch-shop/check-unchanged.py` | `https://batyass.github.io/rl-companion/shop.json` |

The itemshop.gg API also offers history and item lookups with a free key
(`Authorization: Bearer …`, made at <https://itemshop.gg/account#api>). This
project does not use those endpoints, so it does not need a key.

## Tests

```bash
cd app
npm test
```

Runs the Vitest suite: 36 tests in `app/src/test/` (app render, sidebar,
bottom bar, install flow, parallax, data helpers).

## Project structure

```
.
├── app/                        React + Vite web app
│   ├── public/
│   │   ├── shop.json           last-good shop snapshot (committed)
│   │   ├── rl-art/             item art for the offline demo seed
│   │   └── icons/, splash/     PWA icons and iOS launch screens
│   ├── src/
│   │   ├── App.jsx             main screen: shop, search, filters, modal
│   │   ├── data.js             demo seed + shop vocabulary helpers
│   │   ├── components/         Sidebar, BottomBar, InstallApp, ui/
│   │   ├── hooks/              useInstallPrompt, useParallax
│   │   ├── reactbits/          glass/3D visual components
│   │   ├── styles.css
│   │   └── test/               Vitest tests
│   └── vite.config.js          /api/shop middleware + PWA service worker
├── server.js                   small production server (/api/shop + static)
├── tools/fetch-shop/           data fetcher and auto-refresh
│   ├── fetch-itemshop.py       itemshop.gg API -> app/public/shop.json
│   ├── check-unchanged.py      deploy workflow helper
│   └── auto-refresh.mjs        refresh when the snapshot is stale
├── tools/deploy-pages.sh       build + publish to the gh-pages branch
├── .github/workflows/          "Daily shop deploy" workflow
├── ios/                        native SwiftUI app (Xcode project)
├── docs/                       screenshots and design notes
└── index.html, app.js, styles.css   older static version of the site
```

`index.html`, `app.js` and `styles.css` at the repo root are the first, plain
JavaScript version. `server.js` serves them only when `app/dist/` does not
exist. The maintained app is `app/`.

## How the shop data gets here

1. `tools/fetch-shop/fetch-itemshop.py` calls
   `GET https://itemshop.gg/api/v1/shop/rocket-league` (no key, 30 requests a
   minute) and maps the answer to the shape the app reads.
2. It writes `app/public/shop.json`, the same file the app and the static
   build serve. That file is committed, so a fresh clone shows today's shop
   with no network and no fetch step.
3. The write is atomic (temp file then rename). On a network error, a bad
   answer, an empty shop, or an answer much smaller than the current file, the
   script exits with code 1 and leaves the old file in place.
4. `server.js` and the Vite dev server re-run the fetcher in the background
   when the snapshot is older than 2 hours or the next rotation is due
   (`tools/fetch-shop/auto-refresh.mjs`).

**Prices.** Most items have a number in `price` (Credits). Some listings have
no number: a bundle sold item by item shows `"200–700 Credits each"`, a free
item shows `"Free"`. For those the fetcher stores `price: null` and puts the
store's text in `priceLabel`, which the app shows in place of the number.

**The fallback.** If the live fetch fails, the app keeps using the last
committed `app/public/shop.json`. In the UI it first tries `/api/shop`, then
the static `shop.json` in the built site, then the small demo seed in
`app/src/data.js`.

## GitHub Pages and the daily deploy

The public site is a static snapshot served from the `gh-pages` branch. The
workflow in `.github/workflows/deploy-shop-daily.yml` runs hourly, runs the
fetcher, and republishes only when the rotation changed
(`check-unchanged.py` compares the fresh file with the live site).

Earlier versions of the workflow used a different source (rlshop.gg) that
started answering `HTTP 403 Forbidden`. It now uses the itemshop.gg API.

## Native iOS app (optional)

`ios/RLCompanion.xcodeproj` is a SwiftUI app with its own bundled
`ios/RLCompanion/shop.json` and item art under `ios/RLCompanion/shop-img/`.
Open it in Xcode and run it on a simulator. It is not part of the web build
or of the test suite, and it does not use the web fetcher.

## Credits and licence

- **Web app, UI, iOS app, tests, server and fetcher** (everything under
  `app/`, `ios/`, `server.js`, `tools/` and `.github/`) are Yassir's own work.
- **Shop data:** comes from the public API of [itemshop.gg](https://itemshop.gg)
  (docs: <https://itemshop.gg/developers>). itemshop.gg is a fan-made site,
  not affiliated with Epic Games or Psyonix. Its API terms ask for a visible
  "Data from itemshop.gg" link wherever the data is shown; the app footer has
  it.
- **Earlier approach (removed):** the first version of this project fetched
  the shop by scraping [rlshop.gg](https://rlshop.gg), a demo site built on
  [dank/rlapi](https://github.com/dank/rlapi) — a community
  reverse-engineering of Rocket League's internal API. `dank/rlapi` is
  published under the **MIT licence**. The rlshop.gg website itself has no
  public licence I could find; its footer shows a Privacy Policy and Terms of
  Service, and copyright in the game material belongs to Epic Games.
- **What is left from that earlier approach:** no code was copied from
  rlshop.gg or rlapi, and the old scraper and its scripts were deleted from
  the tree when the data source changed (they remain in git history only).
  Two things still in the repo came from that pipeline and are kept as
  offline samples, not as live data: the demo seed in `app/src/data.js`
  (shop entries mirrored from rlshop.gg in August 2026) with its artwork in
  `app/public/rl-art/`, and the iOS app's own bundled snapshot
  (`ios/RLCompanion/shop.json` and `ios/RLCompanion/shop-img/`). The web app's
  live snapshot `app/public/shop.json` comes only from itemshop.gg.
- **Item art** is artwork from the game. Rocket League and its assets are
  the property of Psyonix / Epic Games. This project is not affiliated with
  or endorsed by them.
- **Third-party UI libraries** in `app/package.json` keep their own licences
  (React, Vite, three.js and others, all open source).
