/* Bundle price planner for saved shop snapshots (app/public/shop.json).
   Pure JS: no React, no browser APIs, so the same code runs in the UI and
   in the Vitest suite.

   Overview
   --------
   1. parsePrice / parsePriceLabel turn the store's price fields into one of:
        { kind: "fixed", amount }   a real Credits number (or "Free")
        { kind: "range", min, max } text like "200–700 Credits each"
        { kind: "unknown" }         no usable price
      Bundles with a range/unknown price are never guessed at: they are
      listed in `skippedRangeBundles` with their text.
   2. contentKey identifies an item by name + type + paint, so paint variants
      stay separate and the same key repeated inside one bundle is merged.
   3. estimateValue gives an item a Credit value from a documented estimate
      table (rarity x item type x paint). This is an estimate, not game truth.
   4. priceBundle subtracts the estimated value of owned contents from a
      numeric bundle price (never below zero).
   5. planCheapest finds the cheapest set of purchases (numeric bundles and
      individually priced items) that covers every wanted item, then converts
      the Credit total to real money with a min-cost fixed-pack table.
*/

/* ---------------------------------------------------------------- tables */

export const RARITY_VALUE = {
  common: 50,
  uncommon: 100,
  rare: 150,
  "very rare": 250,
  import: 400,
  exotic: 600,
  "black market": 1000,
  limited: 500,
  premium: 800,
  legacy: 300,
  unknown: 150,
};

export const TYPE_VALUE = {
  body: 1.6,
  decal: 1.0,
  "animated decal": 1.2,
  wheels: 1.2,
  "rocket boost": 1.1,
  "goal explosion": 1.3,
  topper: 0.8,
  "player banner": 0.6,
  "player anthem": 0.6,
  trail: 0.7,
  "paint finish": 0.7,
  "avatar border": 0.5,
  "engine audio": 0.4,
  unknown: 1.0,
};

export const PAINT_VALUE = {
  "titanium white": 1.8,
  black: 1.5,
  gold: 1.5,
  crimson: 1.25,
  "sky blue": 1.25,
  cobalt: 1.15,
  lime: 1.15,
  purple: 1.15,
  saffron: 1.15,
  pink: 1.15,
  orange: 1.05,
  "forest green": 1.05,
  grey: 0.9,
  "burnt sienna": 0.8,
};

/* Real-money Credit packs (USD list prices, in cents). Override per call
   with the `packs` option if the store's pack table changes. */
export const CREDIT_PACKS = [
  { credits: 500, usdCents: 499 },
  { credits: 1100, usdCents: 999 },
  { credits: 3000, usdCents: 2499 },
  { credits: 6500, usdCents: 4999 },
];

/* ------------------------------------------------------------- identity */

