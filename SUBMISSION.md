# Sample project: RL Companion

> Paste the text below into the Labelbox task.

---

**RL Companion** (`https://github.com/batyass/rl-companion`, live demo at
<https://batyass.github.io/rl-companion/>) is a web app that shows the current
Rocket League daily item shop: every item in today's rotation, its price,
paint, rarity and countdown timer, grouped into the game's own shop sections
(Featured Shop, Shop, Supersonic Customs, Bundles, RLCS and the active
collabs). It has search, type/paint/rarity filters, favorites saved in the
browser, a bundle view that expands the items inside each bundle, and an
installable progressive web app build. A small Node server adds a `/api/shop`
endpoint and refreshes the shop data in the background when a rotation is due.
There is also a native SwiftUI version in `ios/`.

**Stack:** React 18 + Vite 5, plain CSS, three.js / React Bits for the glass
effects, Vitest + Testing Library (36 tests), one dependency-free Python 3
script for the data fetch, GitHub Actions for the daily Pages deploy, SwiftUI
for the iOS app.

**Run it in 3 commands** (needs Node 22.12 or newer):

```bash
cd app && npm install && npm run dev
```

Then open <http://127.0.0.1:5173/>. Tests: `cd app && npm test`. Production
build: `cd app && npm run build`, then `node server.js` from the repo root.
Fresh shop data: `python3 tools/fetch-shop/fetch-itemshop.py`.

**Where to look first:**

1. `README.md` — what it is, how it runs, project layout, data flow.
2. `tools/fetch-shop/fetch-itemshop.py` — the fetcher: it calls the
   itemshop.gg API, maps the fields to the app's shape, and writes
   `app/public/shop.json` atomically (it never overwrites good data with a
   failed or incomplete answer).
3. `app/src/App.jsx` (the shop page and item modal) and `app/src/data.js`
   (shop sections, rarity and price helpers).
4. `.github/workflows/deploy-shop-daily.yml` and `tools/deploy-pages.sh` —
   the hourly fetch-and-deploy pipeline.

Shop data comes from the public API of itemshop.gg
(<https://itemshop.gg/api/v1/shop/rocket-league>, no key needed), and the app
footer links back to it as its terms require. A last-good snapshot
(`app/public/shop.json`) is committed, so a clean clone shows today's shop
with no network. The code is my own work; the shop data, the game art, and
the open-source libraries listed in `app/package.json` are not. The README's
"Credits and licence" section says exactly what came from where.
