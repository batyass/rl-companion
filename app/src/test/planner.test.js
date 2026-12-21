import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  CREDIT_PACKS,
  RARITY_VALUE,
  TYPE_VALUE,
  PAINT_VALUE,
  parsePrice,
  parsePriceLabel,
  contentKey,
  bundleContents,
  estimateValue,
  priceBundle,
  summarizeBundles,
  buildCatalogue,
  packPlan,
  planCheapest,
} from "../planner.js";

const SNAPSHOT_PATH = path.resolve(process.cwd(), "public/shop.json");
const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8"));

/* ------------------------------------------------------------ helpers */

const item = (name, type = "Decal", paint = null, rarity = "Import") => ({
  name,
  type,
  paint,
  rarity,
});

const bundleItem = (id, name, price, contents, extra = {}) => ({
  id,
  name,
  type: `${contents.length} items`,
  rarity: "Exotic",
  price,
  bundle: true,
  contents,
  ...extra,
});

/* Independent brute-force pack cost: try every count of every pack up to
   one pack more than the target, take the cheapest total that reaches it. */
function brutePackCost(credits, packs) {
  if (credits <= 0) return 0;
  let best = Infinity;
  const maxSize = Math.max(...packs.map((p) => p.credits));
  const limit = credits + maxSize;
  const walk = (index, credited, cost) => {
    if (cost >= best) return;
    if (index === packs.length) {
      if (credited >= credits) best = cost;
      return;
    }
    const p = packs[index];
    const maxCount = Math.ceil(limit / p.credits);
    for (let n = 0; n <= maxCount; n++) {
      walk(index + 1, credited + n * p.credits, cost + n * p.usdCents);
    }
  };
  walk(0, 0, 0);
  return best;
}

/* Independent brute-force planner: enumerate every subset of candidates.
   Shares only the documented value/price helpers, not the optimizer. */
function brutePlan(snap, { wanted, owned = [], packs = CREDIT_PACKS }) {
  const items = Array.isArray(snap) ? snap : snap.items;
  const ownedSet = new Set(owned.map((o) => contentKey(o)));
  const wantedKeys = [...new Set(wanted.map((w) => contentKey(w)))];
  const needed = wantedKeys.filter((k) => !ownedSet.has(k));
  const candidates = [];
  for (const it of items) {
    if (!it.bundle || !Array.isArray(it.contents) || it.contents.length === 0) continue;
    const price = parsePrice(it);
    if (price.kind !== "fixed") continue;
    const seen = new Set();
    const missing = [];
    for (const c of it.contents) {
      const k = contentKey(c);
      if (seen.has(k)) continue;
      seen.add(k);
      if (!ownedSet.has(k)) missing.push({ key: k, value: estimateValue(c) });
    }
    const unique = new Map();
    for (const c of it.contents) {
      const k = contentKey(c);
      if (!unique.has(k)) unique.set(k, c);
    }
    const ownedVal = [...unique.entries()]
      .filter(([k]) => ownedSet.has(k))
      .reduce((s, [, c]) => s + estimateValue(c), 0);
    const granted = missing.map((m) => m.key).filter((k) => needed.includes(k));
    if (granted.length === 0) continue;
    candidates.push({ type: "bundle", price: Math.max(0, price.amount - ownedVal), granted });
  }
  for (const k of needed) {
    const single = items.find(
      (it) => !(it.bundle && it.contents && it.contents.length) && contentKey(it) === k && parsePrice(it).kind === "fixed" && parsePrice(it).amount > 0
    );
    if (single) candidates.push({ type: "item", price: parsePrice(single).amount, granted: [k] });
  }
  let bestCredits = Infinity;
  const m = candidates.length;
  for (let mask = 0; mask < (1 << m); mask++) {
    const covered = new Set();
    let credits = 0;
    for (let i = 0; i < m; i++) {
      if (mask & (1 << i)) {
        credits += candidates[i].price;
        for (const k of candidates[i].granted) covered.add(k);
      }
    }
    if (credits >= bestCredits) continue;
    const ok = needed.every((k) => covered.has(k));
    if (ok) bestCredits = credits;
  }
  if (!Number.isFinite(bestCredits)) {
    const missing = needed.filter((k) => !candidates.some((c) => c.granted.includes(k)));
    return { feasible: false, missing: missing.sort() };
  }
  return { feasible: true, creditsNeeded: bestCredits, packCostCents: brutePackCost(bestCredits, packs) };
}

