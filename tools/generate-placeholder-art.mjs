#!/usr/bin/env node
/* Generate original placeholder item art (geometric shapes only) for the
   offline demo seed and the legacy root page. No game artwork is downloaded
   or copied: every image is drawn from scratch from the item's rarity, type
   and paint metadata.

   Output:
     app/public/rl-art/<name>.webp  (same filenames the app already uses)
     data/img/<name>.png            (same filenames the old root app.js uses)

   Run from the repo root:  node tools/generate-placeholder-art.mjs            */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { demoItems } from "../app/src/data.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "app", "package.json"));
const sharp = require("sharp");

const RARITY_COLORS = {
  common: "#b0b0b0", uncommon: "#5ea4c9", rare: "#4b8cd7",
  "very rare": "#8a5bd6", import: "#e34c3c", exotic: "#d29b3a",
  "black market": "#c23a2b", limited: "#3ac9c5", premium: "#b6c1ff",
  legacy: "#c6a97b",
};
const PAINT_COLORS = {
  "titanium white": "#f5f5f5", black: "#2a2a2a", gold: "#e7b53c",
  crimson: "#e5484d", "sky blue": "#58b6ff", cobalt: "#3e63f2", lime: "#9ddb3a",
  purple: "#9b5de5", saffron: "#f2c14e", pink: "#ff7ac8", orange: "#ff8a3d",
  "burnt sienna": "#a65f3c", grey: "#9a9a9a", "forest green": "#2f9e5b",
};

