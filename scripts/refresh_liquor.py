"""Fetch Bottle Bunker liquor catalog (2,158+ items), stock, and detailed Nose/Palate/Finish profiles."""
import argparse
import concurrent.futures
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
import time
from bunker_api import fetch, fetch_app_events
from price_tracker import export_prices_js, update_price_tracker

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / 'data' / 'stock.sqlite'
STOCK_JS_PATH = ROOT / 'dist' / 'stock.js'
LIQUOR_CATALOG_PATH = ROOT / 'dist' / 'liquor_catalog.js'
LIQUOR_TASTE_PATH = ROOT / 'dist' / 'liquor_taste.js'

LIQUOR_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS liquor_profile(
    item_code TEXT PRIMARY KEY,
    aromas TEXT,
    tastes TEXT,
    finishes TEXT,
    country TEXT,
    region TEXT,
    alcohol TEXT,
    volume TEXT,
    sake_yn TEXT,
    rice_pr REAL,
    sake_mv REAL,
    acidity TEXT,
    distillery TEXT,
    dist_desc TEXT,
    checked_at TEXT
)
"""

WHISKY_KINDS = {'싱글몰트위스키', '블렌디드위스키', '버번위스키', '일본위스키'}
SPIRIT_KINDS = {'리큐르', '브랜디', '보드카', '데킬라', '진', '럼'}
SAKE_KINDS = {'일본술', '중국술'}


def checked_now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def map_category(l3cd_nm):
    name = str(l3cd_nm or '').strip()
    if name in WHISKY_KINDS or '위스키' in name:
        return 'whisky'
    if name in SAKE_KINDS or '사케' in name or '전통주' in name:
        return 'sake'
    if name in SPIRIT_KINDS:
        return 'spirits'
    return 'etc'


def _to_float(val):
    try:
        if val is None or val == '':
            return None
        return float(val)
    except (TypeError, ValueError):
        return None


def _join_names(items):
    out = []
    for x in items or []:
        n = str((x or {}).get('tast_nm') or '').strip()
        if n and n not in out:
            out.append(n)
    return ', '.join(out) if out else None


def fetch_liquor_profile(code):
    """Fetch Nose/Palate/Finish, spec (incl. sake fields), and distillery info for one liquor item."""
    for attempt in range(3):
        try:
            style = fetch('product/liquor/styleTab/info', {'itemCd': str(code)})
            info_wrap = fetch('product/liquor/infoTab/info', {'itemCd': str(code)})
            info = info_wrap.get('infoTabInfo') or {}
            dist_nm = None
            dist_desc = None
            try:
                dist_wrap = fetch('product/liquor/distilleryTab/info', {'itemCd': str(code)})
                dist = dist_wrap.get('distilleryTab') or {}
                dist_nm = str(dist.get('dist_nm') or '').strip() or None
                dist_desc = str(dist.get('dist_desc') or '').strip() or None
            except (OSError, ValueError):
                pass

            aromas = _join_names(style.get('aromalist'))
            tastes = _join_names(style.get('tastelist'))
            finishes = _join_names(style.get('finishlist'))

            country = str(info.get('cntr_eng_nm') or '').strip() or None
            region = str(info.get('regn_1_name') or '').strip() or None
            alcohol = str(info.get('acol') or '').strip() or None
            volume = str(info.get('gauge') or '').strip() or None
            sake_yn = 'Y' if str(info.get('sake_yn') or '').upper() == 'Y' else 'N'
            rice_pr = _to_float(info.get('rice_pr')) if sake_yn == 'Y' else None
            sake_mv = _to_float(info.get('sake_mv')) if sake_yn == 'Y' else None
            acidity = str(info.get('acidity') or '').strip() or None if sake_yn == 'Y' else None

            return (
                str(code),
                aromas,
                tastes,
                finishes,
                country,
                region,
                alcohol,
                volume,
                sake_yn,
                rice_pr,
                sake_mv,
                acidity,
                dist_nm,
                dist_desc,
                checked_now(),
            )
        except (OSError, ValueError):
            if attempt < 2:
                time.sleep(0.8 * (2 ** attempt))
    return None


def ensure_schema(db):
    db.execute(LIQUOR_SCHEMA_SQL)
    db.execute(
        'CREATE TABLE IF NOT EXISTS stock('
        'product_id TEXT PRIMARY KEY, item_code TEXT, store_scope TEXT NOT NULL, '
        'status TEXT NOT NULL, quantity NUMERIC, checked_at TEXT)'
    )


def refresh_catalog_and_stock():
    """Fetch all Bottle Bunker liquor items, write dist/liquor_catalog.js, and merge stock into SQLite & dist/stock.js."""
    query = {'pageNo': 1, 'limitCnt': 5000, 'itemTp': 'LIQUOR', 'keyword': '', 'fromPrice': '0', 'toPrice': '9999999999'}
    raw_items = []
    while True:
        page = fetch('search/liquor/result/list', query)
        raw_items.extend(page.get('result_list') or [])
        if query['pageNo'] >= (page.get('totalpage') or 1):
            break
        query['pageNo'] += 1

    if not raw_items:
        raise ValueError('Empty Bottle Bunker liquor catalog response')

    now = checked_now()
    catalog = []
    stock_rows = []
    in_stock_codes = []
    other_codes = []

    for item in raw_items:
        code = str(item['item_cd'])
        pid = f'liquor-{code}'
        kind = str(item.get('l3cd_nm') or '').strip()
        cat = map_category(kind)
        price = int(item.get('nor_prc') or 0)
        qty = item.get('tot_stk_cnt')
        state = 'unknown'
        if isinstance(qty, (int, float)) and qty >= 0:
            state = 'in' if qty > 0 else 'out'

        catalog.append({
            'id': pid,
            'source': 'official',
            'category': cat,
            'itemTp': 'LIQUOR',
            'name': str(item.get('kor_nm') or '').strip(),
            'en': str(item.get('eng_nm') or '').strip(),
            'country': str(item.get('cntr_nm') or '').strip() or None,
            'kind': kind,
            'img': str(item.get('img_url') or '').strip(),
            'url': f'https://www.bottlebunker.co.kr/product?item_cd={code}',
            'price': price,
        })
        stock_rows.append((pid, code, 'all', state, qty, now))
        if state == 'in':
            in_stock_codes.append(code)
        else:
            other_codes.append(code)

    # Load previous liquor prices (if catalog existed) to preserve base prices across refreshes
    prev_liq_prices = {}
    if LIQUOR_CATALOG_PATH.exists():
        for lw in json.loads(LIQUOR_CATALOG_PATH.read_text(encoding='utf-8').strip().removeprefix('window.LIQUOR_CATALOG=').removesuffix(';')):
            prev_liq_prices[lw['id']] = int(lw.get('price') or 0)

    # Write dist/liquor_catalog.js
    tmp_cat = LIQUOR_CATALOG_PATH.with_suffix('.tmp')
    tmp_cat.write_text(
        'window.LIQUOR_CATALOG=' + json.dumps(catalog, ensure_ascii=False, separators=(',', ':')) + ';\n',
        encoding='utf-8',
    )
    tmp_cat.replace(LIQUOR_CATALOG_PATH)

    # Merge liquor stock & price tracker (with live mobile-web event discounts) into SQLite and static JS projections
    liquor_events = {}
    try:
        liquor_events = fetch_app_events('LIQUOR', '2361')
    except Exception as exc:
        print(f'App liquor events skipped: {exc}', flush=True)
    price_updates = []
    for w in catalog:
        if w['price'] <= 0:
            continue
        code = w['id'].removeprefix('liquor-')
        ob, oe, _ = liquor_events.get(code, (0, 0, ''))
        price_updates.append((w['id'], prev_liq_prices.get(w['id'], w['price']), w['price'], ob, oe))
    catalog_prices = {w['id']: w['price'] for w in catalog}
    wine_cat_path = ROOT / 'dist' / 'catalog.js'
    if wine_cat_path.exists():
        for ww in json.loads(wine_cat_path.read_text(encoding='utf-8').strip().removeprefix('window.CATALOG=').removesuffix(';')):
            catalog_prices[ww['id']] = int(ww.get('price') or 0)

    with sqlite3.connect(DB_PATH) as db:
        ensure_schema(db)
        db.executemany('INSERT OR REPLACE INTO stock VALUES(?,?,?,?,?,?)', stock_rows)
        update_price_tracker(db, price_updates)
        total_p, disc_p = export_prices_js(db, catalog_prices)
        print(f'Exported dist/prices.js: {total_p} price updates ({disc_p} discounted)', flush=True)
        db.commit()

        # Re-export full dist/stock.js from SQLite so wine + liquor stay unified
        all_stock = {
            pid: [st, chk]
            for pid, st, chk in db.execute('SELECT product_id, status, checked_at FROM stock')
        }
        tmp_st = STOCK_JS_PATH.with_suffix('.tmp')
        tmp_st.write_text('window.STOCK=' + json.dumps(all_stock, separators=(',', ':')) + ';\n', encoding='utf-8')
        tmp_st.replace(STOCK_JS_PATH)

    print(f'Liquor catalog: {len(catalog)} items (in-stock: {len(in_stock_codes)}, out: {len(other_codes)})', flush=True)
    return in_stock_codes, other_codes


def export_liquor_taste_js(db):
    """Export compact dist/liquor_taste.js projection from liquor_profile table."""
    projection = {}
    cur = db.execute(
        'SELECT item_code, aromas, tastes, finishes, country, region, alcohol, volume, '
        'sake_yn, rice_pr, sake_mv, acidity, distillery, dist_desc FROM liquor_profile'
    )
    for row in cur:
        (
            code, aromas, tastes, finishes, country, region, alcohol, volume,
            sake_yn, rice_pr, sake_mv, acidity, distillery, dist_desc,
        ) = row
        obj = {}
        if aromas: obj['a'] = aromas
        if tastes: obj['t'] = tastes
        if finishes: obj['f'] = finishes
        if country: obj['c'] = country
        if region: obj['r'] = region
        if alcohol: obj['alc'] = alcohol
        if volume: obj['vol'] = volume
        if sake_yn == 'Y':
            obj['sake'] = 1
            if rice_pr is not None: obj['rp'] = rice_pr
            if sake_mv is not None: obj['smv'] = sake_mv
            if acidity: obj['ac'] = acidity
        if distillery: obj['dist'] = distillery
        if dist_desc: obj['desc'] = dist_desc
        if obj:
            projection[code] = obj

    tmp = LIQUOR_TASTE_PATH.with_suffix('.tmp')
    tmp.write_text(
        'window.LIQUOR_TASTE=' + json.dumps(projection, ensure_ascii=False, separators=(',', ':')) + ';\n',
        encoding='utf-8',
    )
    tmp.replace(LIQUOR_TASTE_PATH)
    return len(projection)


def refresh_profiles(target_codes, force=False, limit=0, workers=6, delay=0.05):
    with sqlite3.connect(DB_PATH) as db:
        ensure_schema(db)
        existing = set()
        if not force:
            existing = {r[0] for r in db.execute('SELECT item_code FROM liquor_profile')}
        targets = [c for c in target_codes if c not in existing]
        if limit > 0:
            targets = targets[:limit]

        total = len(targets)
        print(f'Liquor profile targets: {total} (already cached: {len(existing)})', flush=True)

        if targets:
            done = 0
            saved = 0
            consecutive_failures = 0
            batch = []

            def fetch_paced(code):
                if delay > 0:
                    time.sleep(delay)
                return fetch_liquor_profile(code)

            with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
                for res in pool.map(fetch_paced, targets):
                    done += 1
                    if res is not None:
                        batch.append(res)
                        saved += 1
                        consecutive_failures = 0
                    else:
                        consecutive_failures += 1
                    if len(batch) >= 30:
                        db.executemany(
                            'INSERT OR REPLACE INTO liquor_profile VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                            batch,
                        )
                        db.commit()
                        batch.clear()
                    if done % 100 == 0 or done == total:
                        print(f'Liquor profile: {done}/{total} (saved {saved})', flush=True)
                    if consecutive_failures >= 12:
                        print(f'Rate limit detected after {done} items; stopping cleanly to preserve progress.', flush=True)
                        pool.shutdown(wait=False, cancel_futures=True)
                        break
            if batch:
                db.executemany(
                    'INSERT OR REPLACE INTO liquor_profile VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                    batch,
                )
                db.commit()

        exported = export_liquor_taste_js(db)
        print(f'Exported dist/liquor_taste.js: {exported} liquor items with profile data', flush=True)


def main():
    parser = argparse.ArgumentParser(description='Refresh Bottle Bunker liquor catalog, stock, and Nose/Palate/Finish profiles')
    parser.add_argument('--catalog-only', action='store_true', help='Only refresh liquor catalog and stock')
    parser.add_argument('--in-stock-only', action='store_true', help='Only fetch detailed profiles for in-stock liquors')
    parser.add_argument('--force', action='store_true', help='Re-fetch already cached profiles')
    parser.add_argument('--limit', type=int, default=0, help='Maximum profiles to fetch (0 = all)')
    parser.add_argument('--workers', type=int, default=6, help='Concurrent API workers')
    parser.add_argument('--delay', type=float, default=0.05, help='Per-request pacing delay')
    parser.add_argument('--export-only', action='store_true', help='Only regenerate dist/liquor_taste.js from SQLite')
    args = parser.parse_args()

    if args.export_only:
        with sqlite3.connect(DB_PATH) as db:
            ensure_schema(db)
            exported = export_liquor_taste_js(db)
            print(f'Exported dist/liquor_taste.js: {exported} liquor items', flush=True)
        return

    in_stock, other = refresh_catalog_and_stock()
    if not args.catalog_only:
        targets = in_stock if args.in_stock_only else (in_stock + other)
        refresh_profiles(targets, force=args.force, limit=args.limit, workers=args.workers, delay=args.delay)


if __name__ == '__main__':
    main()