/* Small deterministic PRNG (mulberry32) so random cases are repeatable. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ============================================================== tests */

describe("planner: price parsing", () => {
  it("parses the store's range text with en dash, em dash, hyphen and 'to'", () => {
    expect(parsePriceLabel("200–700 Credits each")).toEqual({
      kind: "range",
      min: 200,
      max: 700,
      raw: "200–700 Credits each",
    });
    expect(parsePriceLabel("200—700 Credits each")).toMatchObject({ kind: "range", min: 200, max: 700 });
    expect(parsePriceLabel("200 - 700 Credits each")).toMatchObject({ kind: "range", min: 200, max: 700 });
    expect(parsePriceLabel("1,000 to 2,500 Credits")).toMatchObject({ kind: "range", min: 1000, max: 2500 });
    expect(parsePriceLabel("700–200 Credits")).toMatchObject({ kind: "range", min: 200, max: 700 });
  });

  it("parses Free and plain number text as fixed prices", () => {
    expect(parsePriceLabel("Free")).toMatchObject({ kind: "fixed", amount: 0 });
    expect(parsePriceLabel("free")).toMatchObject({ kind: "fixed", amount: 0 });
    expect(parsePriceLabel("1,500 Credits")).toMatchObject({ kind: "fixed", amount: 1500 });
    expect(parsePriceLabel("800")).toMatchObject({ kind: "fixed", amount: 800 });
  });

  it("returns unknown for text with no usable number", () => {
    expect(parsePriceLabel("")).toEqual({ kind: "unknown", raw: "" });
    expect(parsePriceLabel(null)).toEqual({ kind: "unknown", raw: "" });
    expect(parsePriceLabel("see store")).toEqual({ kind: "unknown", raw: "see store" });
  });

  it("prefers a numeric price over the label and handles missing prices", () => {
    expect(parsePrice({ price: 2700, priceLabel: "200–700 Credits each" })).toMatchObject({ kind: "fixed", amount: 2700 });
    expect(parsePrice({ price: null, priceLabel: "200–700 Credits each" })).toMatchObject({ kind: "range", min: 200, max: 700 });
    expect(parsePrice({ price: null, priceLabel: "Free" })).toMatchObject({ kind: "fixed", amount: 0 });
    expect(parsePrice({ price: null })).toMatchObject({ kind: "unknown" });
    expect(parsePrice({ price: 0 })).toMatchObject({ kind: "unknown" });
  });
});

