"""Refresh the stock database and its static-site projection."""
import concurrent.futures
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
import time
from urllib.parse import parse_qs, urlsplit
from bunker_api import fetch, fetch_app_events
from price_tracker import export_prices_js, update_price_tracker

ROOT = Path(__file__).resolve().parents[1]
def checked_now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')

def jamsil(code):
    for attempt in range(3):
        try:
            data = fetch('product/store/info', {'itemCd': code, 'strCd': '2361'})
            store = data.get('storeInfo') or {}
            flag = store.get('out_of_stock') if str(store.get('str_cd')) == '2361' else None
            return code, {'N': 'in', 'Y': 'out'}.get(flag, 'unknown'), checked_now()
        except (OSError, ValueError):
            if attempt < 2:
                time.sleep(2 ** attempt)
    return code, 'unknown', None

def refresh():
    catalog = json.loads((ROOT/'dist/catalog.js').read_text().strip().removeprefix('window.CATALOG=').removesuffix(';'))
    query = {'pageNo': 1, 'limitCnt': 12000, 'itemTp': 'WINE', 'keyword': '', 'fromPrice': '0', 'toPrice': '9999999999'}
    stocks = {}
    live_prices = {}
    while True:
        page = fetch('search/wine/result/list', query)
        for item in page['result_list']:
            code = str(item['item_cd'])
            qty = item.get('tot_stk_cnt')
            state = 'unknown'
            if isinstance(qty, (int, float)) and qty >= 0:
                state = 'in' if qty > 0 else 'out'
            stocks[code] = (state, qty, checked_now())
            prc = int(item.get('nor_prc') or 0)
            if prc > 0:
                live_prices[code] = prc
        if query['pageNo'] >= page['totalpage']: break
        query['pageNo'] += 1
    if not stocks or len(stocks) != page['totalcnt']:
        raise ValueError('Incomplete inventory response')
    codes = {}
    for w in catalog:
        if w['source'] == 'jamsil':
            url = urlsplit(w['url'])
            if url.hostname == 'www.bottlebunker.co.kr' and url.path == '/product':
                code = parse_qs(url.query).get('item_cd', [''])[0]
                if code.isdigit(): codes[w['id']] = code
    branches = {}
    item_codes = sorted(set(codes.values()))
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for code, status, checked in pool.map(jamsil, item_codes):
            branches[code] = (status, checked)
            if len(branches) % 50 == 0:
                print(f'Jamsil stock: {len(branches)}/{len(item_codes)}', flush=True)
    if branches and not any(checked for _, checked in branches.values()):
        raise ValueError('Store stock endpoint unavailable')
    rows = []
    for w in catalog:
        if w['source'] == 'official':
            code = w['id'].removeprefix('official-')
            state, qty, checked = stocks.get(code, ('unknown', None, None))
            scope = 'all'
        else:
            code = codes.get(w['id'])
            state, checked = branches.get(code, ('unknown', None))
            scope, qty = '2361', None
        rows.append((w['id'], code, scope, state, qty, checked))
    # Fetch official Bottle Bunker mobile-web live prices & active event discounts (Jamsil strCd=2361)
    wine_events = {}
    liquor_events = {}
    try:
        wine_events = fetch_app_events('WINE', '2361')
        print(f'App wine events loaded: {len(wine_events)} items', flush=True)
    except Exception as exc:
        print(f'App wine events skipped: {exc}', flush=True)
    try:
        liquor_events = fetch_app_events('LIQUOR', '2361')
        print(f'App liquor events loaded: {len(liquor_events)} items', flush=True)
    except Exception as exc:
        print(f'App liquor events skipped: {exc}', flush=True)

    price_updates = []
    catalog_prices = {}
    for w in catalog:
        cp = int(w.get('price') or 0)
        catalog_prices[w['id']] = cp
        code = w['id'].removeprefix('official-') if w['source'] == 'official' else codes.get(w['id'])
        if not code:
            continue
        lp = live_prices.get(code, 0)
        ob, oe, _ = wine_events.get(code, (0, 0, ''))
        if lp > 0 or ob > 0 or oe > 0:
            price_updates.append((w['id'], cp, lp, ob, oe))
    liq_path = ROOT / 'dist/liquor_catalog.js'
    if liq_path.exists():
        for lw in json.loads(liq_path.read_text().strip().removeprefix('window.LIQUOR_CATALOG=').removesuffix(';')):
            cp = int(lw.get('price') or 0)
            catalog_prices[lw['id']] = cp
            code = lw['id'].removeprefix('liquor-')
            ob, oe, _ = liquor_events.get(code, (0, 0, ''))
            if ob > 0 or oe > 0:
                price_updates.append((lw['id'], cp, cp, ob, oe))

    (ROOT/'data').mkdir(exist_ok=True)
    with sqlite3.connect(ROOT/'data/stock.sqlite') as db:
        db.execute('CREATE TABLE IF NOT EXISTS stock(product_id TEXT PRIMARY KEY, item_code TEXT, store_scope TEXT NOT NULL, status TEXT NOT NULL, quantity NUMERIC, checked_at TEXT)')
        db.execute("DELETE FROM stock WHERE product_id NOT LIKE 'liquor-%'")
        db.executemany('INSERT OR REPLACE INTO stock VALUES(?,?,?,?,?,?)', rows)
        all_rows = db.execute('SELECT product_id, status, checked_at FROM stock').fetchall()
        update_price_tracker(db, price_updates)
        total_p, disc_p = export_prices_js(db, catalog_prices)
        print(f'Exported dist/prices.js: {total_p} price updates ({disc_p} discounted)', flush=True)
    projection = {key:[state,checked] for key,state,checked in all_rows}
    output = ROOT/'dist/stock.js'
    tmp = output.with_suffix('.tmp')
    tmp.write_text('window.STOCK='+json.dumps(projection,separators=(',',':'))+';\n')
    tmp.replace(output)

if __name__ == '__main__':
    refresh()
