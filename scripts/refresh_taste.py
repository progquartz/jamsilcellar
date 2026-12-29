"""Fetch Bottle Bunker wine taste profiles (sugar/acidity/tannin/body/notes/pairings) into SQLite and dist/taste.js."""
import argparse
import concurrent.futures
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
import time
from urllib.parse import parse_qs, urlsplit
from bunker_api import fetch

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / 'data' / 'stock.sqlite'
CATALOG_PATH = ROOT / 'dist' / 'catalog.js'
STOCK_PATH = ROOT / 'dist' / 'stock.js'
TASTE_JS_PATH = ROOT / 'dist' / 'taste.js'

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS wine_profile(
    item_code TEXT PRIMARY KEY,
    sugar INTEGER,
    acidity INTEGER,
    tannin INTEGER,
    body INTEGER,
    tasting_note TEXT,
    pairings TEXT,
    region TEXT,
    grapes TEXT,
    vintage TEXT,
    alcohol REAL,
    checked_at TEXT,
    volume INTEGER
)
"""


def _to_volume(val):
    try:
        n = int(round(float(str(val).strip())))
        return n if 50 <= n <= 6000 else None
    except (TypeError, ValueError):
        return None


def checked_now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def _to_score(val):
    try:
        n = int(str(val).strip())
        return n if 1 <= n <= 5 else None
    except (TypeError, ValueError):
        return None


def _to_float(val):
    try:
        f = float(val)
        return f if f > 0 else None
    except (TypeError, ValueError):
        return None


def fetch_wine_profile(code):
    """Fetch a single wine's taste profile from Bottle Bunker styleTab API."""
    for attempt in range(3):
        try:
            data = fetch('product/wine/styleTab/info', {'itemCd': str(code)})
            style = data.get('styleTabInfo') or {}
            info = data.get('infoTabInfo') or {}
            foods = data.get('foodlist') or []

            sugar = _to_score(style.get('sugar'))
            acidity = _to_score(style.get('acdt'))
            tannin = _to_score(style.get('tann'))
            body = _to_score(style.get('body'))
            note = (style.get('tast_note') or '').strip() or None

            pairings_list = []
            for f in foods:
                name = str((f or {}).get('name') or '').strip()
                if name and name not in pairings_list:
                    pairings_list.append(name)
            pairings = ', '.join(pairings_list) if pairings_list else None

            regions = [
                str(info.get(k) or '').strip()
                for k in ('regn_1_name', 'regn_2_name', 'regn_3_name', 'regn_4_name')
            ]
            region = ' > '.join(r for r in regions if r) or None
            grapes = str(info.get('grape_nm') or '').strip() or None
            vintage = str(info.get('vintg') or '').strip() or None
            alcohol = _to_float(info.get('acol'))
            volume = _to_volume(info.get('gauge'))

            return (
                str(code),
                sugar,
                acidity,
                tannin,
                body,
                note,
                pairings,
                region,
                grapes,
                vintage,
                alcohol,
                checked_now(),
                volume,
            )
        except (OSError, ValueError):
            if attempt < 2:
                time.sleep(0.8 * (2 ** attempt))
    return None


def ensure_schema(db):
    db.execute(SCHEMA_SQL)
    cols = {r[1] for r in db.execute('PRAGMA table_info(wine_profile)')}
    if 'volume' not in cols:
        db.execute('ALTER TABLE wine_profile ADD COLUMN volume INTEGER')


