#!/usr/bin/env python3
"""Fetch today's Rocket League item shop from the itemshop.gg public API and
write it as app/public/shop.json, in the shape the React app already reads.

API:   GET https://itemshop.gg/api/v1/shop/rocket-league
Docs:  https://itemshop.gg/developers
Limits: 30 requests a minute per address, no key needed.

The app's data contract (one item):

    id, name, paint, type, category, shop, shopKind, rarity,
    price, priceLabel, image, visual, endDate, bundle, contents

`shop` is the tab slug the app groups items by. `price` is null when the store
shows no number (bundles priced per item, "Free" items); `priceLabel` then
carries the store's own text.

The write is atomic and validated: a bad answer never replaces a good file,
and data older than the file on disk is ignored. The script exits 1 on a fetch
or parse failure, 0 on success (including "kept the newer local copy").
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

API_URL = os.environ.get(
    "ITEMSHOP_API_URL", "https://itemshop.gg/api/v1/shop/rocket-league"
)
GAME_PAGE = "https://itemshop.gg/rocket-league"
ATTRIBUTION = {"text": "Data from itemshop.gg", "url": GAME_PAGE}

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT_FILE = os.path.join(ROOT, "app", "public", "shop.json")

USER_AGENT = (
    "rl-companion/1.0 (Rocket League daily shop viewer; "
    "+https://github.com/batyass/rl-companion)"
)

# Section titles that map onto the app's fixed tabs. Anything else is a daily
# collab shop and gets a slug built from its title.
SECTION_SLUGS = {
    "featured shop": "featured",
    "featured": "featured",
    "shop": "shop",
    "supersonic customs": "supersonic",
    "bundles": "bundles",
    "rlcs": "rlcs",
}

BUNDLE_SHOPS = {
    "bundles",
    "electric-wave",
    "rocket-league-world-championship",
    "rocket-league-worlds-legacy",
    "rocket-league-majors-legacy",
}


def log(message: str) -> None:
    print(message, flush=True)


def http_get(url: str, timeout: int = 30, attempts: int = 3) -> bytes:
    """GET a URL, retrying transport errors and rate limits."""
    last_error: Exception | None = None
    for attempt in range(attempts):
        try:
            request = urllib.request.Request(
                url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"}
            )
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read()
        except urllib.error.HTTPError as exc:
            last_error = exc
            if exc.code == 429:
                retry_after = exc.headers.get("Retry-After", "5")
                try:
                    wait = min(int(retry_after), 30)
                except ValueError:
                    wait = 5
                log(f"  ! rate limited, waiting {wait}s")
                time.sleep(wait)
                continue
            if 400 <= exc.code < 500:
                break  # a 4xx will not fix itself
            time.sleep(1 + attempt)
        except Exception as exc:  # noqa: BLE001 — retry transport hiccups
            last_error = exc
            time.sleep(1 + attempt)
    raise RuntimeError(f"GET {url} failed: {last_error}")


def slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (value or "").lower()).strip("-")


def section_slug(title: str) -> str:
    return SECTION_SLUGS.get((title or "").strip().lower()) or slugify(title) or "shop"


def shop_kind(slug: str) -> str:
    if slug == "featured":
        return "featured"
    if slug in {"supersonic", "shop"}:
        return "customs"
    if slug == "rlcs":
        return "rlcs"
    if slug in BUNDLE_SHOPS:
        return "bundle"
    return "collab"


def clean_key(value: str) -> str:
    return re.sub(r"[^a-zA-Z0-9:_-]+", "-", value or "").strip("-")


def unix_seconds(value: str | None) -> int | None:
    """`2026-12-15T20:00:00.000Z` -> unix seconds, or None."""
    if not value or not isinstance(value, str):
        return None
    try:
        stamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if stamp.tzinfo is None:
        stamp = stamp.replace(tzinfo=timezone.utc)
    return int(stamp.timestamp())


def price_fields(raw: dict | None) -> tuple[int | None, str | None]:
    """The store's price as (number, label). Only one of them is set."""
    raw = raw or {}
    amount = raw.get("amount")
    if isinstance(amount, (int, float)) and amount > 0:
        return int(amount), None
    label = raw.get("label")
    return None, (label if isinstance(label, str) and label.strip() else None)


def rarity_name(raw: dict | None) -> str:
    name = (raw or {}).get("name")
    return name if isinstance(name, str) and name.strip() else "Unknown"


def image_url(raw: dict | None) -> str | None:
    raw = raw or {}
    for key in ("card", "render"):
        value = raw.get(key)
        if isinstance(value, str) and value.startswith("http"):
            return value
    return None


def content_item(raw: dict, index: int) -> dict:
    key = clean_key(str(raw.get("itemKey") or "")) or f"{slugify(raw.get('name'))}-{index}"
    return {
        "id": f"itemshop-content-{key}",
        "name": raw.get("name") or "Unknown item",
        "paint": (raw.get("paint") or {}).get("name"),
        "type": raw.get("type") or "Item",
        "rarity": rarity_name(raw.get("rarity")),
        "image": raw.get("image") if isinstance(raw.get("image"), str) else None,
        "visual": "✦",
        "quantity": raw.get("quantity") or 1,
    }


