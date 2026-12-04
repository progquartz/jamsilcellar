"""Build rule-based aroma + intensity (1~3) and 5/6-axis taste index for CellarNote detail search.

Extracts structured flavor metadata from:
  - SQLite `wine_profile` (official 4-axis + Korean tasting_note + grapes)
  - `dist/catalog.js` (`jamsil` structured `향 · ... / 맛 · ... / 여운 · ...` notes)
  - SQLite `liquor_profile` (official `aromas / tastes / finishes` + sake `sake_mv / acidity / rice_pr` + ABV)
  - High-confidence product name / style hints for spirits, liqueurs, whiskies, and sakes

Persists into SQLite `item_flavor_index` and exports compact `dist/flavor_index.js`.
"""
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sqlite3
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / 'data' / 'stock.sqlite'
TASTING_SHEET_PATH = ROOT / 'dist' / 'tasting-sheet.js'
CATALOG_PATH = ROOT / 'dist' / 'catalog.js'
LIQUOR_CATALOG_PATH = ROOT / 'dist' / 'liquor_catalog.js'
FLAVOR_INDEX_PATH = ROOT / 'dist' / 'flavor_index.js'

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS item_flavor_index(
    product_id TEXT PRIMARY KEY,
    profile_type TEXT NOT NULL,
    aromas_json TEXT NOT NULL,
    taste_json TEXT NOT NULL,
    quality INTEGER NOT NULL,
    updated_at TEXT NOT NULL
)
"""

PROFILE_SHORT = {'wine': 'w', 'whisky': 'k', 'spirits': 's', 'sake': 'j'}


def now_utc():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def load_canonical_palettes():
    """Read exact canonical aroma & taste-axis lists from dist/tasting-sheet.js."""
    js = TASTING_SHEET_PATH.read_text(encoding='utf-8')
    palettes = {}
    for pid in ('wine', 'whisky', 'spirits', 'sake'):
        m = re.search(rf"id: '{pid}',(.*?)quickPairing:", js, re.S)
        if not m:
            raise ValueError(f'Could not find profile {pid} in tasting-sheet.js')
        blk = m.group(1)
        aromas = re.findall(r"name: '([^']+)'", blk.split('aromas: [')[1].split('tasteRows:')[0])
        axes = re.findall(r"key: '([^']+)'", blk.split('tasteRows: [')[1].split('radarOrder:')[0])
        palettes[pid] = {'aromas': aromas, 'axes': axes}
    return palettes


# Korean/English intensity & negation cues
STRONG_RE = re.compile(
    r'지배적|풍부한|풍부하|풍부함|짙은|짙게|강렬한|강렬하|강한|강하게|집중적|뚜렷한|뚜렷하|'
    r'풍성한|풍성하|진한|진하게|가득|선명한|가장\s*먼저|도드라|폭발적|확실한|두드러|'
    r'\b(?:intense|rich|dominant|heavy|bold|powerful|abundant|pronounced)\b',
    re.I,
)
SUBTLE_RE = re.compile(
    r'은은한|은은하|약간의|약간|살짝|섬세한|섬세하|뒤따라|뉘앙스|힌트|미세한|미세하|'
    r'살며시|가볍게|소량|스치|잔잔한|어렴풋|'
    r'\b(?:subtle|hint|touch\s+of|delicate|faint|light|whisper|nuance)\b',
    re.I,
)

# Boundary-aware patterns for short Korean words prone to false substring matches
EXACT_WORD_PATTERNS = {
    '배': r'(?:^|[\s,·/(\[])(?:청|서양|초록|노란|잘\s*익은\s*|달콤한\s*)?배(?:\s*향|맛|의|와|과|[,.\s)/]|$)',
    '풀': r'(?:풀\s*내음|풀\s*향|풋\s*풀|풀잎|건초|잔디|갓\s*깎은\s*풀|\bgrass(?:y)?\b|\bhay\b)',
    '굴': r'(?:굴\s*껍질|굴\s*껍데기|생굴|\boyster\b)',
    '빵': r'(?:구운\s*빵|빵\s*껍질|브리오슈|토스트|효모|이스트|비스킷|페이스트리|크루아상|\bbrioche\b|\btoast(?:ed)?\b|\byeast\b|\bbread\b)',
    '흙': r'(?:흙\s*내음|흙\s*향|젖은\s*흙|토양|어씨|버섯과\s*흙|\bearth(?:y)?\b|\bsoil\b|\bforest\s*floor\b)',
    '오이': r'(?:^|[\s,·/(\[])오이(?:\s*향|맛|의|와|과|[,.\s)/]|$)|\bcucumber\b',
    '나무': r'(?:삼나무|백단|나무\s*향|우디|우드|소나무|측백|\bwoody?\b|\bcedar\b)',
    '포도': r'(?:잘\s*익은\s*포도|포도\s*향|포도\s*알|건포도|머스캣|뮈스까|\braisin\b|\bgrape\b)',
    '꿀': r'(?:벌꿀|아카시아\s*꿀|꿀\s*향|꿀맛|꿀과|꿀의|꿀,|꿀$|\bhoney\b)',
    '돌·자갈': r'(?:부싯돌|젖은\s*돌|자갈|돌\s*내음|석회|분필|초크|슬레이트|\bflint\b|\bchalk\b|\bslate\b|\bstone\b)',
    '시가': r'(?:^|[\s,·/(\[])시가(?:\s*향|박스|의|와|과|[,.\s)/]|$)',
}

# Synonym dictionaries keyed by (profile_id, canonical_aroma_name) -> list of regex strings or literal substrings
WINE_SYNONYMS = {
    '레몬': [r'레몬', r'시트러스', r'감귤', r'\blemon\b', r'\bcitrus\b'],
    '라임': [r'라임', r'\blime\b'],
    '자몽': [r'자몽', r'\bgrapefruit\b'],
    '오렌지': [r'오렌지', r'귤', r'만다린', r'탄제린', r'유자', r'\borange\b', r'\bmandarin\b', r'\btangerine\b'],
    '사과': [r'사과', r'청사과', r'풋사과', r'\bapple\b'],
    '배': [EXACT_WORD_PATTERNS['배'], r'\bpear\b'],
    '복숭아': [r'복숭아', r'백도', r'황도', r'살구', r'핵과', r'천도', r'\bpeach\b', r'\bapricot\b', r'\bstone\s*fruit\b'],
    '청포도': [r'청포도', r'구스베리', r'머스캣', r'샤인머스캣', r'\bgooseberry\b', r'\bmuscat\b'],
    '딸기': [r'딸기', r'스트로베리', r'라즈베리', r'산딸기', r'크랜베리', r'레드커런트', r'붉은\s*(?:과일|과실|베리)', r'\bstrawberry\b', r'\braspberry\b', r'\bcranberry\b', r'\bred\s*currant\b'],
    '체리': [r'체리', r'블랙체리', r'앵두', r'\bcherry\b'],
    '블랙베리': [r'블랙베리', r'오디', r'카시스', r'까시스', r'블랙커런트', r'블루베리', r'검은\s*(?:과일|과실|베리)', r'검붉은\s*(?:과일|과실|베리)', r'\bblackberry\b', r'\bcassis\b', r'\bblackcurrant\b', r'\bblueberry\b'],
    '자두': [r'자두', r'플럼', r'서양\s*자두', r'프룬', r'말린\s*자두', r'\bplum\b', r'\bprune\b'],
    '포도': [EXACT_WORD_PATTERNS['포도'], r'건포도', r'무화과', r'말린\s*과일', r'건과일', r'\bfig\b'],
    '잼': [r'잼', r'콤포트', r'졸인\s*과일', r'과실\s*농축', r'\bjam(?:my)?\b', r'\bcompote\b'],
    '파인애플': [r'파인애플', r'열대\s*과일', r'패션프루트', r'구아바', r'\bpineapple\b', r'\bpassion\s*fruit\b', r'\btropical\b'],
    '멜론': [r'멜론', r'메론', r'수박', r'\bmelon\b'],
    '망고': [r'망고', r'리치', r'파파야', r'\bmango\b', r'\blychee\b'],
    '바나나': [r'바나나', r'\bbanana\b'],
    '흰 꽃': [r'흰\s*꽃', r'화이트\s*플라워', r'자스민', r'재스민', r'인동초', r'엘더플라워', r'오렌지\s*블라썸', r'백합', r'\bwhite\s*flower\b', r'\bwhite\s*blossom\b', r'\bjasmine\b', r'\belderflower\b'],
    '장미': [r'장미', r'로즈', r'바이올렛', r'제비꽃', r'라벤더', r'작약', r'히비스커스', r'\brose\b', r'\bviolet\b', r'\blavender\b'],
    '아카시아': [r'아카시아', r'\bacacia\b'],
    '허브': [r'허브', r'로즈마리', r'민트', r'박하', r'타임', r'세이지', r'바질', r'유칼립투스', r'오레가노', r'월계수', r'고수', r'\bherb(?:al|s)?\b', r'\bmint\b', r'\brosemary\b', r'\beucalyptus\b'],
    '채소': [r'피망', r'파프리카', r'아스파라거스', r'토마토\s*잎', r'풋고추', r'채소', r'\bbell\s*pepper\b', r'\basparagus\b', r'\bvegetal\b'],
    '풀': [EXACT_WORD_PATTERNS['풀']],
    '낙엽': [r'낙엽', r'마른\s*잎', r'담뱃잎', r'홍차', r'찻잎', r'\bdried\s*lea(?:f|ves)\b', r'\btea\b'],
    '나무': [EXACT_WORD_PATTERNS['나무']],
    '오크': [r'오크', r'배럴', r'스모크', r'스모키', r'훈연', r'구운\s*나무', r'\boak\b', r'\bsmok(?:e|y)\b'],
    '바닐라': [r'바닐라', r'\bvanilla\b'],
    '카라멜': [r'카라멜', r'캐러멜', r'토피', r'버터스카치', r'흑설탕', r'\bcaramel\b', r'\btoffee\b'],
    '꿀': [EXACT_WORD_PATTERNS['꿀'], r'밀랍'],
    '아몬드': [r'아몬드', r'견과', r'헤이즐넛', r'호두', r'넛츠', r'너티', r'마지팬', r'\balmond\b', r'\bhazelnut\b', r'\bwalnut\b', r'\bnut(?:ty|s)?\b'],
    '빵': [EXACT_WORD_PATTERNS['빵']],
    '초콜릿': [r'초콜릿', r'초콜렛', r'코코아', r'카카오', r'다크\s*초코', r'\bchocolate\b', r'\bcocoa\b'],
    '커피': [r'커피', r'모카', r'에스프레소', r'로스팅', r'\bcoffee\b', r'\bmocha\b', r'\bespresso\b'],
    '우유': [r'우유', r'버터', r'크림', r'크리미', r'요거트', r'치즈', r'유제품', r'\bbutter(?:y)?\b', r'\bcream(?:y)?\b'],
    '생강': [r'생강', r'진저', r'\bginger\b'],
    '향신료': [r'향신료', r'후추', r'페퍼', r'스파이스', r'스파이시', r'정향', r'시나몬', r'계피', r'아니스', r'감초', r'육두구', r'넛맥', r'\bspic(?:e|y)\b', r'\bpepper\b', r'\bclove\b', r'\bcinnamon\b', r'\banise\b', r'\blicorice\b'],
    '버섯': [r'버섯', r'트러플', r'트뤼프', r'송로', r'\bmushroom\b', r'\btruffle\b'],
    '흙': [EXACT_WORD_PATTERNS['흙'], r'흑연', r'연필심'],
    '굴': [EXACT_WORD_PATTERNS['굴'], r'조개'],
    '소금': [r'소금', r'짠맛', r'짭짤', r'짭조름', r'바다\s*내음', r'해풍', r'\bsal(?:t|ty|ine)\b'],
    '미네랄': [r'미네랄', r'광물', r'\bmineral(?:ity)?\b'],
    '돌·자갈': [EXACT_WORD_PATTERNS['돌·자갈']],
    '시가': [EXACT_WORD_PATTERNS['시가'], r'담배', r'타바코', r'시가박스', r'\bcigar\b', r'\btobacco\b'],
    '가죽': [r'가죽', r'레더', r'\bleather\b'],
    '종이상자': [r'종이', r'코르크', r'박스'],
}

WHISKY_SYNONYMS = {
    '몰트·곡물': [r'몰트', r'맥아', r'곡물', r'보리', r'시리얼', r'옥수수', r'비스킷', r'호밀', r'고소한', r'\bmalt\b', r'\bgrain\b', r'\bcereal\b', r'\bbarley\b'],
    '바닐라': [r'바닐라', r'커스터드', r'크림', r'버터', r'\bvanilla\b', r'\bcream\b'],
    '꿀': [EXACT_WORD_PATTERNS['꿀'], r'달콤한', r'시럽', r'메이플'],
    '카라멜': [r'카라멜', r'캐러멜', r'토피', r'버터스카치', r'흑설탕', r'설탕', r'브라운\s*슈가', r'\bcaramel\b', r'\btoffee\b'],
    '코코넛': [r'코코넛', r'\bcoconut\b'],
    '견과류': [r'견과', r'아몬드', r'헤이즐넛', r'호두', r'피칸', r'땅콩', r'\bnut(?:ty|s)?\b', r'\balmond\b', r'\bhazelnut\b'],
    '초콜릿': [r'초콜릿', r'초콜렛', r'카카오', r'코코아', r'커피', r'모카', r'에스프레소', r'\bchocolate\b', r'\bcocoa\b', r'\bcoffee\b'],
    '건포도·셰리': [r'건포도', r'셰리', r'쉐리', r'무화과', r'대추', r'자두', r'체리', r'베리', r'건과일', r'말린\s*과일', r'라즈베리', r'블랙베리', r'\bsherry\b', r'\braisin\b', r'\bdried\s*fruit\b'],
    '시트러스': [r'시트러스', r'오렌지', r'레몬', r'자몽', r'라임', r'감귤', r'마멀레이드', r'\bcitrus\b', r'\borange\b', r'\blemon\b'],
    '사과·배': [r'사과', r'청사과', EXACT_WORD_PATTERNS['배'], r'복숭아', r'살구', r'과일', r'과실', r'열대\s*과일', r'바나나', r'파인애플', r'망고', r'\bapple\b', r'\bpear\b', r'\bpeach\b'],
    '꽃·헤더': [r'꽃', r'헤더', r'플로럴', r'장미', r'라벤더', r'허브', r'민트', r'건초', r'잔디', r'\bfloral\b', r'\bheather\b', r'\bflower\b'],
    '토스트 오크': [r'오크', r'나무', r'우디', r'우드', r'토스트', r'삼나무', r'캐스크', r'참나무', r'버번\s*캐스크', r'\boak\b', r'\bwood(?:y)?\b', r'\btoast\b'],
    '시나몬': [r'시나몬', r'계피', r'정향', r'육두구', r'넛맥', r'\bcinnamon\b', r'\bclove\b', r'\bnutmeg\b'],
    '후추': [r'후추', r'페퍼', r'스파이스', r'스파이시', r'향신료', r'알싸', r'\bpepper\b', r'\bspic(?:e|y)\b'],
    '생강': [r'생강', r'진저', r'\bginger\b'],
    '피트 스모크': [r'피트', r'스모크', r'스모키', r'훈연', r'모닥불', r'연기\s*향', r'\bpeat(?:y)?\b', r'\bsmok(?:e|y)\b'],
    '요오드·정로환': [r'요오드', r'정로환', r'약품', r'소독약', r'병원', r'타르', r'해초', r'\biodine\b', r'\bmedicinal\b'],
    '바다소금': [r'바다', r'소금', r'해풍', r'짠맛', r'짭짤', r'미네랄', r'\bsea\b', r'\bsalt\b', r'\bbrine\b', r'\bmaritime\b'],
    '가죽': [r'가죽', r'레더', r'\bleather\b'],
    '시가': [EXACT_WORD_PATTERNS['시가'], r'담배', r'타바코', r'\bcigar\b', r'\btobacco\b'],
}

SPIRITS_SYNONYMS = {
    '레몬': [r'레몬', r'리몬첼로', r'시트러스', r'\blemon\b', r'\blimoncello\b'],
    '라임': [r'라임', r'\blime\b'],
    '오렌지': [r'오렌지', r'큐라소', r'코인트로', r'트리플\s*섹', r'그랑\s*마니에르', r'아페롤', r'귤', r'만다린', r'\borange\b', r'\bcuracao\b', r'\bcointreau\b', r'\btriple\s*sec\b'],
    '자몽': [r'자몽', r'\bgrapefruit\b'],
    '유자': [r'유자', r'\byuzu\b'],
    '복숭아': [r'복숭아', r'피치', r'\bpeach\b'],
    '살구': [r'살구', r'아프리콧', r'\bapricot\b'],
    '사과': [r'사과', r'청사과', r'애플', r'칼바도스', r'\bapple\b', r'\bcalvados\b'],
    '배': [EXACT_WORD_PATTERNS['배'], r'포와르', r'\bpear\b'],
    '체리': [r'체리', r'마라스키노', r'키르슈', r'\bcherry\b', r'\bmaraschino\b'],
    '자두': [r'자두', r'플럼', r'매실', r'우메', r'\bplum\b'],
    '멜론': [r'멜론', r'메론', r'미도리', r'\bmelon\b', r'\bmidori\b'],
    '수박': [r'수박', r'\bwatermelon\b'],
    '포도·머스캣': [r'포도', r'머스캣', r'꼬냑', r'코냑', r'브랜디', r'그라파', r'피스코', r'\bgrape\b', r'\bmuscat\b'],
    '건과일·무화과': [r'건포도', r'무화과', r'건과일', r'말린\s*과일', r'대추', r'\braisin\b', r'\bfig\b'],
    '딸기': [r'딸기', r'스트로베리', r'\bstrawberry\b'],
    '라즈베리': [r'라즈베리', r'샴보드', r'산딸기', r'\braspberry\b', r'\bchambord\b'],
    '블랙베리': [r'블랙베리', r'오디', r'\bblackberry\b'],
    '카시스·블루베리': [r'카시스', r'까시스', r'블루베리', r'블랙커런트', r'\bcassis\b', r'\bblueberry\b'],
    '석류·크랜베리': [r'석류', r'그레나딘', r'크랜베리', r'\bpomegranate\b', r'\bcranberry\b'],
    '파인애플': [r'파인애플', r'\bpineapple\b'],
    '망고': [r'망고', r'열대\s*과일', r'\bmango\b'],
    '리치·패션프루트': [r'리치', r'패션프루트', r'파쏘아', r'키위', r'구아바', r'\blychee\b', r'\bpassion\b'],
    '바나나': [r'바나나', r'\bbanana\b'],
    '코코넛': [r'코코넛', r'말리부', r'\bcoconut\b', r'\bmalibu\b'],
    '주니퍼': [r'주니퍼', r'노간주', r'드라이\s*진', r'런던\s*드라이', r'\bjuniper\b'],
    '로즈마리': [r'로즈마리', r'허브', r'\brosemary\b', r'\bherb\b'],
    '민트': [r'민트', r'박하', r'페퍼민트', r'크렘\s*드\s*망트', r'\bmint\b'],
    '바질·타임': [r'바질', r'타임', r'세이지', r'오레가노', r'\bbasil\b', r'\bthyme\b'],
    '솔잎·유칼립투스': [r'솔잎', r'소나무', r'유칼립투스', r'삼나무', r'\bpine\b', r'\beucalyptus\b'],
    '오이': [EXACT_WORD_PATTERNS['오이'], r'핸드릭스', r'\bhendrick\b'],
    '아가베': [r'아가베', r'데킬라', r'데낄라', r'블랑코', r'레포사도', r'아네호', r'\bagave\b', r'\btequila\b'],
    '사탕수수·당밀': [r'사탕수수', r'당밀', r'모라세스', r'화이트\s*럼', r'다크\s*럼', r'골드\s*럼', r'스파이스드\s*럼', r'\bsugarcane\b', r'\bmolasses\b'],
    '약초·비터': [r'약초', r'비터', r'아마로', r'예거', r'캄파리', r'페르넷', r'샤르트뢰즈', r'압생트', r'베네딕틴', r'베르무트', r'쑥', r'\bbitter\b', r'\bamaro\b', r'\babsinthe\b', r'\bchartreuse\b', r'\bcampari\b', r'\bjager\b'],
    '아니스·감초': [r'아니스', r'감초', r'삼부카', r'파스티스', r'우조', r'리코리스', r'팔각', r'\banise\b', r'\blicorice\b', r'\bsambuca\b', r'\bpastis\b'],
    '고수(코리앤더)': [r'고수', r'코리앤더', r'\bcoriander\b'],
    '안젤리카·뿌리': [r'안젤리카', r'뿌리', r'오리스', r'젠티안', r'\bangelica\b', r'\borris\b'],
    '녹차·홍차': [r'녹차', r'말차', r'홍차', r'얼그레이', r'티핀', r'우롱', r'찻잎', r'\bmatcha\b', r'\bgreen\s*tea\b', r'\bblack\s*tea\b', r'\bearl\s*grey\b'],
    '장미': [r'장미', r'로즈', r'\brose\b'],
    '엘더플라워': [r'엘더플라워', r'생제르맹', r'생\s*제르맹', r'흰\s*꽃', r'꽃\s*향', r'\belderflower\b', r'\bst[\-\s]?germain\b'],
    '라벤더': [r'라벤더', r'\blavender\b'],
    '바이올렛': [r'바이올렛', r'제비꽃', r'\bviolet\b'],
    '히비스커스': [r'히비스커스', r'\bhibiscus\b'],
    '자스민·오렌지꽃': [r'자스민', r'재스민', r'오렌지\s*꽃', r'오렌지\s*블라썸', r'국화', r'카모마일', r'\bjasmine\b', r'\bchamomile\b'],
    '바닐라': [r'바닐라', r'\bvanilla\b'],
    '카라멜·토피': [r'카라멜', r'캐러멜', r'토피', r'버터스카치', r'흑당', r'\bcaramel\b', r'\btoffee\b'],
    '꿀': [EXACT_WORD_PATTERNS['꿀'], r'드람부이', r'허니'],
    '크림·우유': [r'크림', r'우유', r'밀크', r'베일리스', r'아마룰라', r'요거트', r'깔루아\s*밀크', r'\bcream\b', r'\bmilk\b', r'\bbaileys\b'],
    '커피·에스프레소': [r'커피', r'에스프레소', r'모카', r'깔루아', r'티아\s*마리아', r'미스터\s*블랙', r'\bcoffee\b', r'\bespresso\b', r'\bkahlua\b'],
    '초콜릿·카카오': [r'초콜릿', r'초콜렛', r'카카오', r'코코아', r'고디바', r'모차르트', r'\bchocolate\b', r'\bcacao\b', r'\bcocoa\b'],
    '아몬드': [r'아몬드', r'아마레또', r'디사론노', r'마지팬', r'\balmond\b', r'\bamaretto\b', r'\bdisaronno\b'],
    '헤이즐넛': [r'헤이즐넛', r'프란젤리코', r'\bhazelnut\b', r'\bfrangelico\b'],
    '피스타치오·견과': [r'피스타치오', r'견과', r'호두', r'땅콩', r'밤', r'\bpistachio\b', r'\bwalnut\b', r'\bnut(?:ty|s)?\b'],
    '시나몬': [r'시나몬', r'계피', r'파이어볼', r'\bcinnamon\b'],
    '정향·카다멈': [r'정향', r'카다멈', r'카다몬', r'육두구', r'향신료', r'스파이스', r'\bclove\b', r'\bcardamom\b', r'\bspice\b'],
    '생강': [r'생강', r'진저', r'\bginger\b'],
    '후추·칠리': [r'후추', r'페퍼', r'칠리', r'고추', r'스파이시', r'\bpepper\b', r'\bchili\b'],
    '오크·나무': [r'오크', r'나무', r'우디', r'숙성', r'VSOP', r'XO', r'\boak\b', r'\bwood\b'],
    '스모크·메스칼': [r'스모크', r'스모키', r'메스칼', r'메즈칼', r'훈연', r'\bsmok(?:e|y)\b', r'\bmezcal\b'],
    '미네랄·소금': [r'미네랄', r'소금', r'짠맛', r'짭짤', r'\bmineral\b', r'\bsalt\b'],
}

SAKE_SYNONYMS = {
    '청사과': [r'청사과', r'사과', r'\bapple\b'],
    '배': [EXACT_WORD_PATTERNS['배'], r'서양배', r'\bpear\b'],
    '멜론': [r'멜론', r'메론', r'머스크멜론', r'\bmelon\b'],
    '바나나': [r'바나나', r'\bbanana\b'],
    '복숭아': [r'복숭아', r'백도', r'자두', r'살구', r'\bpeach\b'],
    '파인애플': [r'파인애플', r'열대\s*과일', r'망고', r'리치', r'시트러스', r'유자', r'레몬', r'오렌지', r'\bpineapple\b'],
    '흰 꽃': [r'흰\s*꽃', r'꽃\s*향', r'플로럴', r'벚꽃', r'자스민', r'장미', r'긴죠\s*향', r'\bfloral\b', r'\bflower\b'],
    '대나무': [r'대나무', r'죽엽', r'\bbamboo\b'],
    '허브': [r'허브', r'풀', r'민트', r'시소', r'\bherb\b'],
    '갓 지은 밥': [r'쌀', r'밥', r'곡물', r'고소한', r'야마다니시키', r'\brice\b'],
    '누룩(코지)': [r'누룩', r'코지', r'고지', r'발효', r'\bkoji\b'],
    '떡(모찌)': [r'떡', r'모찌', r'찹쌀'],
    '요거트': [r'요거트', r'요구르트', r'유산균', r'막걸리', r'니고리', r'\byogurt\b'],
    '크림·치즈': [r'크림', r'치즈', r'우유', r'부드러운\s*유제품', r'\bcream\b', r'\bcheese\b'],
    '견과류': [r'견과', r'아몬드', r'밤', r'헤이즐넛', r'호두', r'\bnut\b'],
    '삼나무(다루)': [r'삼나무', r'다루', r'히노키', r'나무', r'오크', r'우디', r'\bcedar\b', r'\bwood\b'],
    '버섯': [r'버섯', r'송이', r'트러플', r'흙\s*내음', r'\bmushroom\b'],
    '카라멜·꿀': [r'카라멜', r'꿀', r'흑설탕', r'달콤한', r'고슈', r'\bcaramel\b', r'\bhoney\b'],
    '향신료': [r'향신료', r'스파이스', r'스파이시', r'후추', r'생강', r'팔각', r'화자오', r'백주', r'고량', r'\bspic(?:e|y)\b'],
    '미네랄': [r'미네랄', r'청량', r'깔끔', r'맑은', r'\bmineral\b'],
}

SYNONYM_MAP = {
    'wine': WINE_SYNONYMS,
    'whisky': WHISKY_SYNONYMS,
    'spirits': SPIRITS_SYNONYMS,
    'sake': SAKE_SYNONYMS,
}

# Precompile regexes for fast deterministic extraction
COMPILED_SYNONYMS = {}
for pid, smap in SYNONYM_MAP.items():
    COMPILED_SYNONYMS[pid] = {
        name: [re.compile(pat, re.I) for pat in pats]
        for name, pats in smap.items()
    }

NEGATION_BY_AROMA = {
    '오크': re.compile(r'오크.{0,12}(?:않|없|미사용)|언오크|스테인리스\s*만|\bunoaked\b', re.I),
    '토스트 오크': re.compile(r'오크.{0,12}(?:않|없)|스테인리스', re.I),
    '피트 스모크': re.compile(r'논\s*피트|피트.{0,10}(?:없|않|전혀)|\bunpeated\b', re.I),
}

WHISKY_NAME_HINTS = (
    '위스키', 'whisky', 'whiskey', '조니워커', '발베니', '맥캘란', '글렌피딕', '글렌리벳',
    '글렌알라키', '글렌드로낙', '글렌그란트', '잭다니엘', '잭 다니엘', '젠틀맨 잭', '짐빔',
    '와일드터키', '와일드 터키', '메이커스', '제임슨', '산토리', '히비키', '야마자키', '하쿠슈',
    '탈리스커', '라가불린', '아드벡', '라프로익', '시바스', '발렌타인', '로얄살루트', '몽키숄더',
    '버팔로', '듀어스', '에반 윌리엄스', '우드포드', '노브크릭', '싱글몰트', '버번', '스카치',
    '러셀', '불렛', '부쉬밀', '카발란', '페이머스', '올드파', '커티삭',
)


def profile_for_item(item):
    cat = item.get('category') or 'wine'
    if cat == 'whisky':
        return 'whisky'
    if cat == 'spirits':
        return 'spirits'
    if cat == 'sake':
        return 'sake'
    if cat == 'etc':
        hay = f"{item.get('kind') or ''} {item.get('name') or ''} {item.get('en') or ''}".lower()
        if any(k in hay for k in WHISKY_NAME_HINTS):
            return 'whisky'
        if any(k in hay for k in ('사케', '일본술', '백주', '고량주', 'sake', '준마이')):
            return 'sake'
        return 'spirits'
    return 'wine'


def split_clauses(text):
    if not text:
        return []
    # Split on sentence breaks and Korean clause separators while keeping context intact
    parts = re.split(r'[.!?\n;/]+|(?<=[가-힣])(?:이며|으며|하며|면서|지만|으나)\s+', text)
    return [p.strip() for p in parts if p and p.strip()]


def extract_aromas_from_sections(profile_id, sections, canonical_aromas):
    """
    sections: list of (section_name, text, base_weight)
      section_name in ('nose', 'palate', 'finish', 'note', 'name')
    Returns list of [aroma_index, intensity(1..3)] sorted by intensity desc, index asc.
    """
    compiled = COMPILED_SYNONYMS[profile_id]
    hits = {}  # aroma_name -> {'max_int': int, 'sections': set}

    for sec_name, raw_text, default_int in sections:
        if not raw_text:
            continue
        clauses = split_clauses(raw_text)
        for clause in clauses:
            is_strong = bool(STRONG_RE.search(clause))
            is_subtle = bool(SUBTLE_RE.search(clause))
            if is_strong and not is_subtle:
                c_int = 3
            elif is_subtle and not is_strong:
                c_int = 1
            else:
                c_int = default_int

            for aroma_name in canonical_aromas:
                pats = compiled.get(aroma_name)
                if not pats:
                    continue
                neg = NEGATION_BY_AROMA.get(aroma_name)
                if neg and neg.search(clause):
                    continue
                if any(p.search(clause) for p in pats):
                    rec = hits.setdefault(aroma_name, {'max_int': 0, 'sections': set()})
                    if c_int > rec['max_int']:
                        rec['max_int'] = c_int
                    rec['sections'].add(sec_name)

    out = []
    idx_map = {name: i for i, name in enumerate(canonical_aromas)}
    for aroma_name, rec in hits.items():
        intensity = rec['max_int']
        # Boost to 3 if confirmed across 2+ tasting sections (e.g., nose + palate)
        real_secs = rec['sections'] - {'name'}
        if len(real_secs) >= 2 and intensity < 3:
            intensity = 3
        out.append([idx_map[aroma_name], max(1, min(3, intensity))])

    out.sort(key=lambda pair: (-pair[1], pair[0]))
    return out


def clamp_1_5(val):
    if val is None or val <= 0:
        return 0
    return max(1, min(5, int(round(val))))


def parse_wine_finish(text):
    if not text:
        return 0
    if re.search(r'매우\s*긴\s*(?:여운|피니시)|아주\s*긴\s*(?:여운|피니시)|끝없는\s*여운|오래도록\s*(?:남|지속)', text):
        return 5
    if re.search(r'긴\s*(?:여운|피니시)|여운도?\s*긴|여운이\s*(?:길|오래|훌륭|인상적)|피니시도?\s*(?:길|훌륭|오래)|오래\s*지속|long\s*finish', text, re.I):
        return 4
    if re.search(r'미디엄\s*(?:피니시|여운)|적당한\s*(?:여운|피니시)|중간\s*(?:여운|피니시)|부드러운\s*(?:여운|피니시)|깔끔한\s*(?:여운|피니시)|좋은\s*피니시', text):
        return 3
    if re.search(r'짧은\s*(?:여운|피니시)|가볍게\s*마무리|단순한\s*피니시', text):
        return 2
    return 0


def infer_wine_axes(wp_row, notes_text):
    """Return [당도, 산도, 타닌, 바디, 여운] (0=unknown, 1..5)."""
    sugar = clamp_1_5(wp_row[0]) if wp_row and wp_row[0] else 0
    acidity = clamp_1_5(wp_row[1]) if wp_row and wp_row[1] else 0
    tannin = clamp_1_5(wp_row[2]) if wp_row and wp_row[2] else 0
    body = clamp_1_5(wp_row[3]) if wp_row and wp_row[3] else 0
    finish = parse_wine_finish(notes_text)

    if notes_text:
        if not sugar:
            if re.search(r'매우\s*달콤|스위트|디저트\s*와인|귀부|쏘떼른|아이스와인', notes_text):
                sugar = 5
            elif re.search(r'달콤한|세미\s*스위트|기분\s*좋은\s*단맛', notes_text):
                sugar = 3
            elif re.search(r'드라이|단맛이?\s*(?:없|적)', notes_text):
                sugar = 1
        if not acidity:
            if re.search(r'풍부한\s*산도|높은\s*산도|짜릿한\s*산미|크리스피|생동감\s*있는\s*산', notes_text):
                acidity = 4
            elif re.search(r'신선한\s*산미|상쾌한\s*산미|산뜻한|적당한\s*산도|균형\s*잡힌\s*산', notes_text):
                acidity = 3
        if not tannin:
            if re.search(r'강한\s*타닌|단단한\s*타닌|탄탄한\s*타닌|구조감\s*있는\s*타닌', notes_text):
                tannin = 4
            elif re.search(r'부드러운\s*타닌|실크\s*같은\s*타닌|섬세한\s*타닌', notes_text):
                tannin = 3
        if not body:
            if re.search(r'풀\s*바디|묵직한\s*바디|풍부한\s*바디|진한\s*바디', notes_text):
                body = 4
            elif re.search(r'미디엄\s*풀|중간\s*이상의\s*바디', notes_text):
                body = 4
            elif re.search(r'미디엄\s*바디|바디감은?\s*미디엄|중간\s*바디', notes_text):
                body = 3
            elif re.search(r'라이트\s*바디|가벼운\s*바디|가볍고\s*산뜻', notes_text):
                body = 2

    return [sugar, acidity, tannin, body, finish]


def infer_whisky_axes(aroma_pairs, canonical_aromas, combined_text, name_text):
    """Return [단맛, 과일·꽃, 스파이시, 피트, 오크·바디, 여운] (0=unknown, 1..5)."""
    by_name = {canonical_aromas[idx]: inten for idx, inten in aroma_pairs}
    hay = f'{name_text} {combined_text}'.lower()

    def score_from(names, strong_re=None, low_re=None):
        vals = [by_name[n] for n in names if n in by_name]
        if vals:
            mx = max(vals)
            base = mx + (1 if len(vals) >= 2 else 0) + (1 if mx >= 2 else 0)
            if strong_re and re.search(strong_re, hay):
                base = max(base, 4)
            return min(5, max(2, base))
        if strong_re and re.search(strong_re, hay):
            return 4
        if low_re and re.search(low_re, hay):
            return 1
        return 0

    sweet = score_from(['바닐라', '꿀', '카라멜', '코코넛', '초콜릿', '건포도·셰리'], r'셰리|쉐리|포트\s*캐스크|버번', r'드라이')
    fruit = score_from(['건포도·셰리', '시트러스', '사과·배', '꽃·헤더'], r'과실향|프루티|화사한')
    spicy = score_from(['시나몬', '후추', '생강'], r'강렬한\s*스파이스|라이\s*위스키|\brye\b', r'부드러운')

    # Peat axis: calibrate carefully so non-peated whiskies stay low and Islay/heavy peat hits 4~5
    peat_vals = [by_name[n] for n in ('피트 스모크', '요오드·정로환') if n in by_name]
    if re.search(r'논\s*피트|피트.{0,10}(?:없|않)|\bunpeated\b', hay):
        peat = 1
    elif re.search(r'라프로익|아드벡|라가불린|포트샬롯|옥토모어|킬호만|빅피트|아일라|islay', hay):
        peat = 5
    elif re.search(r'탈리스커|보모어|카올일라|쿨일라|하일랜드\s*파크|조니워커\s*(?:블랙|더블블랙|그린)', hay):
        peat = 4 if peat_vals else 3
    elif peat_vals:
        mx = max(peat_vals)
        peat = {1: 2, 2: 3, 3: 4}.get(mx, 3)
    else:
        peat = 1 if combined_text else 0

    oak = score_from(['토스트 오크', '가죽', '시가', '초콜릿', '견과류'], r'더블\s*오크|올드\s*오크|풀\s*바디|묵직한|캐스크\s*스트렝스|\bcs\b')
    finish = parse_wine_finish(combined_text)
    if not finish and re.search(r'여운|피니시|오래', combined_text):
        finish = 3

    return [sweet, fruit, spicy, peat, oak, finish]


def infer_spirits_axes(aroma_pairs, canonical_aromas, combined_text, name_text, kind_text, abv):
    """Return [당도, 보태니컬, 과일·꽃, 비터, 알코올감, 여운] (0=unknown, 1..5)."""
    by_name = {canonical_aromas[idx]: inten for idx, inten in aroma_pairs}
    hay = f'{kind_text} {name_text} {combined_text}'.lower()

    is_gin = '진' in kind_text or bool(re.search(r'\bgin\b', hay))
    is_vodka = '보드카' in kind_text or 'vodka' in hay
    is_tequila = '데킬라' in kind_text or '데낄라' in hay or 'tequila' in hay or '메스칼' in hay or '호세쿠엘보' in hay or '패트론' in hay or '돈훌리오' in hay
    is_brandy = '브랜디' in kind_text or '꼬냑' in kind_text or '코냑' in hay or 'cognac' in hay or '헤네시' in hay or '레미마틴' in hay or '마르텔' in hay or '카뮤' in hay
    is_rum = '럼' in kind_text or bool(re.search(r'\brum\b', hay)) or '바카디' in hay or '하바나' in hay or '캡틴모건' in hay or '디플로마티코' in hay
    is_liqueur = '리큐르' in kind_text or 'liqueur' in hay or not (is_gin or is_vodka or is_tequila or is_brandy or is_rum)

    sweet = 0
    if is_gin or is_vodka or is_tequila:
        sweet = 2 if any(k in name_text.lower() for k in ('핑크', '피치', '베리', '딸기', '자몽', '애플', '라즈베리', '허니')) else 1
    elif any(k in hay for k in ('크림', '베일리스', '깔루아', '시럽', '초콜릿', '피치', '미도리', '카시스', '샴보드', '말리부', '리몬첼로', '아마레또', '모히토')):
        sweet = 5
    elif is_liqueur:
        sweet = 4
    elif is_rum or is_brandy:
        sweet = 3 if any(k in by_name for k in ('바닐라', '카라멜·토피', '꿀', '사탕수수·당밀')) else 2

    botanical_names = ['주니퍼', '로즈마리', '민트', '바질·타임', '솔잎·유칼립투스', '오이', '약초·비터', '아니스·감초', '고수(코리앤더)', '안젤리카·뿌리', '녹차·홍차']
    bot_hits = [by_name[n] for n in botanical_names if n in by_name]
    botanical = min(5, 2 + max(bot_hits)) if bot_hits else (4 if is_gin else 0)

    fruit_names = ['레몬', '라임', '오렌지', '자몽', '유자', '복숭아', '살구', '사과', '배', '체리', '자두', '멜론', '수박', '딸기', '라즈베리', '블랙베리', '카시스·블루베리', '석류·크랜베리', '파인애플', '망고', '리치·패션프루트', '바나나', '코코넛', '장미', '엘더플라워', '라벤더', '바이올렛', '히비스커스', '자스민·오렌지꽃']
    fr_hits = [by_name[n] for n in fruit_names if n in by_name]
    fruit = min(5, 2 + max(fr_hits)) if fr_hits else 0

    bitter = 0
    if any(k in hay for k in ('캄파리', '페르넷', '아마로', '예거', '압생트', '샤르트뢰즈', '비터')):
        bitter = 5
    elif any(k in hay for k in ('아페롤', '베르무트', '약초', '자몽', '커피', '에스프레소')):
        bitter = 4
    elif '약초·비터' in by_name or '아니스·감초' in by_name:
        bitter = 4

    alc_score = 0
    if abv and abv > 0:
        if abv <= 18:
            alc_score = 1
        elif abv <= 28:
            alc_score = 2
        elif abv <= 38:
            alc_score = 3
        elif abv <= 46:
            alc_score = 4
        else:
            alc_score = 5

    finish = parse_wine_finish(combined_text)
    if not finish and is_brandy:
        finish = 4

    return [sweet, botanical, fruit, bitter, alc_score, finish]


def infer_sake_axes(aroma_pairs, canonical_aromas, combined_text, name_text, lp_row):
    """Return [단맛, 향화려함, 산미, 감칠맛, 바디, 여운] (0=unknown, 1..5)."""
    by_name = {canonical_aromas[idx]: inten for idx, inten in aroma_pairs}
    hay = f'{name_text} {combined_text}'.lower()

    rice_pr = lp_row[7] if lp_row else None
    sake_mv = lp_row[8] if lp_row else None
    acidity_raw = lp_row[9] if lp_row else None

    sweet = 0
    if sake_mv is not None:
        if sake_mv >= 5:
            sweet = 1
        elif sake_mv >= 2:
            sweet = 2
        elif sake_mv >= -1:
            sweet = 3
        elif sake_mv >= -4:
            sweet = 4
        else:
            sweet = 5
    elif '아마구치' in hay or '달콤' in hay or '스위트' in hay:
        sweet = 4
    elif '카라구치' in hay or '드라이' in hay:
        sweet = 2

    aroma_rich = 0
    if rice_pr is not None and rice_pr > 0:
        if rice_pr <= 40:
            aroma_rich = 5
        elif rice_pr <= 50:
            aroma_rich = 4
        elif rice_pr <= 60:
            aroma_rich = 3
        else:
            aroma_rich = 2
    elif '다이긴죠' in hay or '다이긴조' in hay:
        aroma_rich = 4
    elif '긴죠' in hay or '긴조' in hay:
        aroma_rich = 3
    elif any(n in by_name for n in ('청사과', '멜론', '배', '바나나', '복숭아', '파인애플', '흰 꽃')):
        aroma_rich = 4

    acid = 0
    if acidity_raw:
        m = re.search(r'(\d+(?:\.\d+)?)', str(acidity_raw))
        if m:
            av = float(m.group(1))
            if av <= 1.1:
                acid = 2
            elif av <= 1.4:
                acid = 3
            elif av <= 1.7:
                acid = 4
            else:
                acid = 5

    umami = 0
    if any(n in by_name for n in ('갓 지은 밥', '누룩(코지)', '떡(모찌)', '버섯', '견과류')):
        umami = 4
    elif '준마이' in hay or '키모토' in hay or '야마하이' in hay:
        umami = 4

    body = 0
    if '니고리' in hay or '풀바디' in hay or '묵직' in hay:
        body = 4
    elif '드라이' in hay or '카라구치' in hay or '깔끔' in hay:
        body = 2

    finish = parse_wine_finish(combined_text)
    if not finish and ('키레' in hay or '깔끔' in hay):
        finish = 2

    return [sweet, aroma_rich, acid, umami, body, finish]


def parse_jamsil_sections(notes_text):
    """Parse structured jamsil notes: '향 · ... / 맛 · ... / 여운 · ...'."""
    if not notes_text:
        return []
    out = []
    if '향 ·' in notes_text or '맛 ·' in notes_text or '여운 ·' in notes_text:
        for seg in notes_text.split('/'):
            seg = seg.strip()
            if seg.startswith('향'):
                out.append(('nose', re.sub(r'^향\s*·?\s*', '', seg), 2))
            elif seg.startswith('맛'):
                out.append(('palate', re.sub(r'^맛\s*·?\s*', '', seg), 2))
            elif seg.startswith('여운'):
                out.append(('finish', re.sub(r'^여운\s*·?\s*', '', seg), 2))
            else:
                out.append(('note', seg, 2))
    else:
        out.append(('note', notes_text, 2))
    return out


def _extract_vivino_id(url):
    if not url or 'vivino.com' not in str(url):
        return None
    m = re.search(r'/w/(\d+)', str(url))
    return m.group(1) if m else None


def extract_vivino_aromas(flavors_json, total_mentions, canonical_aromas):
    """Convert Vivino community canonical mention counts into [aroma_idx, intensity(1..3)] pairs."""
    if not flavors_json or (total_mentions or 0) < 5:
        return []
    try:
        items = json.loads(flavors_json)
    except Exception:
        return []
    if not items:
        return []
    idx_map = {name: i for i, name in enumerate(canonical_aromas)}
    mapped_sum = sum(int(c) for _, c in items if int(c) > 0) or 1
    out = []
    for rank, (name, raw_cnt) in enumerate(items[:10]):
        cnt = int(raw_cnt or 0)
        if name not in idx_map or cnt < 2:
            continue
        share = cnt / mapped_sum
        if cnt >= 5 and (rank < 2 or share >= 0.16):
            inten = 3
        elif cnt >= 3 and (rank < 5 or share >= 0.07):
            inten = 2
        elif share >= 0.03 or cnt >= 4:
            inten = 1
        else:
            continue
        out.append([idx_map[name], inten])
    return out


def blend_wine_aromas(bb_pairs, viv_pairs):
    """Blend Bottle Bunker note aromas with Vivino community aromas."""
    if not viv_pairs:
        return bb_pairs
    if not bb_pairs:
        return viv_pairs
    merged = {}
    bb_map = {i: v for i, v in bb_pairs}
    viv_map = {i: v for i, v in viv_pairs}
    for i in set(bb_map) | set(viv_map):
        bv = bb_map.get(i, 0)
        vv = viv_map.get(i, 0)
        if bv and vv:
            # Confirmed by both official note and Vivino community reviews
            merged[i] = min(3, max(bv, vv) + (1 if bv >= 2 and vv >= 2 else 0))
        elif vv:
            merged[i] = vv
        else:
            # Official-only aroma (cap at 2 if Vivino had rich reviews without mentioning it)
            merged[i] = min(bv, 2)
    pairs = [[i, v] for i, v in merged.items()]
    pairs.sort(key=lambda p: (-p[1], -(1 if p[0] in viv_map else 0), p[0]))
    return pairs[:14]


def _extract_code(w):
    if w.get('source') == 'official':
        return str(w['id']).removeprefix('official-')
    url = w.get('url') or ''
    if 'item_cd=' in url:
        q = parse_qs(urlsplit(url).query).get('item_cd', [''])[0]
        if q.isdigit():
            return q
    return ''


def _parse_float(val):
    if val is None or val == '':
        return None
    m = re.search(r'(\d+(?:\.\d+)?)', str(val))
    return float(m.group(1)) if m else None


def build():
    palettes = load_canonical_palettes()
    wines = json.loads(CATALOG_PATH.read_text(encoding='utf-8').strip().removeprefix('window.CATALOG=').removesuffix(';'))
    liquors = json.loads(LIQUOR_CATALOG_PATH.read_text(encoding='utf-8').strip().removeprefix('window.LIQUOR_CATALOG=').removesuffix(';'))

    with sqlite3.connect(DB_PATH) as db:
        db.execute(SCHEMA_SQL)
        wp_map = {
            row[0]: row[1:]
            for row in db.execute(
                'SELECT item_code, sugar, acidity, tannin, body, tasting_note, pairings, grapes, alcohol FROM wine_profile'
            )
        }
        lp_map = {
            row[0]: row[1:]
            for row in db.execute(
                'SELECT item_code, aromas, tastes, finishes, country, region, alcohol, sake_yn, rice_pr, sake_mv, acidity, distillery, dist_desc FROM liquor_profile'
            )
        }
        vt_exists = db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='vivino_taste'").fetchone()
        vt_map = {}
        if vt_exists:
            vt_map = {
                row[0]: row[1:]
                for row in db.execute(
                    "SELECT vivino_id, sweetness, acidity, tannin, intensity, structure_count, total_mentions, flavors_json FROM vivino_taste WHERE status='ok'"
                )
            }

        stamp = now_utc()
        db_rows = []
        js_items = {}
        stats = {k: {'total': 0, 'with_aromas': 0, 'with_taste': 0, 'q3': 0, 'q2': 0, 'q1': 0} for k in ('wine', 'whisky', 'spirits', 'sake')}

        # 1. Process wines (Bottle Bunker official + jamsil notes + Vivino community tastes)
        wine_aromas_canon = palettes['wine']['aromas']
        for w in wines:
            pid = str(w['id'])
            code = _extract_code(w)
            wp = wp_map.get(code) if code else None
            wp_note = (wp[4] or '').strip() if wp else ''
            cat_note = (w.get('notes') or '').strip()
            vid = _extract_vivino_id(w.get('ratingUrl'))
            vt = vt_map.get(vid) if vid else None

            sections = []
            if wp_note:
                sections.append(('note', wp_note, 2))
            if cat_note:
                sections.extend(parse_jamsil_sections(cat_note))

            combined_text = ' '.join(t for _, t, _ in sections)
            bb_aromas = extract_aromas_from_sections('wine', sections, wine_aromas_canon) if sections else []
            viv_aromas = extract_vivino_aromas(vt[6], vt[5], wine_aromas_canon) if vt else []
            aroma_pairs = blend_wine_aromas(bb_aromas, viv_aromas)

            taste_vec = infer_wine_axes(wp, combined_text)
            # Fill missing 4-axis taste from Vivino community structure when available
            if vt and (vt[4] or 0) >= 5:
                v_vals = [vt[0], vt[1], vt[2], vt[3]]  # sweetness, acidity, tannin, intensity(body)
                for ax_i in range(4):
                    if taste_vec[ax_i] == 0 and v_vals[ax_i] is not None:
                        taste_vec[ax_i] = clamp_1_5(v_vals[ax_i])

            has_taste = any(v > 0 for v in taste_vec)
            if not aroma_pairs and not has_taste:
                continue

            has_bb = bool(wp or cat_note)
            has_viv = bool(viv_aromas or (vt and (vt[4] or 0) >= 5))
            quality = 3 if (has_bb and has_viv) else (2 if (has_bb or has_viv) else 1)
            stats['wine']['total'] += 1
            if aroma_pairs:
                stats['wine']['with_aromas'] += 1
            if has_taste:
                stats['wine']['with_taste'] += 1
            stats['wine'][f'q{quality}'] += 1

            entry = {'p': PROFILE_SHORT['wine'], 'q': quality}
            if aroma_pairs:
                entry['a'] = aroma_pairs
            if has_taste:
                entry['t'] = taste_vec
            js_items[pid] = entry
            db_rows.append((pid, 'wine', json.dumps(aroma_pairs), json.dumps(taste_vec), quality, stamp))

        # 2. Process liquors (whisky, spirits, sake, etc.)
        for lw in liquors:
            pid = str(lw['id'])
            code = pid.removeprefix('liquor-')
            prof = profile_for_item(lw)
            canon = palettes[prof]['aromas']
            lp = lp_map.get(code)

            sections = []
            has_official = False
            if lp:
                if (lp[0] or '').strip():
                    sections.append(('nose', lp[0], 2))
                    has_official = True
                if (lp[1] or '').strip():
                    sections.append(('palate', lp[1], 2))
                    has_official = True
                if (lp[2] or '').strip():
                    sections.append(('finish', lp[2], 2))
                    has_official = True
                if (lp[11] or '').strip() and not has_official:
                    sections.append(('note', lp[11], 1))

            name_text = f"{lw.get('name') or ''} {lw.get('en') or ''}".strip()
            kind_text = str(lw.get('kind') or '')
            # Name-level signature cues (especially helpful for liqueurs/spirits/sakes without liquor_profile)
            if name_text:
                sections.append(('name', name_text, 2 if prof == 'spirits' else 1))

            combined_text = ' '.join(t for s, t, _ in sections if s != 'name')
            aroma_pairs = extract_aromas_from_sections(prof, sections, canon)
            abv = _parse_float(lp[5]) if lp else None

            if prof == 'whisky':
                taste_vec = infer_whisky_axes(aroma_pairs, canon, combined_text, name_text)
            elif prof == 'spirits':
                taste_vec = infer_spirits_axes(aroma_pairs, canon, combined_text, name_text, kind_text, abv)
            else:
                taste_vec = infer_sake_axes(aroma_pairs, canon, combined_text, name_text, lp)

            has_taste = any(v > 0 for v in taste_vec)
            if not aroma_pairs and not has_taste:
                continue

            quality = 2 if has_official else 1
            stats[prof]['total'] += 1
            if aroma_pairs:
                stats[prof]['with_aromas'] += 1
            if has_taste:
                stats[prof]['with_taste'] += 1
            stats[prof][f'q{quality}'] += 1

            entry = {'p': PROFILE_SHORT[prof], 'q': quality}
            if aroma_pairs:
                entry['a'] = aroma_pairs
            if has_taste:
                entry['t'] = taste_vec
            js_items[pid] = entry
            db_rows.append((pid, prof, json.dumps(aroma_pairs), json.dumps(taste_vec), quality, stamp))

        db.execute('DELETE FROM item_flavor_index')
        db.executemany('INSERT OR REPLACE INTO item_flavor_index VALUES(?,?,?,?,?,?)', db_rows)
        db.commit()

    payload = {
        'meta': palettes,
        'items': js_items,
    }
    tmp = FLAVOR_INDEX_PATH.with_suffix('.tmp')
    tmp.write_text(
        'window.FLAVOR_INDEX=' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n',
        encoding='utf-8',
    )
    tmp.replace(FLAVOR_INDEX_PATH)

    size_kb = FLAVOR_INDEX_PATH.stat().st_size / 1024
    print(f'Exported {FLAVOR_INDEX_PATH.name}: {len(js_items)} indexed items ({size_kb:.1f} KB)')
    for k, st in stats.items():
        print(f'  {k:8s}: indexed={st["total"]:4d}, with_aromas={st["with_aromas"]:4d}, with_taste={st["with_taste"]:4d} (dual={st["q3"]}, official/viv={st["q2"]}, inferred={st["q1"]})')


if __name__ == '__main__':
    build()
