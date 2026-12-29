import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

DEAD_KEYS = {
    'catalogReviewDate',
    'ratingScope',
    'vivinoChecked',
    'vivinoStatus',
    'reviewStage',
    'ratingDate',
    'detailsChecked',
    'dataSourceUrl',
}

# Strict standalone non-alcohol accessory detector (never matches bottle gift sets)
ACCESSORY_EXACT_RE = re.compile(
    r'^(?:'
    r'선물\s*포장\s*케이스|선물\s*케이스|기프트\s*박스|기프트\s*백|쇼핑백|종이백|와인\s*쇼핑백|'
    r'와인\s*오프너|전동\s*오프너|코르크\s*스크류|소믈리에\s*나이프|'
    r'아이스\s*버킷|와인\s*칠러|보냉백|칠링백|와인\s*스토퍼|진공\s*스토퍼|와인\s*푸어러|에어레이터|'
    r'디캔터|글라스\s*케이스'
    r')(?:\s*\([^)]*\))?$',
    re.I,
)
BOTTLE_KEEP_RE = re.compile(
    r'와인|위스키|버번|스카치|몰트|진\b|보드카|럼\b|데킬라|테킬라|사케|샴페인|브륏|모스카토|리슬링|'
    r'소비뇽|샤르도네|피노|메를로|말벡|시라|쉬라즈|템프라니요|까베르네|카베르네|브랜디|꼬냑|리큐르|막걸리|소주|맥주|'
    r'사이더|하이볼|병|캔|\+|\d+\s*ml|\d+(?:\.\d+)?\s*l\b',
    re.I,
)


def is_standalone_accessory(w):
    name = str(w.get('name') or '').strip()
    if not name:
        return False
    if ACCESSORY_EXACT_RE.match(name):
        return True
    # Also catch explicit packaging/opener items that have no alcohol/volume indicators and no ABV
    if not w.get('alc') and not w.get('vol') and not BOTTLE_KEEP_RE.search(name):
        if re.search(r'(포장\s*케이스|쇼핑백|오프너|스토퍼|코스터|얼음틀|지거|셰이커|바스푼|스트레이너)$', name):
            return True
    return False


def slim_item(w):
    out = {}
    for k, v in w.items():
        if k in DEAD_KEYS:
            continue
        if v is None or v == '':
            continue
        out[k] = v
    return out


def process_catalog_file(path, prefix, apply=False):
    if not path.exists():
        return None
    raw = path.read_text(encoding='utf-8')
    before_bytes = len(raw.encode('utf-8'))
    arr = json.loads(raw.strip().removeprefix(prefix).removesuffix(';'))
    removed = []
    cleaned = []
    for w in arr:
        if is_standalone_accessory(w):
            removed.append((w.get('id'), w.get('name'), w.get('price')))
            continue
        cleaned.append(slim_item(w))
    new_raw = prefix + json.dumps(cleaned, ensure_ascii=False, separators=(',', ':')) + ';\n'
    after_bytes = len(new_raw.encode('utf-8'))
    if apply and (after_bytes < before_bytes or removed):
        tmp = path.with_suffix('.tmp')
        tmp.write_text(new_raw, encoding='utf-8')
        tmp.replace(path)
    return {
        'file': path.name,
        'count_before': len(arr),
        'count_after': len(cleaned),
        'removed': removed,
        'before_mb': before_bytes / 1024 / 1024,
        'after_mb': after_bytes / 1024 / 1024,
    }


def check_js_syntax(dist_dir):
    js_files = [
        p for p in sorted(dist_dir.glob('*.js'))
        if p.name not in {
            'catalog.js', 'dailyshot_catalog.js', 'liquor_catalog.js',
            'partner_catalog.js', 'flavor_index.js', 'offers.js',
            'taste.js', 'liquor_taste.js', 'stock.js', 'prices.js',
            'liquor_ratings.js', 'stores.js',
        }
    ]
    failed = []
    for p in js_files:
        res = subprocess.run(['node', '--check', str(p)], capture_output=True, text=True)
        if res.returncode != 0:
            failed.append((p.name, res.stderr.strip()))
    return len(js_files), failed


def main():
    parser = argparse.ArgumentParser(description='Audit & slim Cellar Notes catalog bundles + JS syntax guard')
    parser.add_argument('--apply', action='store_true', help='Write slimmed/filtered catalogs in place')
    parser.add_argument('--root', default=str(Path(__file__).resolve().parent.parent), help='Repo root directory')
    args = parser.parse_args()

    root = Path(args.root)
    dist_dir = root / 'dist'
    targets = [
        ('catalog.js', 'window.CATALOG='),
        ('dailyshot_catalog.js', 'window.DAILYSHOT_CATALOG='),
        ('liquor_catalog.js', 'window.LIQUOR_CATALOG='),
        ('partner_catalog.js', 'window.PARTNER_CATALOG='),
    ]

    tot_before = 0.0
    tot_after = 0.0
    for fn, prefix in targets:
        info = process_catalog_file(dist_dir / fn, prefix, apply=args.apply)
        if not info:
            continue
        tot_before += info['before_mb']
        tot_after += info['after_mb']
        pct = (1 - info['after_mb'] / info['before_mb']) * 100 if info['before_mb'] > 0 else 0
        print(
            f"[{root.name}] {info['file']}: {info['before_mb']:.2f}MB -> {info['after_mb']:.2f}MB "
            f"(-{pct:.1f}%) | items: {info['count_before']} -> {info['count_after']} "
            f"(removed accessories: {len(info['removed'])})"
        )
        for rid, rname, rprice in info['removed'][:10]:
            print(f"   - removed: {rid} | {rname} ({rprice}원)")

    print(f"[{root.name}] TOTAL catalog JS: {tot_before:.2f}MB -> {tot_after:.2f}MB (saved {tot_before - tot_after:.2f}MB)")

    checked, failed = check_js_syntax(dist_dir)
    if failed:
        print(f"[{root.name}] JS SYNTAX FAIL ({len(failed)}/{checked}):")
        for fn, err in failed:
            print(f"   {fn}: {err}")
        sys.exit(1)
    print(f"[{root.name}] JS syntax check PASS ({checked} files)")


if __name__ == '__main__':
    main()