describe("planner: item identity and values", () => {
  it("builds content keys from name, type and paint (normalised)", () => {
    expect(contentKey(item("Fennec", "Body", null))).toBe("fennec|body|");
    expect(contentKey(item("  Fennec  ", "Body", "  "))).toBe("fennec|body|");
    expect(contentKey(item("Fennec", "Body", "Pink"))).not.toBe(contentKey(item("Fennec", "Body", "Cobalt")));
    expect(contentKey({ name: "Fennec", type: "body", paint: null })).toBe(contentKey(item("FENNEC", "BODY")));
  });

  it("keeps paint variants apart and merges repeated identical entries inside a bundle", () => {
    const wheel = item("McLaren 765LT", "Wheels", "Crimson");
    const wheel2 = item("McLaren 765LT", "Wheels", "Lime");
    const b = bundleItem("b", "MCLAREN", 2800, [wheel, wheel2, { ...wheel }, item("McLaren 765LT", "Body")]);
    const contents = bundleContents(b);
    expect(contents).toHaveLength(3);
    expect(new Set(contents.map((c) => c.key)).size).toBe(3);
  });

  it("estimates value from rarity, item type and paint; paint and rarity raise it", () => {
    const plain = item("X", "Wheels", null, "Import");
    const white = item("X", "Wheels", "Titanium White", "Import");
    const exotic = item("X", "Wheels", null, "Exotic");
    const topper = item("X", "Topper", null, "Import");
    expect(estimateValue(plain)).toBe(Math.round((RARITY_VALUE.import * TYPE_VALUE.wheels) / 10) * 10);
    expect(estimateValue(white)).toBeGreaterThan(estimateValue(plain));
    expect(estimateValue(exotic)).toBeGreaterThan(estimateValue(plain));
    expect(estimateValue(topper)).toBeLessThan(estimateValue(plain));
    expect(estimateValue(item("X", "Wheels", "Black", "Import"))).toBeGreaterThan(estimateValue(plain));
    expect(estimateValue({})).toBeGreaterThan(0);
    // type suffix after the middle dot uses the base type multiplier
    expect(estimateValue(item("X", "Decal · Octane", null, "Import"))).toBe(
      estimateValue(item("X", "Decal", null, "Import"))
    );
    expect(PAINT_VALUE["titanium white"]).toBeGreaterThan(1);
  });

  it("applies owned value to numeric bundle prices, floors at zero, and never guesses range bundles", () => {
    const b = bundleItem("bundle-1", "TEST BUNDLE", 1000, [
      item("Fennec", "Body", null, "Exotic"),
      item("Wheels A", "Wheels", "Crimson", "Import"),
      item("Wheels A", "Wheels", "Crimson", "Import"),
    ]);
    const none = priceBundle(b, []);
    expect(none.variable).toBe(false);
    expect(none.basePrice).toBe(1000);
    expect(none.effectivePrice).toBe(1000);
    expect(none.ownedValue).toBe(0);
    expect(none.contents).toHaveLength(2);
    expect(none.missing).toHaveLength(2);

    const oneOwned = priceBundle(b, [item("Fennec", "Body", null, "Exotic")]);
    expect(oneOwned.ownedValue).toBe(estimateValue(item("Fennec", "Body", null, "Exotic")));
    expect(oneOwned.effectivePrice).toBe(1000 - oneOwned.ownedValue);
    expect(oneOwned.missing.map((c) => c.name)).toEqual(["Wheels A"]);
    // a repeated owned entry is only discounted once
    const dupOwned = priceBundle(b, [item("Wheels A", "Wheels", "Crimson", "Import"), item("Wheels A", "Wheels", "Crimson", "Import")]);
    expect(dupOwned.ownedValue).toBe(estimateValue(item("Wheels A", "Wheels", "Crimson", "Import")));

    const allOwned = priceBundle(b, b.contents);
    expect(allOwned.effectivePrice).toBe(0);
    expect(allOwned.missing).toHaveLength(0);

    const cheap = bundleItem("bundle-2", "CHEAP", 100, [item("Fennec", "Body", null, "Exotic")]);
    expect(priceBundle(cheap, [item("Fennec", "Body", null, "Exotic")]).effectivePrice).toBe(0);

    const range = bundleItem("bundle-3", "RLCS", null, [item("NRG Decal", "Decal", null, "Exotic")], {
      priceLabel: "200–700 Credits each",
    });
    const pricedRange = priceBundle(range, [item("NRG Decal", "Decal", null, "Exotic")]);
    expect(pricedRange.variable).toBe(true);
    expect(pricedRange.effectivePrice).toBeNull();
    expect(pricedRange.basePrice).toBeNull();
    expect(pricedRange.priceLabel).toBe("200–700 Credits each");
  });
});

