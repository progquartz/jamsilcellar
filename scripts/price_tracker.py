"""Shared SQLite price_tracker helper for real-time Bottle Bunker discount detection and dist/prices.js export."""
from datetime import datetime, timezone, timedelta
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRICES_JS_PATH = ROOT / 'dist' / 'prices.js'
KST = timezone(timedelta(hours=9))

PRICE_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS price_tracker(
    product_id TEXT PRIMARY KEY,
    base_price INTEGER NOT NULL,
    current_price INTEGER NOT NULL,
    sale_since TEXT,
    sale_until TEXT,
    updated_at TEXT
)
"""


def today_kst():
    return datetime.now(KST).strftime('%Y-%m-%d')


def now_utc():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def update_price_tracker(db, items):
    """
    Update price_tracker for iterable of (product_id, catalog_base_price, live_price).
    - Keeps the highest seen regular price as base_price (initialized from catalog_base_price).
    - When live_price < base_price (discount active), preserves base_price and records sale_since.
    - When live_price >= base_price (sale ended), clears sale_since/sale_until and updates base_price.
    """
    db.execute(PRICE_SCHEMA_SQL)
    existing = {
        row[0]: row[1:]
        for row in db.execute(
            'SELECT product_id, base_price, current_price, sale_since, sale_until FROM price_tracker'
        )
    }

    today = today_kst()
    stamp = now_utc()
    upserts = []

    for pid, cat_price, live_price in items:
        lp = int(live_price or 0)
        cp = int(cat_price or 0)
        if lp <= 0:
            continue
        prev = existing.get(pid)
        if prev is None:
            base = max(cp, lp) if cp > 0 else lp
            sale_since = today if lp < base else None
            sale_until = None
        else:
            prev_base, _, prev_since, prev_until = prev
            base = max(prev_base, cp, lp)
            if lp < base:
                sale_since = prev_since or today
                sale_until = prev_until
            else:
                # Sale ended or regular price adjusted upward
                base = lp
                sale_since = None
                sale_until = None
        upserts.append((pid, base, lp, sale_since, sale_until, stamp))

    if upserts:
        db.executemany('INSERT OR REPLACE INTO price_tracker VALUES(?,?,?,?,?,?)', upserts)
        db.commit()


def export_prices_js(db, catalog_prices):
    """Export dist/prices.js with only changed or discounted items: pid -> [current, base, saleSince, saleUntil]."""
    db.execute(PRICE_SCHEMA_SQL)
    projection = {}
    cur = db.execute('SELECT product_id, base_price, current_price, sale_since, sale_until FROM price_tracker')
    for pid, base, current, sale_since, sale_until in cur:
        cat_p = int(catalog_prices.get(pid) or 0)
        is_discounted = base > current > 0
        is_changed = current > 0 and cat_p > 0 and current != cat_p
        if not (is_discounted or is_changed):
            continue
        entry = [current, base]
        if sale_since or sale_until:
            entry.append(sale_since or '')
        if sale_until:
            entry.append(sale_until)
        projection[pid] = entry

    tmp = PRICES_JS_PATH.with_suffix('.tmp')
    tmp.write_text(
        'window.PRICES=' + json.dumps(projection, ensure_ascii=False, separators=(',', ':')) + ';\n',
        encoding='utf-8',
    )
    tmp.replace(PRICES_JS_PATH)
    discounted = sum(1 for v in projection.values() if v[1] > v[0])
    return len(projection), discounted
