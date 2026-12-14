#!/usr/bin/env python3
"""Tell the daily deploy workflow whether the freshly fetched shop differs
from what the live Pages site already serves.

The workflow runs hourly, but the shop changes once a day. Rebuilding and
force-pushing gh-pages for an identical shop is wasted work, so this script
compares the fresh app/public/shop.json with the live one and writes
`changed=true|false` to $GITHUB_OUTPUT. The publish step runs only when
`changed` is true.

On any uncertainty (live site unreachable, missing local data) it errs on the
side of deploying, so a failed comparison can never freeze the site.
Exits 0 either way — "unchanged" is a normal outcome, not an error.
"""
import json
import os
import sys
import urllib.request

LIVE_URL = os.environ.get(
    "LIVE_SHOP_URL", "https://batyass.github.io/rl-companion/shop.json"
)
HERE = os.path.dirname(os.path.abspath(__file__))
FRESH_FILE = os.path.abspath(
    os.path.join(HERE, "..", "..", "app", "public", "shop.json")
)


def signature(payload):
    """Only the sellable data matters, not fetch timestamps or source."""
    items = sorted(payload.get("items", []), key=lambda i: i.get("id", ""))
    return json.dumps(items, sort_keys=True)


def main():
    changed = True
    try:
        with open(FRESH_FILE, encoding="utf-8") as handle:
            fresh = json.load(handle)
        with urllib.request.urlopen(LIVE_URL, timeout=20) as res:
            live = json.load(res)
        if signature(fresh) == signature(live):
            changed = False
            print("shop unchanged since last deploy — skipping rebuild/push")
        else:
            print("shop changed — deploying")
    except FileNotFoundError:
        print("no fresh shop.json found — treating as changed", file=sys.stderr)
    except Exception as exc:  # noqa: BLE001 — never let the check kill a deploy
        print(
            f"could not compare with live site ({exc}) — deploying to be safe",
            file=sys.stderr,
        )

    out_path = os.environ.get("GITHUB_OUTPUT")
    if out_path:
        with open(out_path, "a", encoding="utf-8") as handle:
            handle.write(f"changed={'true' if changed else 'false'}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