describe("planner: credit packs", () => {
  it("handles zero, small, and exact totals", () => {
    expect(packPlan(0, CREDIT_PACKS)).toMatchObject({ credited: 0, leftover: 0, packCostCents: 0, packs: [] });
    expect(packPlan(400, CREDIT_PACKS)).toMatchObject({ credited: 500, leftover: 100, packCostCents: 499 });
    expect(packPlan(500, CREDIT_PACKS).packs).toEqual([{ size: 500, count: 1, usdCents: 499 }]);
    // 1500 Credits: three 500 packs (1497) beat one 3000 pack (2499).
    expect(packPlan(1500, CREDIT_PACKS)).toMatchObject({ credited: 1500, leftover: 0, packCostCents: 1497 });
    expect(packPlan(1500, CREDIT_PACKS).packs).toEqual([{ size: 500, count: 3, usdCents: 499 }]);
    // A discounted big pack is used when it is the cheaper way to reach the total.
    const discounted = [
      { credits: 500, usdCents: 499 },
      { credits: 3000, usdCents: 1999 },
    ];
    expect(packPlan(2600, discounted).packs).toEqual([{ size: 3000, count: 1, usdCents: 1999 }]);
    expect(packPlan(2600, discounted)).toMatchObject({ packCostCents: 1999, credited: 3000, leftover: 400 });
  });

  it("picks the cheaper pack mix when two mixes reach the same total", () => {
    // 1000 Credits: two 500 packs (998) beat one 1100 pack (999).
    const p = packPlan(1000, CREDIT_PACKS);
    expect(p.packCostCents).toBe(998);
    expect(p.credited).toBe(1000);
    expect(p.leftover).toBe(0);
  });

  it("matches brute force on many targets and on an irregular pack table", () => {
    const irregular = [
      { credits: 100, usdCents: 90 },
      { credits: 600, usdCents: 500 },
      { credits: 1300, usdCents: 1000 },
    ];
    for (const packs of [CREDIT_PACKS, irregular]) {
      for (let target = 1; target <= 3200; target += 137) {
        const fast = packPlan(target, packs);
        expect(fast.packCostCents).toBe(brutePackCost(target, packs));
        expect(fast.credited).toBeGreaterThanOrEqual(target);
        expect(fast.leftover).toBe(fast.credited - target);
        const total = fast.packs.reduce((s, p) => s + p.size * p.count, 0);
        expect(total).toBe(fast.credited);
      }
    }
  });
});