const SHAPES = {
  "rocket boost": (c) => `
    <path d="M128 34 C150 78 196 92 214 128 C188 120 172 128 166 156 C154 134 132 124 128 88 C124 124 102 134 90 156 C84 128 68 120 42 128 C60 92 106 78 128 34 Z" fill="${c}" opacity=".95"/>
    <circle cx="128" cy="176" r="34" fill="${c}" opacity=".85"/>
    <circle cx="128" cy="176" r="16" fill="#fff" opacity=".35"/>`,
  "decal": (c) => `
    <path d="M46 58 L212 196 L158 62 L46 172 Z" fill="${c}" opacity=".92"/>
    <path d="M46 58 L212 196 M158 62 L46 172" stroke="#fff" stroke-width="8" stroke-opacity=".3" fill="none"/>`,
  "wheels": (c) => `
    <circle cx="128" cy="128" r="82" fill="none" stroke="${c}" stroke-width="20"/>
    <circle cx="128" cy="128" r="40" fill="none" stroke="${c}" stroke-width="14"/>
    <circle cx="128" cy="128" r="12" fill="${c}"/>
    <g stroke="#fff" stroke-width="8" stroke-opacity=".3">
      <line x1="128" y1="30" x2="128" y2="62"/><line x1="226" y1="128" x2="194" y2="128"/>
      <line x1="128" y1="226" x2="128" y2="194"/><line x1="30" y1="128" x2="62" y2="128"/>
    </g>`,
  "goal explosion": (c) => `
    <g stroke="${c}" stroke-width="14" stroke-linecap="round">
      <line x1="128" y1="34" x2="128" y2="86"/><line x1="128" y1="170" x2="128" y2="222"/>
      <line x1="34" y1="128" x2="86" y2="128"/><line x1="170" y1="128" x2="222" y2="128"/>
      <line x1="62" y1="62" x2="98" y2="98"/><line x1="158" y1="158" x2="194" y2="194"/>
      <line x1="194" y1="62" x2="158" y2="98"/><line x1="98" y1="158" x2="62" y2="194"/>
    </g>
    <circle cx="128" cy="128" r="26" fill="${c}"/>`,
  "trail": (c) => `
    <path d="M28 164 Q104 72 228 140" stroke="${c}" stroke-width="26" fill="none" stroke-linecap="round"/>
    <path d="M28 164 Q104 72 228 140" stroke="#fff" stroke-width="8" stroke-opacity=".3" fill="none" stroke-linecap="round"/>
    <circle cx="228" cy="140" r="22" fill="${c}"/>`,
  "topper": (c) => `
    <path d="M128 40 C178 40 194 96 202 146 L54 146 C62 96 78 40 128 40 Z" fill="${c}"/>
    <ellipse cx="128" cy="158" rx="76" ry="16" fill="${c}" opacity=".8"/>
    <path d="M128 40 C112 76 104 112 98 146 M128 40 C144 76 152 112 158 146" stroke="#fff" stroke-width="7" stroke-opacity=".3" fill="none"/>`,
  "player banner": (c) => `
    <path d="M48 66 L128 40 L208 66 L208 190 L128 160 L48 190 Z" fill="${c}" opacity=".9"/>
    <path d="M48 66 L128 40 L208 66 M128 40 L128 160" stroke="#fff" stroke-width="8" stroke-opacity=".3" fill="none"/>`,
  "player anthem": (c) => `
    <g fill="${c}"><ellipse cx="86" cy="176" rx="26" ry="20"/><ellipse cx="176" cy="150" rx="26" ry="20"/>
      <rect x="102" y="64" width="14" height="112"/><rect x="192" y="42" width="14" height="108"/>
      <path d="M102 64 L206 42 L206 74 L102 96 Z"/></g>`,
  "paint finish": (c) => `
    <path d="M128 38 C176 92 200 122 200 156 A72 72 0 0 1 56 156 C56 122 80 92 128 38 Z" fill="${c}" opacity=".9"/>
    <path d="M128 82 C154 116 164 134 164 152 A36 36 0 0 1 92 152 C92 134 102 116 128 82 Z" fill="#fff" opacity=".3"/>`,
  "avatar border": (c) => `
    <rect x="46" y="46" width="164" height="164" rx="26" fill="none" stroke="${c}" stroke-width="18"/>
    <rect x="86" y="86" width="84" height="84" rx="16" fill="${c}" opacity=".45"/>`,
  "engine audio": (c) => `
    <g stroke="${c}" stroke-width="18" stroke-linecap="round">
      <line x1="64" y1="128" x2="64" y2="128"/><line x1="96" y1="100" x2="96" y2="156"/>
      <line x1="128" y1="72" x2="128" y2="184"/><line x1="160" y1="96" x2="160" y2="160"/>
      <line x1="192" y1="112" x2="192" y2="144"/>
    </g>`,
  "body": (c) => `
    <path d="M36 154 L58 110 L104 98 L150 72 L196 86 L214 112 L230 122 L230 154 L206 154 A26 26 0 0 0 154 154 L102 154 A26 26 0 0 0 50 154 Z" fill="${c}" opacity=".92"/>
    <circle cx="76" cy="158" r="22" fill="#0d1120" stroke="${c}" stroke-width="8"/>
    <circle cx="180" cy="158" r="22" fill="#0d1120" stroke="${c}" stroke-width="8"/>
    <path d="M112 104 L146 86 L176 96 L120 112 Z" fill="#fff" opacity=".28"/>`,
};
const FALLBACK = (c) => `
  <path d="M128 42 L214 128 L128 214 L42 128 Z" fill="${c}" opacity=".92"/>
  <path d="M128 42 L128 214 M42 128 L214 128" stroke="#fff" stroke-width="8" stroke-opacity=".3" fill="none"/>`;

function baseType(type) {
  return String(type || "").toLowerCase().split("·")[0].trim();
}

