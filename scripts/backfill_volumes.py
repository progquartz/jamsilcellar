import concurrent.futures
import json
import re
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
from bunker_api import fetch

CATALOG_PATH = ROOT / 'dist' / 'catalog.js'
STOCK_PATH = ROOT / 'dist' / 'stock.js'
TASTE_PATH = ROOT / 'dist' / 'taste.js'
V2_TASTE_PATH = ROOT.parent / 'cellarnote-v2' / 'dist' / 'taste.js'


def parse_gauge_ml(raw):
    if raw is None:
        return None
    s = str(raw).strip().lower()
    if not s:
        return None
    m = re.search(r'(\d+(?:\.\d+)?)\s*(ml|l)?', s)
    if not m:
        return None
    val = float(m.group(1))
    unit = m.group(2) or ''
    if unit == 'l' or (not unit and 0 < val <= 6):
        val *= 1000.0
    ml = int(round(val))
    return ml if 50 <= ml <= 6000 else None


def fetch_vol(code):
    for attempt in range(2):
        try:
            data = fetch('product/wine/styleTab/info', {'itemCd': str(code)})
            info = (data or {}).get('infoTabInfo') or {}
            vol = parse_gauge_ml(info.get('gauge'))
            return code, vol
        except Exception:
            if attempt == 0:
                time.sleep(0.3)
    return code, None


def save_taste(taste):
    out = 'window.TASTE=' + json.dumps(taste, ensure_ascii=False, separators=(',', ':')) + ';\n'
    tmp = TASTE_PATH.with_suffix('.tmp')
    tmp.write_text(out, encoding='utf-8')
    tmp.replace(TASTE_PATH)
    if V2_TASTE_PATH.parent.exists():
        shutil.copy2(TASTE_PATH, V2_TASTE_PATH)


def main():
    catalog = json.loads(CATALOG_PATH.read_text(encoding='utf-8').strip().removeprefix('window.CATALOG=').removesuffix(';'))
    stock = json.loads(STOCK_PATH.read_text(encoding='utf-8').strip().removeprefix('window.STOCK=').removesuffix(';'))
    taste = json.loads(TASTE_PATH.read_text(encoding='utf-8').strip().removeprefix('window.TASTE=').removesuffix(';'))

    # Target all in-stock rated official wines without 'v' recorded yet
    targets = []
    seen = set()
    for w in catalog:
        if w.get('source') != 'official':
            continue
        code = str(w['id']).removeprefix('official-')
        if not code or code in seen:
            continue
        if (stock.get(w['id']) or [''])[0] != 'in':
            continue
        if not ((w.get('rating') or 0) > 0):
            continue
        if 'v' in (taste.get(code) or {}):
            continue
        seen.add(code)
        targets.append((int(w.get('price') or 999999), code))

    # Prioritize cheaper wines first (where unlabeled mini bottles hide), then all remaining
    targets.sort(key=lambda x: x[0])
    codes = [c for _, c in targets]
    total = len(codes)
    print(f'Backfilling official Bottle Bunker volume for {total} in-stock rated wines...', flush=True)

    done = 0
    non_std = 0
    t0 = time.time()
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
        for code, vol in pool.map(fetch_vol, codes):
            done += 1
            if vol and vol != 750:
                entry = taste.setdefault(code, {})
                entry['v'] = vol
                non_std += 1
            if done % 500 == 0 or done == total:
                save_taste(taste)
                elapsed = time.time() - t0
                print(f'Progress: {done}/{total} | non-750ml found: {non_std} | {elapsed:.1f}s', flush=True)

    save_taste(taste)
    print(f'DONE! Total taste.js entries: {len(taste)}, total with non-750ml v: {sum(1 for x in taste.values() if "v" in x)}', flush=True)


if __name__ == '__main__':
    main()