describe("planner: planCheapest on small hand-built cases", () => {
  const a = item("Item A", "Decal");
  const b = item("Item B", "Wheels");
  const c = item("Item C", "Topper");

  it("finds the cheapest set of overlapping bundles and singles", () => {
    const snap = {
      items: [
        bundleItem("x", "BUNDLE X", 800, [a, b]),
        bundleItem("y", "BUNDLE Y", 500, [b, c]),
        bundleItem("z", "BUNDLE Z", 600, [a, c]),
        { ...c, id: "single-c", price: 100 },
      ],
    };
    const plan = planCheapest(snap, { wanted: [a, b, c] });
    expect(plan.feasible).toBe(true);
    // X (800, covers A+B) + single C (100) = 900 beats Y+Z (1100) and X+Y (1300).
    expect(plan.creditsNeeded).toBe(900);
    expect(plan.purchases.map((p) => p.name).sort()).toEqual(["BUNDLE X", "Item C"]);
    expect(plan.purchases.find((p) => p.name === "BUNDLE X").effectivePrice).toBe(800);
    expect(brutePlan(snap, { wanted: [a, b, c] })).toMatchObject({ feasible: true, creditsNeeded: 900 });
  });

  it("uses the owned discount to change which bundle is cheaper", () => {
    const snap = {
      items: [
        bundleItem("big", "BIG", 1000, [a, b, c]),
        bundleItem("small", "SMALL", 700, [b, c]),
        { ...a, id: "single-a", price: 250 },
      ],
    };
    // No owned items: SMALL + single A = 950 beats BIG = 1000.
    const before = planCheapest(snap, { wanted: [a, b, c] });
    expect(before.creditsNeeded).toBe(950);
    // Own A: BIG drops by A's estimated value; SMALL still needs no A.
    const valueA = estimateValue(a);
    const after = planCheapest(snap, { wanted: [a, b, c], owned: [a] });
    const expectedBig = Math.max(0, 1000 - valueA);
    expect(after.feasible).toBe(true);
    expect(after.needed).toEqual([contentKey(b), contentKey(c)]);
    expect(after.owned).toEqual([contentKey(a)]);
    expect(after.creditsNeeded).toBe(Math.min(700, expectedBig));
    expect(after.creditsNeeded).toBeLessThanOrEqual(before.creditsNeeded);
  });

  it("spends nothing when every wanted item is already owned", () => {
    const snap = { items: [bundleItem("x", "X", 800, [a, b])] };
    const plan = planCheapest(snap, { wanted: [a, b], owned: [a, b] });
    expect(plan.feasible).toBe(true);
    expect(plan.creditsNeeded).toBe(0);
    expect(plan.purchases).toEqual([]);
    expect(plan.packCostCents).toBe(0);
  });

  it("skips range-priced bundles and reports them, and reports impossible items", () => {
    const snap = {
      items: [
        bundleItem("r", "RANGE BUNDLE", null, [a, b], { priceLabel: "200–700 Credits each" }),
        bundleItem("ok", "OK BUNDLE", 900, [a]),
      ],
    };
    const plan = planCheapest(snap, { wanted: [a, b] });
    expect(plan.feasible).toBe(false);
    expect(plan.missing).toEqual([contentKey(b)]);
    expect(plan.skippedRangeBundles).toHaveLength(1);
    expect(plan.skippedRangeBundles[0]).toMatchObject({
      name: "RANGE BUNDLE",
      priceLabel: "200–700 Credits each",
      coversWanted: true,
    });

    const onlyOk = planCheapest(snap, { wanted: [a] });
    expect(onlyOk.feasible).toBe(true);
    expect(onlyOk.creditsNeeded).toBe(900);
    expect(onlyOk.purchases.map((p) => p.name)).toEqual(["OK BUNDLE"]);
  });

  it("merges repeated items inside a bundle and handles paint variants as separate grants", () => {
    const red = item("Wheel", "Wheels", "Crimson");
    const blue = item("Wheel", "Wheels", "Sky Blue");
    const snap = {
      items: [bundleItem("m", "PAINT PACK", 1200, [red, red, blue])],
    };
    const plan = planCheapest(snap, { wanted: [red, blue] });
    expect(plan.creditsNeeded).toBe(1200);
    expect(plan.purchases[0].grants).toEqual([contentKey(red), contentKey(blue)]);
    // Buying only the red variant is not needed when red is owned.
    const plan2 = planCheapest(snap, { wanted: [red, blue], owned: [red] });
    expect(plan2.creditsNeeded).toBe(1200 - estimateValue(red));
    expect(plan2.purchases[0].grants).toEqual([contentKey(blue)]);
  });

  it("uses fixed credit packs for the real-money total", () => {
    const snap = { items: [bundleItem("x", "X", 1000, [a])] };
    const plan = planCheapest(snap, { wanted: [a] });
    expect(plan.creditsNeeded).toBe(1000);
    expect(plan.packCostCents).toBe(998);
    expect(plan.credited).toBe(1000);
    expect(plan.leftover).toBe(0);
    expect(plan.packs).toEqual([{ size: 500, count: 2, usdCents: 499 }]);
  });
});