export function normalizeText(value) {
  return String(value == null ? "" : value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/* Stable key: name | type | paint. Paint variants stay separate. */
export function contentKey(content) {
  if (typeof content === "string") return content;
  const c = content || {};
  return `${normalizeText(c.name)}|${normalizeText(c.type)}|${normalizeText(c.paint)}`;
}

function toKeySet(list) {
  const set = new Set();
  for (const entry of list || []) set.add(contentKey(entry));
  return set;
}

/* ------------------------------------------------------------- pricing */

function parseNumber(text) {
  const n = Number(String(text).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/* Parse the store's price text.
   "Free"                 -> fixed 0
   "1,500" / "1,500 Credits" -> fixed 1500
   "200–700 Credits each" -> range 200..700  (en dash, em dash, hyphen, "to")
   anything else          -> unknown */
export function parsePriceLabel(label) {
  if (label == null) return { kind: "unknown", raw: "" };
  const raw = String(label).trim();
  if (!raw) return { kind: "unknown", raw: "" };
  if (/^free$/i.test(raw)) return { kind: "fixed", amount: 0, raw };

  const num = "\\d[\\d,]*(?:\\.\\d+)?";
  const range = raw.match(new RegExp(`(${num})\\s*(?:–|—|-|to)\\s*(${num})`, "i"));
  if (range) {
    let min = parseNumber(range[1]);
    let max = parseNumber(range[2]);
    if (min != null && max != null) {
      if (max < min) [min, max] = [max, min];
      return { kind: "range", min, max, raw };
    }
  }
  const single = raw.match(new RegExp(`^(${num})\\b`));
  if (single) {
    const amount = parseNumber(single[1]);
    if (amount != null) return { kind: "fixed", amount, raw };
  }
  return { kind: "unknown", raw };
}

/* A numeric price > 0 wins. Otherwise the text label decides. `price: 0`
   without a label is unknown (the store usually writes "Free" instead). */
export function parsePrice(item) {
  const amount = Number(item && item.price);
  if (Number.isFinite(amount) && amount > 0) {
    return { kind: "fixed", amount, raw: String(item.price) };
  }
  if (item && item.priceLabel != null && String(item.priceLabel).trim() !== "") {
    return parsePriceLabel(item.priceLabel);
  }
  return { kind: "unknown", raw: "" };
}

/* ---------------------------------------------------------- item value */

function baseType(type) {
  return normalizeText(type).split("·")[0].trim();
}

/* Estimated Credit value of one item, rounded to 10 Credits (min 10).
   Estimate only: based on rarity base, item-type multiplier and paint
   multiplier from the tables above. */
export function estimateValue(item) {
  const c = item || {};
  const rarity = normalizeText(c.rarity);
  const base = RARITY_VALUE[rarity] != null ? RARITY_VALUE[rarity] : RARITY_VALUE.unknown;
  const type = baseType(c.type);
  const typeMul = TYPE_VALUE[type] != null ? TYPE_VALUE[type] : TYPE_VALUE.unknown;
  const paintMul = PAINT_VALUE[normalizeText(c.paint)] != null ? PAINT_VALUE[normalizeText(c.paint)] : 1;
  return Math.max(10, Math.round((base * typeMul * paintMul) / 10) * 10);
}

/* ------------------------------------------------------------- bundles */

export function isBundle(item) {
  return !!(item && item.bundle && Array.isArray(item.contents) && item.contents.length > 0);
}

/* Bundle contents, de-duplicated by contentKey (repeated identical entries
   count once; different paints of the same item stay separate). */
export function bundleContents(bundle) {
  const seen = new Set();
  const out = [];
  for (const c of (bundle && bundle.contents) || []) {
    const key = contentKey(c);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...c, key });
  }
  return out;
}

/* Price one bundle with owned items taken into account.
   Numeric bundle: effectivePrice = max(0, basePrice - ownedValue).
   Range/unknown bundle: variable = true, effectivePrice = null, text kept. */
export function priceBundle(bundle, owned = []) {
  const ownedSet = toKeySet(owned);
  const contents = bundleContents(bundle);
  const ownedContents = contents.filter((c) => ownedSet.has(c.key));
  const missing = contents.filter((c) => !ownedSet.has(c.key));
  const ownedValue = ownedContents.reduce((sum, c) => sum + estimateValue(c), 0);
  const contentsValue = contents.reduce((sum, c) => sum + estimateValue(c), 0);
  const price = parsePrice(bundle);
  const info = {
    id: (bundle && (bundle.id || bundle.name)) || "bundle",
    name: (bundle && (bundle.name || bundle.id)) || "Bundle",
    contents,
    missing,
    ownedContents,
    contentsValue,
    ownedValue,
    price,
    priceLabel: price.raw || (bundle && bundle.priceLabel) || "",
  };
  if (price.kind === "fixed") {
    return {
      ...info,
      variable: false,
      basePrice: price.amount,
      effectivePrice: Math.max(0, price.amount - ownedValue),
    };
  }
  return { ...info, variable: true, basePrice: null, effectivePrice: null };
}

/* Convenience for a whole snapshot: all bundles priced against `owned`. */
export function summarizeBundles(snapshot, owned = []) {
  const items = Array.isArray(snapshot) ? snapshot : (snapshot && snapshot.items) || [];
  return items.filter(isBundle).map((b) => priceBundle(b, owned));
}

/* ----------------------------------------------------------- catalogue */

/* Turn a snapshot (or an item list) into what the planner needs:
   bundles (raw items), single-priced items by key, and any plain items. */
export function buildCatalogue(snapshot) {
  const items = Array.isArray(snapshot) ? snapshot : (snapshot && snapshot.items) || [];
  const bundles = [];
  const singles = new Map();
  const plain = [];
  for (const item of items) {
    if (isBundle(item)) {
      bundles.push(item);
      continue;
    }
    const price = parsePrice(item);
    const entry = { ...item, key: contentKey(item), priceInfo: price };
    plain.push(entry);
    if (price.kind === "fixed") {
      const prev = singles.get(entry.key);
      if (!prev || (prev.priceInfo.amount === 0 && price.amount > 0)) singles.set(entry.key, entry);
    }
  }
  return {
    bundles,
    singles,
    plain,
    items,
    shopDate: (snapshot && snapshot.shopDate) || null,
    generatedAt: (snapshot && snapshot.generatedAt) || null,
  };
}

/* ------------------------------------------------------------ credit packs */

/* Minimum real-money cost to reach at least `credits` Credits with fixed
   pack sizes. Exact DP over Credit totals (up to need + largest pack, so one
   extra pack is always enough to overshoot). Ties prefer fewer extra Credits. */
export function packPlan(credits, packs = CREDIT_PACKS) {
  const need = Math.max(0, Math.ceil(Number(credits) || 0));
  const bySize = new Map();
  for (const p of packs || []) {
    const size = Number(p && p.credits);
    const cost = Number(p && p.usdCents);
    if (!(size > 0) || !(cost >= 0)) continue;
    if (!bySize.has(size) || cost < bySize.get(size).usdCents) {
      bySize.set(size, { credits: size, usdCents: cost });
    }
  }
  const usable = [...bySize.values()].sort((a, b) => a.credits - b.credits);
  if (need === 0) {
    return { credits: 0, credited: 0, leftover: 0, packCostCents: 0, packs: [] };
  }
  if (usable.length === 0) {
    return { credits: need, credited: 0, leftover: 0, packCostCents: Infinity, packs: [] };
  }
  const maxSize = usable[usable.length - 1].credits;
  const limit = need + maxSize;
  const dp = new Array(limit + 1).fill(null);
  dp[0] = { cost: 0, counts: new Array(usable.length).fill(0) };
  for (let c = 1; c <= limit; c++) {
    for (let i = 0; i < usable.length; i++) {
      const p = usable[i];
      if (c < p.credits || !dp[c - p.credits]) continue;
      const prev = dp[c - p.credits];
      const cost = prev.cost + p.usdCents;
      if (!dp[c] || cost < dp[c].cost) {
        const counts = prev.counts.slice();
        counts[i] += 1;
        dp[c] = { cost, counts };
      }
    }
  }
  let best = null;
  for (let c = need; c <= limit; c++) {
    if (!dp[c]) continue;
    if (!best || dp[c].cost < best.cost || (dp[c].cost === best.cost && c < best.credited)) {
      best = { credited: c, cost: dp[c].cost, counts: dp[c].counts };
    }
  }
  if (!best) {
    return { credits: need, credited: 0, leftover: 0, packCostCents: Infinity, packs: [] };
  }
  const used = usable
    .map((p, i) => ({ size: p.credits, count: best.counts[i], usdCents: p.usdCents }))
    .filter((p) => p.count > 0);
  return {
    credits: need,
    credited: best.credited,
    leftover: best.credited - need,
    packCostCents: best.cost,
    packs: used,
  };
}

/* ------------------------------------------------------------- optimizer */

/* Find the cheapest way to get every `wanted` item.

   input   : a shop snapshot ({items:[...]}), an item array, or a catalogue
             from buildCatalogue().
   options : wanted  - content keys (strings) or objects {name,type,paint}
             owned   - same shape; owned wanted items need no purchase
             packs   - credit pack table (default CREDIT_PACKS)

   Method  : candidates = numeric-priced bundles + individually priced wanted
             items. Each candidate gets a bitmask of the still-needed wanted
             items it grants (bundles grant only the missing contents after
             the owned discount). Subset DP over masks keeps the fewest
             Credits for every covered set; the full mask gives the optimal
             set of purchases in Credits, then packPlan() turns Credits into
             packs. Because pack cost is non-decreasing in Credits, the
             fewest-Credits plan is also the cheapest real-money plan.

   Returns : feasible, purchases, creditsNeeded, packs, packCostCents,
             credited, leftover, ownedNeeded, skippedRangeBundles, missing. */
export function planCheapest(input, options = {}) {
  const { wanted = [], owned = [], packs = CREDIT_PACKS } = options || {};
  const catalogue = input && Array.isArray(input.bundles) && input.singles instanceof Map
    ? input
    : buildCatalogue(input);

  const wantedKeys = [...new Set((wanted || []).map((w) => contentKey(w)))];
  const ownedSet = toKeySet(owned);
  const ownedNeeded = wantedKeys.filter((k) => ownedSet.has(k));
  const needed = wantedKeys.filter((k) => !ownedSet.has(k));
  const bitOf = new Map(needed.map((key, i) => [key, 1 << i]));
  const k = needed.length;
  const fullMask = k === 0 ? 0 : (1 << k) - 1;

  const skippedRangeBundles = [];
  const candidates = [];

  for (const bundle of catalogue.bundles) {
    const priced = priceBundle(bundle, owned);
    let mask = 0;
    for (const c of priced.missing) {
      const bit = bitOf.get(c.key);
      if (bit) mask |= bit;
    }
    if (priced.variable) {
      skippedRangeBundles.push({
        id: priced.id,
        name: priced.name,
        priceLabel: priced.priceLabel,
        coversWanted: mask !== 0,
        contents: priced.contents.map((c) => c.key),
      });
      continue;
    }
    if (mask === 0) continue;
    candidates.push({
      type: "bundle",
      id: priced.id,
      name: priced.name,
      basePrice: priced.basePrice,
      ownedValue: priced.ownedValue,
      effectivePrice: priced.effectivePrice,
      grants: priced.missing.filter((c) => bitOf.has(c.key)).map((c) => c.key),
      mask,
    });
  }

  const missing = [];
  for (const key of needed) {
    const single = catalogue.singles.get(key);
    if (single) {
      candidates.push({
        type: "item",
        id: single.id || single.name,
        name: single.name,
        basePrice: single.priceInfo.amount,
        ownedValue: 0,
        effectivePrice: single.priceInfo.amount,
        grants: [key],
        mask: bitOf.get(key),
      });
      continue;
    }
    const bit = bitOf.get(key);
    if (!candidates.some((c) => (c.mask & bit) !== 0)) missing.push(key);
  }

  const baseResult = {
    wanted: wantedKeys,
    owned: ownedNeeded,
    needed,
    skippedRangeBundles,
  };

  if (missing.length > 0) {
    return {
      ...baseResult,
      feasible: false,
      missing,
      purchases: [],
      creditsNeeded: 0,
      packs: [],
      credited: 0,
      packCostCents: 0,
      leftover: 0,
    };
  }

  /* Subset DP: states[mask] = { credits, picks } — minimum Credits to cover
     `mask` with the candidates seen so far. Equal Credits keep fewer picks. */
  let states = new Map([[0, { credits: 0, picks: [] }]]);
  for (let ci = 0; ci < candidates.length; ci++) {
    const cand = candidates[ci];
    const next = new Map(states);
    for (const [mask, state] of states) {
      const newMask = mask | cand.mask;
      if (newMask === mask) continue;
      const credits = state.credits + cand.effectivePrice;
      const picks = [...state.picks, ci];
      const prev = next.get(newMask);
      if (
        !prev ||
        credits < prev.credits ||
        (credits === prev.credits && picks.length < prev.picks.length)
      ) {
        next.set(newMask, { credits, picks });
      }
    }
    states = next;
  }

  const best = states.get(fullMask) || { credits: 0, picks: [] };
  const purchases = best.picks.map((i) => {
    const c = candidates[i];
    return {
      type: c.type,
      id: c.id,
      name: c.name,
      basePrice: c.basePrice,
      ownedValue: c.ownedValue,
      effectivePrice: c.effectivePrice,
      grants: c.grants,
    };
  });
  const packResult = packPlan(best.credits, packs);
  return {
    ...baseResult,
    feasible: true,
    purchases,
    creditsNeeded: best.credits,
    packs: packResult.packs,
    credited: packResult.credited,
    packCostCents: packResult.packCostCents,
    leftover: packResult.leftover,
  };
}
