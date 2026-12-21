# Item images

## What's here
`data/img/*.png` — **original placeholder art** for the 12 seeded items used by
the legacy root page (`app.js` at the repo root). Each image is a simple
geometric shape drawn from the item's type and rarity colour: no Rocket League
artwork is stored in this repository.

`data/src/*.svg` — the first generated SVG placeholders from
`tools/generate-item-art.py`. They are also original geometric art and are kept
as the source samples for that early script.

## How the images are made
`tools/generate-placeholder-art.mjs` draws every placeholder from item
metadata (rarity, type, paint):

```bash
node tools/generate-placeholder-art.mjs
```

The same script also rewrites `app/public/rl-art/*.webp`, the placeholders the
React web app's offline demo seed uses.

## Licence
These placeholders are part of this MIT-licensed project. Rocket League and its
assets are the property of Psyonix / Epic Games; this project is not affiliated
with or endorsed by them. Live shop images come from itemshop.gg's public CDN
at runtime and are not stored here.