describe("planner: brute-force cross-check on seeded random cases", () => {
  it("matches exhaustive subset enumeration on 120 random small shops", () => {
    const rand = mulberry32(20261221);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const types = ["Decal", "Wheels", "Body", "Topper", "Rocket Boost", "Player Banner", "Decal · Octane"];
    const paints = [null, null, "Crimson", "Titanium White", "Black", "Sky Blue"];
    const rarities = ["Rare", "Very Rare", "Import", "Exotic", "Black Market", "Limited"];
    const POOL_SIZE = 6;
    const names = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"];

    for (let iter = 0; iter < 120; iter++) {
      const pool = names.slice(0, POOL_SIZE).map((name, i) =>
        item(name, types[i % types.length], pick(paints), pick(rarities))
      );
      const items = [];
      const bundleCount = 2 + Math.floor(rand() * 4); // 2..5
      for (let bi = 0; bi < bundleCount; bi++) {
        const size = 1 + Math.floor(rand() * 4);
        const contents = [];
        for (let j = 0; j < size; j++) contents.push({ ...pick(pool) });
        const price = (2 + Math.floor(rand() * 24)) * 100;
        items.push(bundleItem(`b${bi}`, `BUNDLE ${bi}`, price, contents));
      }
      // 0..4 individually priced items, some bundles may have no single item
      const singleCount = Math.floor(rand() * 5);
      const singlePool = [...pool].sort(() => rand() - 0.5).slice(0, singleCount);
      for (const s of singlePool) {
        items.push({ ...s, id: `single-${contentKey(s)}`, price: (1 + Math.floor(rand() * 8)) * 100 });
      }
      // Sometimes add a range-priced bundle and range-priced singles; they must be skipped.
      if (rand() < 0.5) {
        items.push(
          bundleItem("range-b", "RANGE", null, [pick(pool), pick(pool)], { priceLabel: "200–700 Credits each" })
        );
      }
      const snap = { items };
      const allKeys = pool;
      const wantedCount = 1 + Math.floor(rand() * 4);
      const wanted = [...allKeys].sort(() => rand() - 0.5).slice(0, wantedCount);
      const owned = pool.filter(() => rand() < 0.3);
      // Occasionally ask for an item that no candidate sells.
      if (rand() < 0.15) wanted.push(item("Ghost Item", "Decal", null, "Rare"));

      const fast = planCheapest(snap, { wanted, owned });
      const slow = brutePlan(snap, { wanted, owned });
      expect(fast.feasible, `iter ${iter}`).toBe(slow.feasible);
      if (slow.feasible) {
        expect(fast.creditsNeeded, `iter ${iter} credits`).toBe(slow.creditsNeeded);
        expect(fast.packCostCents, `iter ${iter} packs`).toBe(slow.packCostCents);
        // every needed item is granted by the chosen purchases
        const granted = new Set(fast.purchases.flatMap((p) => p.grants));
        for (const key of fast.needed) expect(granted.has(key), `iter ${iter} covers ${key}`).toBe(true);
        // no purchase is wasted: each covers at least one needed item
        for (const p of fast.purchases) expect(p.grants.length).toBeGreaterThan(0);
      } else {
        expect([...fast.missing].sort(), `iter ${iter} missing`).toEqual(slow.missing);
      }
    }
  });
});