def export_taste_js(db):
    """Write compact dist/taste.js projection from wine_profile table."""
    catalog = json.loads(CATALOG_PATH.read_text(encoding='utf-8').strip().removeprefix('window.CATALOG=').removesuffix(';'))
    catalog_notes = {}
    for w in catalog:
        if w.get('source') == 'official':
            code = str(w['id']).removeprefix('official-')
            catalog_notes[code] = bool(w.get('notes'))

    projection = {}
    cur = db.execute(
        'SELECT item_code, sugar, acidity, tannin, body, pairings, tasting_note, volume, '
        'grapes, region, vintage, alcohol FROM wine_profile'
    )
    for code, sugar, acidity, tannin, body, pairings, note, vol, grapes, region, vintage, alc in cur:
        obj = {}
        if sugar is not None: obj['s'] = sugar
        if acidity is not None: obj['a'] = acidity
        if tannin is not None: obj['t'] = tannin
        if body is not None: obj['b'] = body
        if pairings: obj['p'] = pairings
        if note and not catalog_notes.get(code): obj['n'] = note
        if vol and vol != 750: obj['v'] = vol
        if grapes: obj['g'] = grapes
        if region: obj['r'] = region
        if vintage: obj['y'] = vintage
        if alc: obj['al'] = alc
        if obj:
            projection[code] = obj

    tmp = TASTE_JS_PATH.with_suffix('.tmp')
    tmp.write_text('window.TASTE=' + json.dumps(projection, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
    tmp.replace(TASTE_JS_PATH)
    return len(projection)


def collect_target_codes(in_stock_only=False):
    catalog = json.loads(CATALOG_PATH.read_text(encoding='utf-8').strip().removeprefix('window.CATALOG=').removesuffix(';'))
    stock = {}
    if STOCK_PATH.exists():
        stock = json.loads(STOCK_PATH.read_text(encoding='utf-8').strip().removeprefix('window.STOCK=').removesuffix(';'))

    in_stock_codes = []
    other_codes = []
    seen = set()

    for w in catalog:
        code = None
        if w.get('source') == 'official':
            code = str(w['id']).removeprefix('official-')
        else:
            url = urlsplit(str(w.get('url') or ''))
            if url.hostname == 'www.bottlebunker.co.kr' and url.path == '/product':
                c = parse_qs(url.query).get('item_cd', [''])[0]
                if c.isdigit():
                    code = c
        if not code or code in seen:
            continue
        seen.add(code)
        st = (stock.get(w['id']) or ['unknown'])[0]
        if st == 'in':
            in_stock_codes.append(code)
        else:
            other_codes.append(code)

    if in_stock_only:
        return in_stock_codes
    # Always prioritize in-stock items first
    return in_stock_codes + other_codes


def refresh_taste(in_stock_only=False, force=False, limit=0, workers=6, delay=0.05):
    (ROOT / 'data').mkdir(exist_ok=True)
    with sqlite3.connect(DB_PATH) as db:
        ensure_schema(db)
        existing = set()
        if not force:
            existing = {row[0] for row in db.execute('SELECT item_code FROM wine_profile WHERE volume IS NOT NULL')}

        targets = [c for c in collect_target_codes(in_stock_only=in_stock_only) if c not in existing]
        if limit > 0:
            targets = targets[:limit]

        total = len(targets)
        print(f'Wine taste profile targets: {total} (already cached: {len(existing)})', flush=True)

        if targets:
            done = 0
            saved = 0
            consecutive_failures = 0
            batch = []

            def fetch_paced(code):
                if delay > 0:
                    time.sleep(delay)
                return fetch_wine_profile(code)

            with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
                for res in pool.map(fetch_paced, targets):
                    done += 1
                    if res is not None:
                        batch.append(res)
                        saved += 1
                        consecutive_failures = 0
                    else:
                        consecutive_failures += 1
                    if len(batch) >= 50:
                        db.executemany(
                            'INSERT OR REPLACE INTO wine_profile VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                            batch,
                        )
                        db.commit()
                        batch.clear()
                    if done % 200 == 0 or done == total:
                        print(f'Taste profile: {done}/{total} (saved {saved})', flush=True)
                    if consecutive_failures >= 15:
                        print(f'Rate limit detected after {done} items; stopping cleanly to preserve progress.', flush=True)
                        pool.shutdown(wait=False, cancel_futures=True)
                        break
            if batch:
                db.executemany(
                    'INSERT OR REPLACE INTO wine_profile VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
                    batch,
                )
                db.commit()

        exported = export_taste_js(db)
        print(f'Exported dist/taste.js: {exported} wines with taste/pairing data', flush=True)


def main():
    parser = argparse.ArgumentParser(description='Refresh Bottle Bunker wine taste profiles into SQLite and dist/taste.js')
    parser.add_argument('--in-stock-only', action='store_true', help='Only fetch wines currently in stock')
    parser.add_argument('--force', action='store_true', help='Re-fetch already cached items')
    parser.add_argument('--limit', type=int, default=0, help='Maximum number of items to fetch (0 = all)')
    parser.add_argument('--workers', type=int, default=6, help='Concurrent API worker threads')
    parser.add_argument('--delay', type=float, default=0.05, help='Per-request pacing delay in seconds')
    parser.add_argument('--export-only', action='store_true', help='Only regenerate dist/taste.js from SQLite')
    args = parser.parse_args()
    if args.export_only:
        with sqlite3.connect(DB_PATH) as db:
            ensure_schema(db)
            exported = export_taste_js(db)
            print(f'Exported dist/taste.js: {exported} wines with taste/pairing data', flush=True)
    else:
        refresh_taste(
            in_stock_only=args.in_stock_only,
            force=args.force,
            limit=args.limit,
            workers=args.workers,
            delay=args.delay,
        )


if __name__ == '__main__':
    main()