function artSvg({ rarity, type, paint }) {
  const rarityKey = String(rarity || "").toLowerCase();
  const typeKey = baseType(type);
  const color = RARITY_COLORS[rarityKey] || "#7f8aa3";
  const shape = SHAPES[typeKey] || SHAPES[typeKey.includes("decal") ? "decal" : ""] || FALLBACK;
  const paintColor = paint ? PAINT_COLORS[String(paint).toLowerCase()] : null;
  const chip = paintColor
    ? `<circle cx="204" cy="204" r="26" fill="#0d1120" opacity=".85"/>
       <circle cx="204" cy="204" r="17" fill="${paintColor}" stroke="#fff" stroke-opacity=".45" stroke-width="4"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <defs>
    <radialGradient id="g" cx="50%" cy="42%" r="72%">
      <stop offset="0%" stop-color="${color}" stop-opacity=".55"/>
      <stop offset="55%" stop-color="#141a2b" stop-opacity=".96"/>
      <stop offset="100%" stop-color="#0d1120"/>
    </radialGradient>
  </defs>
  <rect width="256" height="256" fill="url(#g)"/>
  <g transform="rotate(-8 128 128)">${shape(color)}</g>
  <rect x="6" y="6" width="244" height="244" rx="18" fill="none" stroke="${color}" stroke-opacity=".55" stroke-width="4"/>
  ${chip}
</svg>`;
}

/* Original credits-coin icon: a ring, an abstract hexagon and a C-shaped arc.
   Replaces the old game credits icon. */
function creditsSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <linearGradient id="c" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFB347"/><stop offset="100%" stop-color="#F85A1B"/>
    </linearGradient>
  </defs>
  <circle cx="64" cy="64" r="58" fill="url(#c)"/>
  <circle cx="64" cy="64" r="48" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="5"/>
  <path d="M80 42 A28 28 0 1 0 80 86" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round"/>
</svg>`;
}

function metaFromSeed() {
  const meta = new Map();
  for (const item of demoItems) {
    const add = (img, m) => {
      if (typeof img !== "string" || !img.startsWith("rl-art/")) return;
      const name = img.slice("rl-art/".length);
      if (!meta.has(name)) meta.set(name, m);
    };
    add(item.image, { rarity: item.rarity, type: item.type, paint: item.paint || null });
    for (const c of item.contents || []) {
      add(c.image, { rarity: item.rarity, type: c.type, paint: c.paint || null });
    }
  }
  return meta;
}

const LEGACY_ART = {
  "purple-sparkles": ["Rare", "Rocket Boost"],
  "draco-multichrome": ["Black Market", "Decal"],
  "heavy-metal": ["Import", "Decal"],
  "oem-infinite": ["Exotic", "Wheels"],
  "fslb-flare": ["Import", "Wheels"],
  "cold-front": ["Black Market", "Goal Explosion"],
  "prism-schism": ["Black Market", "Goal Explosion"],
  "lightning-gilded": ["Import", "Trail"],
  "octane-vertebrate": ["Import", "Decal"],
  "sunset-1986": ["Rare", "Player Banner"],
  "neo-thermal": ["Import", "Rocket Boost"],
  "halo-purple": ["Rare", "Topper"],
};

async function main() {
  const meta = metaFromSeed();
  const artDir = path.join(ROOT, "app", "public", "rl-art");
  const files = fs.readdirSync(artDir).filter((f) => f.endsWith(".webp"));
  let made = 0;
  for (const file of files) {
    let svg;
    if (file === "credits.webp") {
      svg = creditsSvg();
    } else {
      const m = meta.get(file) || { rarity: "Uncommon", type: "Decal", paint: null };
      svg = artSvg(m);
    }
    await sharp(Buffer.from(svg)).webp({ quality: 82 }).toFile(path.join(artDir, file));
    made++;
  }
  console.log(`placeholders: ${made} WebP files in app/public/rl-art`);

  const legacyDir = path.join(ROOT, "data", "img");
  fs.mkdirSync(legacyDir, { recursive: true });
  for (const [id, [rarity, type]] of Object.entries(LEGACY_ART)) {
    const svg = artSvg({ rarity, type, paint: null });
    await sharp(Buffer.from(svg)).png().toFile(path.join(legacyDir, `${id}.png`));
  }
  console.log(`placeholders: ${Object.keys(LEGACY_ART).length} PNG files in data/img`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