describe("planner: real shop snapshot (app/public/shop.json)", () => {
  it("finds 35 bundles: 18 numeric and 17 range-priced text labels", () => {
    const bundles = snapshot.items.filter((it) => it.bundle && Array.isArray(it.contents) && it.contents.length > 0);
    expect(bundles).toHaveLength(35);
    const numeric = bundles.filter((b) => parsePrice(b).kind === "fixed" && parsePrice(b).amount > 0);
    const range = bundles.filter((b) => parsePrice(b).kind === "range");
    expect(numeric).toHaveLength(18);
    expect(range).toHaveLength(17);
    expect(range.every((b) => b.priceLabel === "200–700 Credits each")).toBe(true);
    const priced = summarizeBundles(snapshot, []);
    expect(priced.filter((p) => p.variable)).toHaveLength(17);
    expect(priced.filter((p) => !p.variable && p.effectivePrice === p.basePrice)).toHaveLength(18);
    expect(priced.every((p) => (p.variable ? p.effectivePrice === null : p.effectivePrice >= 0))).toBe(true);
    expect(buildCatalogue(snapshot).bundles).toHaveLength(35);
  });

  it("plans the Jack Skellington bundle, and owned contents lower its price", () => {
    const jack = snapshot.items.find((it) => it.bundle && it.name === "JACK SKELLINGTON");
    expect(jack).toBeTruthy();
    expect(parsePrice(jack)).toMatchObject({ kind: "fixed", amount: 1500 });
    const wanted = bundleContents(jack).map((c) => c.key);
    expect(wanted.length).toBeGreaterThan(1);

    const plan = planCheapest(snapshot, { wanted });
    expect(plan.feasible).toBe(true);
    expect(plan.creditsNeeded).toBeLessThanOrEqual(1500);
    expect(plan.creditsNeeded).toBeGreaterThan(0);
    const granted = new Set(plan.purchases.flatMap((p) => p.grants));
    for (const key of wanted) expect(granted.has(key)).toBe(true);
    expect(plan.packCostCents).toBeGreaterThan(0);
    expect(plan.credited).toBeGreaterThanOrEqual(plan.creditsNeeded);
    expect(plan.leftover).toBe(plan.credited - plan.creditsNeeded);
    expect(plan.skippedRangeBundles.length).toBeGreaterThan(0);

    // Owning one content item discounts the Jack bundle.
    const first = bundleContents(jack)[0];
    const priced = priceBundle(jack, [first]);
    expect(priced.ownedValue).toBe(estimateValue(first));
    expect(priced.effectivePrice).toBe(1500 - priced.ownedValue);
    const withOwned = planCheapest(snapshot, { wanted, owned: [first] });
    expect(withOwned.feasible).toBe(true);
    expect(withOwned.creditsNeeded).toBeLessThanOrEqual(plan.creditsNeeded);
  });

  it("optimises the overlapping Nightmare Before Christmas bundles and matches brute force", () => {
    // These four numeric bundles overlap: the big bundle repeats items from the smaller ones.
    const familyNames = ["THE NIGHTMARE BEFORE CHRISTMAS", "JACK SKELLINGTON", "OOGIE BOOGIE", "SANDY CLAWS"];
    const family = snapshot.items.filter((it) => it.bundle && familyNames.includes(it.name));
    expect(family).toHaveLength(4);
    const subset = { items: family };
    const wanted = [...new Map(family.flatMap((b) => bundleContents(b)).map((c) => [c.key, c])).values()].map((c) => c.key);
    expect(wanted.length).toBeGreaterThan(8);

    const fast = planCheapest(subset, { wanted });
    const slow = brutePlan(subset, { wanted });
    expect(fast.feasible).toBe(true);
    expect(slow.feasible).toBe(true);
    expect(fast.creditsNeeded).toBe(slow.creditsNeeded);
    expect(fast.packCostCents).toBe(slow.packCostCents);
    // Buying the four smaller bundles separately is cheaper than the 2000 big bundle.
    expect(fast.creditsNeeded).toBeLessThanOrEqual(3600);
    expect(fast.purchases.length).toBeGreaterThan(0);
    const granted = new Set(fast.purchases.flatMap((p) => p.grants));
    for (const key of fast.needed) expect(granted.has(key)).toBe(true);

    // Small owned set on real data also matches brute force.
    const owned = [bundleContents(family[1])[0]];
    const fast2 = planCheapest(subset, { wanted, owned });
    const slow2 = brutePlan(subset, { wanted, owned });
    expect(fast2.creditsNeeded).toBe(slow2.creditsNeeded);
    expect(fast2.packCostCents).toBe(slow2.packCostCents);
  });
});
