"""Match Bottle Bunker non-wine items against Dailyshot public search API to collect ratings & review counts."""
import argparse
import concurrent.futures
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sqlite3
import time
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / 'data' / 'stock.sqlite'
LIQUOR_CATALOG_PATH = ROOT / 'dist' / 'liquor_catalog.js'
STOCK_PATH = ROOT / 'dist' / 'stock.js'
LIQUOR_RATINGS_PATH = ROOT / 'dist' / 'liquor_ratings.js'

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS liquor_rating(
    item_code TEXT PRIMARY KEY,
    ds_top_id INTEGER,
    ds_item_id INTEGER,
    ds_name TEXT,
    rating REAL,
    review_count INTEGER,
    match_score REAL,
    ds_url TEXT,
    status TEXT NOT NULL,
    checked_at TEXT
)
"""

HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'application/json',
}

NOISE_PATTERNS = [
    r'\[[^\]]*\]',
    r'\([^)]*(?:패키지|기획|증정|글라스|잔|전용|한정|세트|케이스|미니어쳐|미니|ml|L|도|%)[^)]*\)',
    r'\b(?:EA|ML|CL|YO|YRS?|YEARS?|LIMITED|EDITION|PACKAGE|GIFT|SET|BOX|CASE|MINI|MINIATURE)\b',
    r'(?:패키지|기획|전용잔|글라스|잔증정|한정판|한정수량|세트|선물세트|케이스|미니어쳐|미니어처|병|팩|캔|입고|재입고)',
    r'\b\d+(?:\.\d+)?\s*(?:ml|l|cl|도|%)\b',
]

AGE_RE = re.compile(r'(?:^|[^\d])(\d{1,2})\s*(?:년|yo|y\.?o\.?|yr|yrs|years?|y\b)', re.I)
VOL_RE = re.compile(r'(\d{2,4})\s*ml', re.I)
TOKEN_RE = re.compile(r'[가-힣a-z0-9]+', re.I)

STOPWORDS = {
    'the', 'of', 'and', 'de', 'la', 'le', 'single', 'malt', 'scotch', 'whisky', 'whiskey',
    'blended', 'bourbon', 'japanese', 'gin', 'rum', 'vodka', 'tequila', 'brandy', 'cognac',
    'liqueur', 'sake', 'junmai', 'daiginjo', 'ginjo', '위스키', '싱글몰트', '블렌디드', '버번',
    '사케', '일본술', '중국술', '리큐르', '브랜디', '보드카', '데킬라', '진', '럼', '더', '플러스',
}

CATEGORY_ALLOW = {
    'whisky': {'위스키', '양주'},
    'spirits': {'리큐르', '진', '럼', '보드카', '데킬라', '브랜디', '꼬냑', '스피릿', '양주', '위스키', '기타'},
    'sake': {'사케', '일본술', '백주', '고량주', '중국술', '전통주', '우리술', '소주'},
    'etc': {'위스키', '리큐르', '진', '럼', '보드카', '데킬라', '브랜디', '꼬냑', '스피릿', '사케', '백주', '기타', '양주'},
}


def checked_now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def clean_text(text):
    s = str(text or '')
    for pat in NOISE_PATTERNS:
        s = re.sub(pat, ' ', s, flags=re.I)
    s = re.sub(r'[^가-힣a-zA-Z0-9\s]', ' ', s)
    return re.sub(r'\s+', ' ', s).strip().lower()


def extract_ages(text):
    return {int(m.group(1)) for m in AGE_RE.finditer(str(text or '')) if 3 <= int(m.group(1)) <= 60}


def extract_vol(text):
    m = VOL_RE.search(str(text or ''))
    return int(m.group(1)) if m else None


def is_mini_text(text, kind=''):
    s = f'{text} {kind}'.lower()
    if any(k in s for k in ('미니어쳐', '미니어처', 'miniature', 'mini ')):
        return True
    vol = extract_vol(s)
    return vol is not None and vol <= 250


def tokenize(text):
    toks = set(TOKEN_RE.findall(clean_text(text)))
    core = {t for t in toks if t not in STOPWORDS and len(t) > 1}
    return core or toks


def build_query(item):
    # Use cleaned Korean name trimmed to core brand + product words
    name = clean_text(item.get('name') or '')
    # Re-attach explicit age if stripped
    ages = extract_ages(item.get('name') or '')
    words = name.split()[:5]
    q = ' '.join(words)
    if ages and not any(str(a) in q for a in ages):
        q += f' {min(ages)}년'
    return q.strip() or str(item.get('name') or '').strip()


def search_dailyshot(query):
    url = 'https://api.dailyshot.co/items/search/?q=' + quote(query)
    for attempt in range(3):
        try:
            req = Request(url, headers=HEADERS)
            with urlopen(req, timeout=15) as r:
                data = json.loads(r.read().decode('utf-8'))
            return data.get('results') or []
        except (OSError, ValueError):
            if attempt < 2:
                time.sleep(0.8 * (2 ** attempt))
    return None


def score_candidate(item, cand):
    bb_cat = item.get('category') or 'etc'
    ds_cat = str(cand.get('category') or '').strip()
    ds_sub = str(cand.get('subcategory') or '').strip()

    # Never match wine or beer to a non-wine liquor item
    if ds_cat in ('와인', '맥주', '논알콜'):
        return 0.0
    allowed = CATEGORY_ALLOW.get(bb_cat)
    if allowed and ds_cat and ds_cat not in allowed and ds_sub not in allowed:
        return 0.0

    bb_full = f"{item.get('name') or ''} {item.get('en') or ''}"
    ds_full = f"{cand.get('top_product_name') or cand.get('name') or ''} {cand.get('en_name') or ''}"

    # Age statement strict guard (e.g. 12년 must never match 15년 or 18년)
    bb_ages = extract_ages(bb_full)
    ds_ages = extract_ages(ds_full)
    if bb_ages and ds_ages and bb_ages != ds_ages:
        return 0.0
    if bb_ages and not ds_ages:
        return 0.0
    if not bb_ages and ds_ages:
        # Bottle Bunker NAS should not match an age-stated bottle
        return 0.0

    # Miniature / bottle-size guard
    bb_mini = is_mini_text(bb_full, item.get('kind') or '')
    ds_mini = is_mini_text(ds_full)
    if bb_mini != ds_mini:
        return 0.0

    # Sake grade mismatch guard (e.g. 세이슈/카라구치팩 must not match 다이긴죠)
    if bb_cat == 'sake':
        def sake_grade(txt):
            t = str(txt or '').replace(' ', '')
            if '다이긴' in t or 'daiginjo' in t.lower(): return 'daiginjo'
            if '긴죠' in t or '긴조' in t or 'ginjo' in t.lower(): return 'ginjo'
            if '준마이' in t or 'junmai' in t.lower(): return 'junmai'
            if '혼죠조' in t or '혼조조' in t or 'honjozo' in t.lower(): return 'honjozo'
            if '세이슈' in t or '카라구치' in t or '팩' in t: return 'regular'
            return ''
        g1, g2 = sake_grade(bb_full), sake_grade(ds_full)
        if g1 and g2 and g1 != g2:
            return 0.0

    # Token similarity on Korean and English independently, take best signal
    bb_ko = tokenize(item.get('name') or '')
    ds_ko = tokenize(cand.get('top_product_name') or cand.get('name') or '')
    bb_en = tokenize(item.get('en') or '')
    ds_en = tokenize(cand.get('en_name') or '')

    def f1(a, b):
        if not a or not b:
            return 0.0
        inter = len(a & b)
        if not inter:
            # Check substring overlap for Korean compound words (e.g. '글렌알라키' vs '글렌알라키15년')
            soft = sum(1 for x in a if any(x in y or y in x for y in b if len(x) >= 2 and len(y) >= 2))
            if not soft:
                return 0.0
            inter = soft * 0.85
        prec = inter / len(b)
        rec = inter / len(a)
        return (2 * prec * rec) / (prec + rec)

    ko_score = f1(bb_ko, ds_ko)
    en_score = f1(bb_en, ds_en)
    best = max(ko_score, en_score)
    if ko_score > 0.4 and en_score > 0.4:
        best = min(1.0, (ko_score * 0.55 + en_score * 0.45) + 0.08)

    # Strong brand/first-token check: at least first meaningful token should overlap
    bb_ko_clean = clean_text(item.get('name') or '').split()
    ds_ko_clean = clean_text(cand.get('top_product_name') or cand.get('name') or '')
    if bb_ko_clean and len(bb_ko_clean[0]) >= 2 and bb_ko_clean[0] not in ds_ko_clean and en_score < 0.65:
        best *= 0.72

    return best


def pick_best_candidate(item, results):
    best_cand = None
    best_key = (-1, -1, -1.0)
    for cand in results:
        rate = float(cand.get('review_rate') or 0)
        cnt = int(cand.get('review_count') or 0)
        if rate <= 0 or cnt <= 0:
            continue
        sc = score_candidate(item, cand)
        if sc < 0.62:
            continue
        # High-confidence tier (>= 0.78) prefers canonical bottle with the most reviews
        tier = 2 if sc >= 0.78 else 1
        rank_key = (tier, cnt, round(sc, 3))
        if rank_key > best_key:
            best_key = rank_key
            best_cand = (cand, sc)
    return best_cand


def match_one_item(item):
    code = str(item['id']).removeprefix('liquor-')
    query = build_query(item)
    results = search_dailyshot(query)
    if results is None:
        return None  # transient network error

    best_cand = pick_best_candidate(item, results)

    # Fallback to English query if Korean search found no confident match
    if not best_cand and item.get('en'):
        en_q = ' '.join(clean_text(item['en']).split()[:4])
        if en_q and en_q != query:
            en_results = search_dailyshot(en_q)
            if en_results is not None:
                best_cand = pick_best_candidate(item, en_results)

    now = checked_now()
    if not best_cand:
        return (code, None, None, None, None, 0, 0.0, None, 'unmatched', now)

    cand, sc = best_cand
    top_id = cand.get('top_product_id')
    item_id = cand.get('id')
    ds_url = f'https://dailyshot.co/m/item/{top_id}?item={item_id}' if top_id else None
    ds_name = str(cand.get('top_product_name') or cand.get('name') or '').strip()
    return (
        code,
        top_id,
        item_id,
        ds_name,
        round(float(cand.get('review_rate')), 2),
        int(cand.get('review_count') or 0),
        round(sc, 3),
        ds_url,
        'matched',
        now,
    )


def ensure_schema(db):
    db.execute(SCHEMA_SQL)


def export_ratings_js(db):
    projection = {}
    cur = db.execute(
        "SELECT item_code, rating, review_count, ds_url, ds_name FROM liquor_rating "
        "WHERE status = 'matched' AND rating > 0 AND review_count > 0"
    )
    for code, rating, count, url, name in cur:
        projection[code] = [rating, count, url or '', name or '']
    tmp = LIQUOR_RATINGS_PATH.with_suffix('.tmp')
    tmp.write_text(
        'window.LIQUOR_RATINGS=' + json.dumps(projection, ensure_ascii=False, separators=(',', ':')) + ';\n',
        encoding='utf-8',
    )
    tmp.replace(LIQUOR_RATINGS_PATH)
    return len(projection)


def refresh_ratings(in_stock_only=False, force=False, limit=0, workers=6, delay=0.06):
    catalog = json.loads(
        LIQUOR_CATALOG_PATH.read_text(encoding='utf-8')
        .strip()
        .removeprefix('window.LIQUOR_CATALOG=')
        .removesuffix(';')
    )
    stock = {}
    if STOCK_PATH.exists():
        stock = json.loads(STOCK_PATH.read_text(encoding='utf-8').strip().removeprefix('window.STOCK=').removesuffix(';'))

    in_stock = []
    others = []
    for item in catalog:
        st = (stock.get(item['id']) or ['unknown'])[0]
        if st == 'in':
            in_stock.append(item)
        else:
            others.append(item)
    ordered = in_stock if in_stock_only else (in_stock + others)

    with sqlite3.connect(DB_PATH) as db:
        ensure_schema(db)
        existing = set()
        if not force:
            existing = {r[0] for r in db.execute('SELECT item_code FROM liquor_rating')}

        targets = [it for it in ordered if str(it['id']).removeprefix('liquor-') not in existing]
        if limit > 0:
            targets = targets[:limit]

        total = len(targets)
        print(f'Dailyshot liquor rating targets: {total} (already checked: {len(existing)})', flush=True)

        if targets:
            done = 0
            matched = 0
            consecutive_errors = 0
            batch = []

            def run_one(it):
                if delay > 0:
                    time.sleep(delay)
                return match_one_item(it)

            with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
                for res in pool.map(run_one, targets):
                    done += 1
                    if res is not None:
                        batch.append(res)
                        if res[8] == 'matched':
                            matched += 1
                        consecutive_errors = 0
                    else:
                        consecutive_errors += 1
                    if len(batch) >= 30:
                        db.executemany(
                            'INSERT OR REPLACE INTO liquor_rating VALUES(?,?,?,?,?,?,?,?,?,?)',
                            batch,
                        )
                        db.commit()
                        batch.clear()
                    if done % 100 == 0 or done == total:
                        print(f'Dailyshot match: {done}/{total} (matched {matched})', flush=True)
                    if consecutive_errors >= 12:
                        print(f'Rate limit / network block after {done} items; stopping cleanly.', flush=True)
                        pool.shutdown(wait=False, cancel_futures=True)
                        break
            if batch:
                db.executemany('INSERT OR REPLACE INTO liquor_rating VALUES(?,?,?,?,?,?,?,?,?,?)', batch)
                db.commit()

        exported = export_ratings_js(db)
        print(f'Exported dist/liquor_ratings.js: {exported} matched non-wine items', flush=True)


def main():
    parser = argparse.ArgumentParser(description='Match Bottle Bunker non-wine items to Dailyshot ratings')
    parser.add_argument('--in-stock-only', action='store_true', help='Only check items currently in stock')
    parser.add_argument('--force', action='store_true', help='Re-check already stored items')
    parser.add_argument('--limit', type=int, default=0, help='Maximum items to check (0 = all)')
    parser.add_argument('--workers', type=int, default=6, help='Concurrent worker threads')
    parser.add_argument('--delay', type=float, default=0.06, help='Per-request pacing delay in seconds')
    parser.add_argument('--export-only', action='store_true', help='Only regenerate dist/liquor_ratings.js from SQLite')
    args = parser.parse_args()

    if args.export_only:
        with sqlite3.connect(DB_PATH) as db:
            ensure_schema(db)
            exported = export_ratings_js(db)
            print(f'Exported dist/liquor_ratings.js: {exported} matched items', flush=True)
        return

    refresh_ratings(
        in_stock_only=args.in_stock_only,
        force=args.force,
        limit=args.limit,
        workers=args.workers,
        delay=args.delay,
    )


if __name__ == '__main__':
    main()
