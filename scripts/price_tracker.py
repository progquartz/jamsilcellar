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
    Update price_tracker for iterable of:
      - (product_id, catalog_base_price, live_price)
      - OR (product_id, catalog_base_price, live_price, official_base, official_evt)
    When official_evt > 0 and official_base > official_evt (from Bottle Bunker mobile-web app API),
    uses the authoritative official event price directly and preserves/tracks base_price cleanly.
    When an event ends (official_evt == 0) and price returns to normal, clears sale_since/sale_until.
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

    for row in items:
        if len(row) >= 5:
            pid, cat_price, live_price, official_base, official_evt = row[:5]
        else:
            pid, cat_price, live_price = row[:3]
            official_base, official_evt = 0, 0

        cp = int(cat_price or 0)
        ob = int(official_base or 0)
        oe = int(official_evt or 0)
        lp = int(live_price or 0)

        # Effective live selling price and known regular price
        has_official_event = oe > 0 and (ob > oe or cp > oe or lp > oe)
        if has_official_event:
            eff_current = oe
            eff_regular = max(ob, cp, lp)
        else:
            eff_current = ob if ob > 0 else lp
            eff_regular = max(cp, eff_current) if cp > 0 else eff_current

        if eff_current <= 0:
            continue

        prev = existing.get(pid)
        if has_official_event:
            prev_since = prev[2] if prev else None
            prev_until = prev[3] if prev else None
            base = max(eff_regular, prev[0] if prev else 0)
            sale_since = prev_since or today
            sale_until = prev_until
        elif prev is None:
            base = eff_regular
            sale_since = today if eff_current < base else None
            sale_until = None
        else:
            prev_base, _, prev_since, prev_until = prev
            base = max(prev_base, cp, eff_current)
            if eff_current < base:
                sale_since = prev_since or today
                sale_until = prev_until
            else:
                base = eff_current
                sale_since = None
                sale_until = None

        upserts.append((pid, base, eff_current, sale_since, sale_until, stamp))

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
