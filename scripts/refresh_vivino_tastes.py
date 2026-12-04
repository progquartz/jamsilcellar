"""Politely fetch and cache Vivino community flavor mentions & 4-axis structure in SQLite `vivino_taste`."""
import argparse
from collections import Counter
import concurrent.futures
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sqlite3
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / 'data' / 'stock.sqlite'
CATALOG_PATH = ROOT / 'dist' / 'catalog.js'
STOCK_PATH = ROOT / 'dist' / 'stock.js'

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS vivino_taste(
    vivino_id TEXT PRIMARY KEY,
    sweetness REAL,
    acidity REAL,
    tannin REAL,
    intensity REAL,
    fizziness REAL,
    structure_count INTEGER,
    total_mentions INTEGER,
    flavors_json TEXT,
    status TEXT,
    checked_at TEXT
)
"""

HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'application/json',
}

# Canonical Korean wine aroma mapping from Vivino English keywords
VIVINO_KW_TO_CANON = {
    'lemon': '레몬', 'citrus': '레몬', 'lemon zest': '레몬', 'meyer lemon': '레몬', 'lime': '라임',
    'grapefruit': '자몽', 'pink grapefruit': '자몽', 'orange': '오렌지', 'orange peel': '오렌지',
    'tangerine': '오렌지', 'mandarin orange': '오렌지', 'marmalade': '오렌지', 'blood orange': '오렌지',
    'apple': '사과', 'green apple': '사과', 'red apple': '사과', 'baked apple': '사과', 'bruised apple': '사과',
    'pear': '배', 'peach': '복숭아', 'apricot': '복숭아', 'nectarine': '복숭아', 'white peach': '복숭아', 'stone fruit': '복숭아',
    'gooseberry': '청포도', 'muscat': '청포도', 'white grape': '청포도',
    'strawberry': '딸기', 'raspberry': '딸기', 'cranberry': '딸기', 'red currant': '딸기', 'red fruit': '딸기', 'pomegranate': '딸기', 'wild strawberry': '딸기',
    'cherry': '체리', 'red cherry': '체리', 'black cherry': '체리', 'sour cherry': '체리', 'maraschino cherry': '체리',
    'blackberry': '블랙베리', 'blackcurrant': '블랙베리', 'cassis': '블랙베리', 'blueberry': '블랙베리', 'black fruit': '블랙베리', 'dark fruit': '블랙베리', 'mulberry': '블랙베리', 'boysenberry': '블랙베리',
    'plum': '자두', 'prune': '자두', 'damson': '자두', 'black plum': '자두', 'red plum': '자두', 'dried plum': '자두',
    'raisin': '포도', 'fig': '포도', 'dried fig': '포도', 'dried fruit': '포도',
    'jam': '잼', 'blackberry jam': '잼', 'strawberry jam': '잼', 'compote': '잼',
    'pineapple': '파인애플', 'tropical': '파인애플', 'passion fruit': '파인애플', 'guava': '파인애플',
    'melon': '멜론', 'watermelon': '멜론', 'cantaloupe': '멜론', 'honeydew': '멜론',
    'mango': '망고', 'lychee': '망고', 'papaya': '망고',
    'banana': '바나나',
    'white blossom': '흰 꽃', 'jasmine': '흰 꽃', 'honeysuckle': '흰 꽃', 'elderflower': '흰 꽃', 'orange blossom': '흰 꽃', 'chamomile': '흰 꽃', 'blossom': '흰 꽃',
    'rose': '장미', 'rose petal': '장미', 'violet': '장미', 'lavender': '장미', 'hibiscus': '장미', 'potpourri': '장미',
    'acacia': '아카시아',
    'herbs': '허브', 'dried herbs': '허브', 'mint': '허브', 'eucalyptus': '허브', 'rosemary': '허브', 'thyme': '허브', 'sage': '허브', 'menthol': '허브', 'oregano': '허브', 'basil': '허브', 'fennel': '허브', 'tarragon': '허브',
    'bell pepper': '채소', 'green bell pepper': '채소', 'jalapeno': '채소', 'asparagus': '채소', 'tomato leaf': '채소', 'green pepper': '채소',
    'grass': '풀', 'cut grass': '풀', 'hay': '풀', 'straw': '풀', 'green': '풀',
    'dried leaves': '낙엽', 'tea': '낙엽', 'black tea': '낙엽',
    'cedar': '나무', 'wood': '나무', 'sandalwood': '나무', 'pine': '나무',
    'oak': '오크', 'smoke': '오크', 'charred wood': '오크', 'smoky': '오크', 'ash': '오크',
    'vanilla': '바닐라',
    'caramel': '카라멜', 'toffee': '카라멜', 'butterscotch': '카라멜', 'brown sugar': '카라멜',
    'honey': '꿀', 'beeswax': '꿀', 'honeycomb': '꿀',
    'almond': '아몬드', 'hazelnut': '아몬드', 'walnut': '아몬드', 'nutty': '아몬드', 'marzipan': '아몬드', 'praline': '아몬드', 'chestnut': '아몬드', 'pecan': '아몬드',
    'brioche': '빵', 'toast': '빵', 'yeast': '빵', 'biscuit': '빵', 'bread': '빵', 'pastry': '빵', 'sourdough': '빵', 'dough': '빵',
    'chocolate': '초콜릿', 'dark chocolate': '초콜릿', 'cocoa': '초콜릿', 'milk chocolate': '초콜릿',
    'coffee': '커피', 'mocha': '커피', 'espresso': '커피',
    'butter': '우유', 'cream': '우유', 'cheese': '우유', 'yogurt': '우유', 'milk': '우유',
    'ginger': '생강',
    'pepper': '향신료', 'black pepper': '향신료', 'white pepper': '향신료', 'spice': '향신료', 'baking spice': '향신료', 'clove': '향신료', 'cinnamon': '향신료', 'licorice': '향신료', 'anise': '향신료', 'nutmeg': '향신료', 'allspice': '향신료', 'savory': '향신료',
    'mushroom': '버섯', 'truffle': '버섯',
    'earthy': '흙', 'forest floor': '흙', 'graphite': '흙', 'pencil shavings': '흙', 'wet soil': '흙', 'clay': '흙', 'dust': '흙', 'tar': '흙',
    'oyster shell': '굴', 'seashell': '굴',
    'saline': '소금', 'salt': '소금', 'sea salt': '소금', 'brine': '소금',
    'minerals': '미네랄', 'mineral': '미네랄',
    'stone': '돌·자갈', 'wet stone': '돌·자갈', 'flint': '돌·자갈', 'chalk': '돌·자갈', 'slate': '돌·자갈', 'limestone': '돌·자갈', 'gravel': '돌·자갈', 'wet gravel': '돌·자갈',
    'tobacco': '시가', 'cigar': '시가', 'cigar box': '시가',
    'leather': '가죽',
    'cardboard': '종이상자', 'wet cardboard': '종이상자', 'cork': '종이상자',
}


def now_utc():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def extract_vivino_id(url):
    if not url or 'vivino.com' not in str(url):
        return None
    m = re.search(r'/w/(\d+)', str(url))
    return m.group(1) if m else None


def fetch_one(vid, delay, stop_event):
    if stop_event.is_set():
        return vid, None, 'stopped'
    if delay > 0:
        time.sleep(delay)
    url = f'https://www.vivino.com/api/wines/{vid}/tastes'
    req = Request(url, headers=HEADERS)
    try:
        with urlopen(req, timeout=15) as r:
            data = json.load(r)
    except HTTPError as e:
        if e.code == 404:
            return vid, {'empty': True}, 'not_found'
        if e.code in (403, 429):
            return vid, None, f'blocked_{e.code}'
        return vid, None, f'http_{e.code}'
    except (URLError, TimeoutError, OSError, ValueError):
        return vid, None, 'error'

    tastes = (data or {}).get('tastes') or {}
    struct = tastes.get('structure') or {}
    flavors = tastes.get('flavor') or []

    canon_counts = Counter()
    total_mentions = 0
    for grp in flavors:
        for kw in (grp.get('primary_keywords') or []) + (grp.get('secondary_keywords') or []):
            kname = str(kw.get('name') or '').strip().lower()
            cnt = int(kw.get('count') or 0)
            if cnt <= 0:
                continue
            total_mentions += cnt
            canon = VIVINO_KW_TO_CANON.get(kname)
            if canon:
                canon_counts[canon] += cnt

    top_flavors = canon_counts.most_common(12)
    return vid, {
        'sweetness': struct.get('sweetness'),
        'acidity': struct.get('acidity'),
        'tannin': struct.get('tannin'),
        'intensity': struct.get('intensity'),
        'fizziness': struct.get('fizziness'),
        'structure_count': int(struct.get('user_structure_count') or struct.get('calculated_structure_count') or 0),
        'total_mentions': total_mentions,
        'flavors': top_flavors,
    }, 'ok'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--in-stock-only', action='store_true')
    ap.add_argument('--limit', type=int, default=0, help='Max new Vivino IDs to fetch (0 = all)')
    ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--delay', type=float, default=0.18)
    args = ap.parse_args()

    catalog = json.loads(CATALOG_PATH.read_text(encoding='utf-8').strip().removeprefix('window.CATALOG=').removesuffix(';'))
    stock = json.loads(STOCK_PATH.read_text(encoding='utf-8').strip().removeprefix('window.STOCK=').removesuffix(';')) if STOCK_PATH.exists() else {}

    # Prioritize in-stock official wines with highest ratings first
    vid_priority = {}
    for w in catalog:
        vid = extract_vivino_id(w.get('ratingUrl'))
        if not vid:
            continue
        is_in = (stock.get(w['id']) or [''])[0] == 'in'
        if args.in_stock_only and not is_in:
            continue
        score = (1000 if is_in else 0) + (100 if w.get('source') == 'official' else 0) + float(w.get('rating') or 0) * 10
        if vid not in vid_priority or score > vid_priority[vid]:
            vid_priority[vid] = score

    with sqlite3.connect(DB_PATH) as db:
        db.execute(SCHEMA_SQL)
        done = {
            row[0]
            for row in db.execute("SELECT vivino_id FROM vivino_taste WHERE status IN ('ok', 'not_found')")
        }

        todo = [vid for vid, _ in sorted(vid_priority.items(), key=lambda x: -x[1]) if vid not in done]
        if args.limit > 0:
            todo = todo[:args.limit]

        print(f'Vivino tastes: already_cached={len(done)}, todo={len(todo)} (workers={args.workers}, delay={args.delay}s)', flush=True)
        if not todo:
            return

        stop_event = threading.Event()
        consec_blocks = 0
        fetched = 0
        ok_cnt = 0
        batch = []

        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
            futures = [pool.submit(fetch_one, vid, args.delay, stop_event) for vid in todo]
            for fut in concurrent.futures.as_completed(futures):
                vid, info, status = fut.result()
                if status == 'stopped':
                    continue
                fetched += 1
                if status.startswith('blocked_') or status == 'error' or status.startswith('http_'):
                    consec_blocks += 1
                    if consec_blocks >= 8:
                        print(f'Circuit breaker triggered ({status}) after {fetched} requests; saving progress.', flush=True)
                        stop_event.set()
                        break
                    continue

                consec_blocks = 0
                stamp = now_utc()
                if status == 'not_found' or (info and info.get('empty')):
                    batch.append((vid, None, None, None, None, None, 0, 0, '[]', 'not_found', stamp))
                else:
                    ok_cnt += 1
                    batch.append((
                        vid,
                        info['sweetness'],
                        info['acidity'],
                        info['tannin'],
                        info['intensity'],
                        info['fizziness'],
                        info['structure_count'],
                        info['total_mentions'],
                        json.dumps(info['flavors'], ensure_ascii=False),
                        'ok',
                        stamp,
                    ))

                if len(batch) >= 50:
                    db.executemany('INSERT OR REPLACE INTO vivino_taste VALUES(?,?,?,?,?,?,?,?,?,?,?)', batch)
                    db.commit()
                    batch.clear()
                    print(f'  saved progress: {fetched}/{len(todo)} (ok={ok_cnt})', flush=True)

        if batch:
            db.executemany('INSERT OR REPLACE INTO vivino_taste VALUES(?,?,?,?,?,?,?,?,?,?,?)', batch)
            db.commit()

        total_ok = db.execute("SELECT COUNT(*) FROM vivino_taste WHERE status='ok'").fetchone()[0]
        print(f'Done! Newly fetched ok={ok_cnt}/{fetched}, total cached vivino_taste ok={total_ok}', flush=True)


if __name__ == '__main__':
    main()