def shop_item(raw: dict, slug: str, section_ends: int | None) -> dict:
    """One itemshop.gg item -> one app item."""
    price, price_label = price_fields(raw.get("price"))
    contents = [
        content_item(entry, index)
        for index, entry in enumerate(raw.get("contents") or [])
        if isinstance(entry, dict)
    ]
    key = clean_key(str(raw.get("itemKey") or raw.get("id") or ""))
    if not key:
        key = slugify(str(raw.get("name") or "item"))

    item = {
        "id": f"itemshop-{slug}-{key}",
        "name": raw.get("name") or "Unknown item",
        "paint": (raw.get("paint") or {}).get("name"),
        "type": raw.get("type") or "Item",
        "category": slug,
        "shop": slug,
        "shopKind": shop_kind(slug),
        "rarity": rarity_name(raw.get("rarity")),
        "price": price,
        "priceLabel": price_label,
        "image": image_url(raw.get("images")),
        "visual": "✦",
        "endDate": unix_seconds((raw.get("availability") or {}).get("until")) or section_ends,
    }
    if contents:
        item["bundle"] = True
        item["contents"] = contents
    return item


def build_payload(answer: dict) -> dict:
    """Map the API answer onto the app's shop.json shape.

    Raises ValueError when the answer does not look like a shop, so the caller
    can leave the existing file alone.
    """
    data = answer.get("data")
    if not isinstance(data, dict):
        raise ValueError("answer has no data object")
    sections = data.get("sections")
    if not isinstance(sections, list):
        raise ValueError("answer has no sections list")

    items: list[dict] = []
    seen: set[str] = set()
    for section in sections:
        if not isinstance(section, dict) or section.get("upcoming"):
            continue  # scheduled sections are not for sale yet
        slug = section_slug(section.get("title") or "")
        ends = unix_seconds(section.get("endsAt"))
        for raw in section.get("items") or []:
            if not isinstance(raw, dict) or not raw.get("name"):
                continue
            item = shop_item(raw, slug, ends)
            unique = item["id"]
            suffix = 2
            while unique in seen:
                unique = f"{item['id']}-{suffix}"
                suffix += 1
            seen.add(unique)
            item["id"] = unique
            items.append(item)

    if not items:
        raise ValueError("answer contains no sellable items")

    updated_at = data.get("updatedAt") or datetime.now(timezone.utc).isoformat()
    payload = {
        "source": "itemshop.gg",
        "attribution": ATTRIBUTION,
        "shopDate": data.get("shopDate"),
        "count": len(items),
        "items": items,
        "generatedAt": unix_seconds(updated_at) or int(time.time()),
        "last_updated": updated_at,
        "expiresAt": data.get("expiresAt"),
    }
    return payload


def read_existing() -> dict | None:
    try:
        with open(OUT_FILE, encoding="utf-8") as handle:
            existing = json.load(handle)
        return existing if isinstance(existing, dict) else None
    except (OSError, ValueError):
        return None


def write_atomic(payload: dict) -> None:
    os.makedirs(os.path.dirname(OUT_FILE), exist_ok=True)
    handle, temp_path = tempfile.mkstemp(
        dir=os.path.dirname(OUT_FILE), prefix=".shop-", suffix=".json"
    )
    try:
        with os.fdopen(handle, "w", encoding="utf-8") as out:
            json.dump(payload, out, indent=1, ensure_ascii=False)
            out.write("\n")
        os.chmod(temp_path, 0o644)  # mkstemp creates 0600; the site build must read it
        os.replace(temp_path, OUT_FILE)  # atomic: readers never see a half file
    except BaseException:
        if os.path.exists(temp_path):
            os.remove(temp_path)
        raise


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--quiet", action="store_true", help="only print errors (used by auto-refresh)"
    )
    args = parser.parse_args()
    say = (lambda *_: None) if args.quiet else log

    say(f"== fetching shop from {API_URL} ==")
    try:
        answer = json.loads(http_get(API_URL).decode("utf-8"))
        payload = build_payload(answer)
    except Exception as exc:  # noqa: BLE001 — never overwrite good data with nothing
        print(f"fetch failed ({exc}) — leaving shop.json untouched", file=sys.stderr)
        return 1

    existing = read_existing()
    if existing and existing.get("items"):
        old_stamp = existing.get("generatedAt") or 0
        if isinstance(old_stamp, (int, float)) and old_stamp > payload["generatedAt"]:
            say(
                "kept the newer local snapshot "
                f"({existing.get('shopDate') or 'unknown date'})"
            )
            return 0
        if payload["count"] * 2 < len(existing["items"]):
            print(
                f"refusing to replace {len(existing['items'])} items with "
                f"{payload['count']} — looks incomplete",
                file=sys.stderr,
            )
            return 1

    write_atomic(payload)

    bundled = sum(1 for item in payload["items"] if item.get("bundle"))
    labelled = sum(1 for item in payload["items"] if item.get("priceLabel"))
    without_price = sum(
        1 for item in payload["items"] if item.get("price") is None and not item.get("priceLabel")
    )
    say(
        f"== wrote {payload['count']} items for {payload['shopDate']} to "
        f"app/public/shop.json ({bundled} bundles, {labelled} text prices, "
        f"{without_price} without a price) =="
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
