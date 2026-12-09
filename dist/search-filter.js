import { SHEET_PROFILES, profileKeyForItem } from './tasting-sheet.js?v=20261209b';

const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const PROFILE_SHORT_TO_ID = { w: 'wine', k: 'whisky', s: 'spirits', j: 'sake' };
const PROFILE_LABELS = {
  wine: '와인 (46향 · 5축)',
  whisky: '위스키 (20향 · 6축)',
  spirits: '스피릿 · 리큐르 (60향 · 6축)',
  sake: '사케 · 중국술 (20향 · 6축)',
};

const INTENSITY_LABELS = { 1: '은은+', 2: '보통+', 3: '강함' };

export function intensityDots(lvl) {
  const n = Math.max(1, Math.min(3, Number(lvl) || 1));
  return '●'.repeat(n) + '○'.repeat(3 - n);
}

// ─── Space-Free & Synonym-Aware Smart Search Engine ───

const SYNONYM_GROUPS = [
  // Grapes
  ['카베르네소비뇽', '카베르네쇼비뇽', '까베르네소비뇽', '까베르네쇼비뇽', '카쇼', '까쇼', 'cabernetsauvignon', 'cabsav'],
  ['소비뇽블랑', '쇼비뇽블랑', '쇼블', '소블', 'sauvignonblanc', 'savblanc'],
  ['샤르도네', '샤도네이', '샤도네', 'chardonnay'],
  ['피노누아', '피노누와', '피노노아', '삐노누아', 'pinotnoir'],
  ['피노그리지오', '피노그리', 'pinotgrigio', 'pinotgris'],
  ['메를로', '멜롯', '멀롯', 'merlot'],
  ['시라', '쉬라즈', '시라즈', '쉬라', 'syrah', 'shiraz'],
  ['리슬링', 'riesling'],
  ['모스카토', '모스까또', '머스캣', '뮈스까', 'moscato', 'muscat'],
  ['말벡', '말백', 'malbec'],
  ['산지오베제', '산지오베세', 'sangiovese'],
  ['네비올로', 'nebbiolo'],
  ['그르나슈', '그르나쉬', '가르나차', 'grenache', 'garnacha'],
  ['템프라니요', '템프라니오', 'tempranillo'],
  ['진판델', '프리미티보', 'zinfandel', 'primitivo'],
  ['카르메네르', '까르메네르', 'carmenere'],
  ['게뷔르츠트라미너', '게뷔르츠', 'gewurztraminer'],
  ['비오니에', 'viognier'],
  ['슈냉블랑', 'cheninblanc'],
  ['세미용', 'semillon'],
  ['알바리뇨', 'albarino'],
  // Wine & Liquor Styles
  ['샴페인', '샹파뉴', 'champagne'],
  ['스파클링', '스파클링와인', 'sparkling', '브륏', '브뤼', 'brut'],
  ['프로세코', '프로세꼬', 'prosecco'],
  ['까바', '카바', 'cava'],
  ['크레망', 'cremant'],
  ['포트와인', '포트', 'port', 'porto'],
  ['내추럴', '내츄럴', '내추럴와인', 'natural'],
  ['싱글몰트', '싱몰', 'singlemalt'],
  ['블렌디드', '블렌디드위스키', 'blended'],
  ['버번', '버본', 'bourbon'],
  ['라이위스키', 'rye'],
  ['피트', '피트위스키', '스모키', 'peat', 'peated', 'islay', '아일라'],
  ['셰리', '쉐리', '셰리캐스크', '쉐리캐스크', 'sherry'],
  ['꼬냑', '코냑', 'cognac'],
  ['브랜디', 'brandy'],
  ['데킬라', '테킬라', '데낄라', 'tequila'],
  ['메스칼', '메즈칼', 'mezcal'],
  ['리큐르', '리큐어', 'liqueur'],
  ['준마이다이긴죠', '준마이다이긴조', '준다이', 'junmaidaiginjo'],
  ['다이긴죠', '다이긴조', 'daiginjo'],
  ['준마이긴죠', '준마이긴조', 'junmaiginjo'],
  ['준마이', 'junmai'],
  ['혼죠조', '혼조조', 'honjozo'],
  ['고량주', '백주', '바이주', 'baijiu'],
  // Countries & Regions
  ['프랑스', 'france', 'french'],
  ['보르도', 'bordeaux'],
  ['부르고뉴', '버건디', 'bourgogne', 'burgundy'],
  ['이탈리아', '이태리', 'italy', 'italian'],
  ['토스카나', '투스카니', 'tuscany', 'toscana'],
  ['피에몬테', 'piedmont', 'piemonte'],
  ['미국', 'usa', 'unitedstates', 'california', '캘리포니아'],
  ['나파밸리', '나파벨리', '나파', 'napavalley', 'napa'],
  ['칠레', 'chile', 'chilean'],
  ['스페인', 'spain', 'spanish', '리오하', 'rioja'],
  ['뉴질랜드', '뉴질', 'newzealand', '말보로', 'marlborough'],
  ['호주', '오스트레일리아', 'australia', '바로사', 'barossa'],
  ['아르헨티나', 'argentina', '멘도사', 'mendoza'],
  ['독일', 'germany', '모젤', 'mosel'],
  ['포르투갈', 'portugal'],
  ['남아공', '남아프리카', '남아프리카공화국', 'southafrica'],
  ['일본', '재팬', 'japan', 'japanese'],
  ['스코틀랜드', '스카치', 'scotland', 'scotch'],
  ['아일랜드', '아이리시', '아이리쉬', 'ireland', 'irish'],
  // Wine & Regional Appellations / Famous Producers
  ['샤블리', 'chablis'],
  ['소테른', 'sauternes'],
  ['바롤로', 'barolo'],
  ['바르바레스코', 'barbaresco'],
  ['브루넬로', 'bdm', 'brunello'],
  ['키안티', 'chianti'],
  ['아마로네', 'amarone'],
  ['보졸레', 'beaujolais'],
  ['산세르', '상세르', 'sancerre'],
  ['알자스', 'alsace'],
  ['그랑크뤼', 'grandcru'],
  ['리제르바', '리세르바', 'riserva', 'reserva'],
  ['몽테스알파', '몽알', 'montes'],
  ['케이머스', 'caymus'],
  ['실버오크', 'silveroak'],
  ['디코이', 'decoy'],
  ['브레드앤버터', '브버', 'breadbutter'],
  ['빌라엠', '빌엠', 'villam'],
  ['펜폴즈', 'penfolds'],
  ['투핸즈', 'twohands'],
  ['김크로포드', 'kimcrawford'],
  ['오이스터베이', 'oysterbay'],
  ['루이로드레', '크리스탈', 'louisroederer'],
  ['볼랭저', 'bollinger'],
  ['파이퍼하이직', 'piperheidsieck'],
  // Popular Brands & Abbreviations
  ['조니워커', '조니', 'johnniewalker'],
  ['맥캘란', '맥칼란', 'macallan'],
  ['발베니', 'balvenie'],
  ['글렌피딕', '글피', 'glenfiddich'],
  ['글렌리벳', '글리', 'glenlivet'],
  ['글렌모렌지', '글렌모란지', '글모', 'glenmorangie'],
  ['글렌드로낙', '글드', 'glendronach'],
  ['글렌파클라스', '글파', 'glenfarclas'],
  ['라가불린', '라가', 'lagavulin'],
  ['아드벡', '아드백', 'ardbeg'],
  ['라프로익', '라프로이그', '라프', 'laphroaig'],
  ['탈리스커', '탈리스카', 'talisker'],
  ['스프링뱅크', '스뱅', 'springbank'],
  ['부나하벤', 'bunnahabhain'],
  ['보모어', 'bowmore'],
  ['카발란', 'kavalan'],
  ['아벨라워', 'aberlour'],
  ['달모어', 'dalmore'],
  ['오반', 'oban'],
  ['하이랜드파크', '하팍', 'highlandpark'],
  ['히비키', 'hibiki'],
  ['야마자키', 'yamazaki'],
  ['하쿠슈', 'hakushu'],
  ['와일드터키', '와터', 'wildturkey'],
  ['메이커스마크', '메막', 'makersmark'],
  ['버팔로트레이스', '버트', 'buffalotrace'],
  ['우드포드리저브', '우포', 'woodford'],
  ['러셀리저브', '러셀', 'russells'],
  ['포로지스', '포로', 'fourroses'],
  ['노브크릭', 'knobcreek'],
  ['잭다니엘', '잭다니엘스', 'jackdaniels'],
  ['짐빔', 'jimbeam'],
  ['모엣샹동', '모엣', '모에샹동', 'moetchandon', 'moet'],
  ['뵈브클리코', '뵈브', 'veuveclicquot'],
  ['돔페리뇽', '돔페', 'domperignon'],
  ['크루그', '크뤼그', 'krug'],
  ['클라우디베이', '클베', 'cloudybay'],
  ['덕혼', 'duckhorn'],
  ['오퍼스원', 'opusone'],
  ['닷사이', 'dassai'],
  ['쿠보타', '구보타', 'kubota'],
  ['하카이산', 'hakkaisan'],
  ['헤네시', 'hennessy'],
  ['레미마틴', 'remymartin'],
  ['마르텔', 'martell'],
  ['봄베이사파이어', '봄베이', 'bombay'],
  ['핸드릭스', 'hendricks'],
  ['탱커레이', 'tanqueray'],
  ['몽키47', 'monkey47'],
  ['로쿠진', 'roku'],
  ['호세쿠엘보', '호세', 'josecuervo'],
  ['돈훌리오', 'donjulio'],
  ['패트론', 'patron'],
  ['바카디', 'bacardi'],
  ['캡틴모건', 'captainmorgan'],
  ['예거마이스터', '예거', 'jagermeister'],
  ['캄파리', 'campari'],
  ['아페롤', 'aperol'],
  ['깔루아', 'kahlua'],
  ['베일리스', 'baileys'],
  ['말리부', 'malibu'],
  ['디사론노', '아마레토', 'disaronno', 'amaretto'],
];

const CHOSEONG_LIST = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const JUNGSEONG_LIST = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
const JONGSEONG_LIST = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const CHO_FOLD_INDEX = { 1: 15, 4: 16, 8: 17, 10: 9, 13: 12 }; // ㄲ->ㅋ, ㄸ->ㅌ, ㅃ->ㅍ, ㅆ->ㅅ, ㅉ->ㅈ
const JUNG_FOLD_INDEX = { 1: 5, 3: 5, 6: 4, 7: 5, 10: 5, 12: 8, 15: 5, 17: 13 }; // ㅐ/ㅒ/ㅖ/ㅙ/ㅞ->ㅔ, ㅕ->ㅓ, ㅛ->ㅗ, ㅠ->ㅜ
const CHO_CHAR_FOLD = { 'ㄲ': 'ㅋ', 'ㄸ': 'ㅌ', 'ㅃ': 'ㅍ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' };
const PURE_CHOSEONG_RE = /^[ㄱ-ㅎ]{2,}$/;

function toFoldedJamo(str) {
  const norm = normalizeSearchText(str);
  let out = '';
  for (let i = 0; i < norm.length; i++) {
    const code = norm.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const offset = code - 0xac00;
      const cho = Math.floor(offset / 588);
      const jung = Math.floor((offset % 588) / 28);
      const jong = offset % 28;
      out += CHOSEONG_LIST[cho] + JUNGSEONG_LIST[jung] + JONGSEONG_LIST[jong];
    } else {
      out += norm[i];
    }
  }
  return out;
}

function foldHangulPhonetics(str) {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const offset = code - 0xac00;
      const cho = Math.floor(offset / 588);
      const jung = Math.floor((offset % 588) / 28);
      const jong = offset % 28;
      const nCho = CHO_FOLD_INDEX[cho] ?? cho;
      const nJung = JUNG_FOLD_INDEX[jung] ?? jung;
      out += String.fromCharCode(0xac00 + nCho * 588 + nJung * 28 + jong);
    } else {
      out += str[i];
    }
  }
  return out;
}

function extractChoseong(str) {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const cho = Math.floor((code - 0xac00) / 588);
      const folded = CHO_FOLD_INDEX[cho] ?? cho;
      out += CHOSEONG_LIST[folded];
    } else if (code >= 0x3131 && code <= 0x314e) {
      const ch = str[i];
      out += CHO_CHAR_FOLD[ch] || ch;
    }
  }
  return out;
}

function extractWordAcronym(name) {
  const words = String(name || '')
    .replace(/[,/·()[\]\-_]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length < 2) return '';
  let acro = '';
  for (const w of words) {
    const first = w[0];
    if (first) acro += first;
  }
  return foldHangulPhonetics(acro.toLowerCase());
}

export function normalizeSearchText(str) {
  const stripped = String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s\-_·.,'"`()[\]/&]+/g, '');
  return foldHangulPhonetics(stripped);
}

const SYNONYM_LOOKUP = new Map();
const COMPOUND_KEYS = [];

for (const group of SYNONYM_GROUPS) {
  const normGroup = [...new Set(group.map(normalizeSearchText).filter(Boolean))];
  for (const term of normGroup) {
    const existing = SYNONYM_LOOKUP.get(term);
    if (existing) {
      for (const t of normGroup) existing.add(t);
    } else {
      SYNONYM_LOOKUP.set(term, new Set(normGroup));
    }
    if (term.length >= 2) COMPOUND_KEYS.push(term);
  }
}
// Sort longest-first so compound splitting matches '카베르네소비뇽' before '소비뇽'
const SORTED_COMPOUND_KEYS = [...new Set(COMPOUND_KEYS)].sort((a, b) => b.length - a.length);

function indexItem(w) {
  w._sNorm = normalizeSearchText([w.name, w.en, w.grapes, w.producer, w.kind, w.country, w.region].join(' '));
  w._sAcro = extractWordAcronym(w.name);
  w._sCho = extractChoseong(w.name || '');
}

export function prepareSearchIndex(items) {
  for (const w of items) {
    if (w) indexItem(w);
  }
}

/**
 * Compile a raw user query into an array of clause groups (AND across clauses, OR within synonyms).
 * Supports:
 * 1) Space-free & phonetic loanword normalization ('모스까또', '삐노누아', '나파벨리', '쉐리')
 * 2) Automatic word-initial acronyms ('타소블', '몽알') & Hangul choseong ('ㅂㅂㄴ', 'ㅌㅋ')
 * 3) Synonym expansion & space-free compound splitting ('칠레카쇼', '조니블랙', '쿠보타준다이')
 */
export function compileSearchQuery(rawQuery) {
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) return null;
  const rawTokens = trimmed.split(/\s+/).filter(Boolean);
  const clauses = [];

  for (const rawTok of rawTokens) {
    // Pure Hangul choseong query (e.g. 'ㅂㅂㄴ', 'ㅁㅅㅋㅌ')
    const strippedRaw = rawTok.replace(/\s+/g, '');
    if (PURE_CHOSEONG_RE.test(strippedRaw)) {
      clauses.push({ cho: extractChoseong(strippedRaw) });
      continue;
    }

    const tok = normalizeSearchText(rawTok);
    if (!tok) continue;

    // 1. Exact synonym group match
    if (SYNONYM_LOOKUP.has(tok)) {
      clauses.push([...SYNONYM_LOOKUP.get(tok)]);
      continue;
    }

    // 2. Space-free compound token splitting (e.g., '칠레카쇼' -> ['칠레', '카쇼'], '조니블랙' -> ['조니', '블랙'])
    const subParts = [];
    let rest = tok;
    let guard = 0;
    while (rest.length >= 2 && guard < 4) {
      guard++;
      let foundKey = '';
      let foundIdx = -1;
      for (const k of SORTED_COMPOUND_KEYS) {
        if (k.length < rest.length) {
          const idx = rest.indexOf(k);
          if (idx >= 0) {
            foundKey = k;
            foundIdx = idx;
            break;
          }
        }
      }
      if (!foundKey) break;
      const before = rest.slice(0, foundIdx);
      const after = rest.slice(foundIdx + foundKey.length);
      if (before) subParts.push(SYNONYM_LOOKUP.has(before) ? [...SYNONYM_LOOKUP.get(before)] : [before]);
      subParts.push([...SYNONYM_LOOKUP.get(foundKey)]);
      rest = after;
    }

    if (subParts.length > 0) {
      if (rest) {
        subParts.push(SYNONYM_LOOKUP.has(rest) ? [...SYNONYM_LOOKUP.get(rest)] : [rest]);
      }
      clauses.push({ whole: tok, parts: subParts });
    } else {
      clauses.push([tok]);
    }
  }

  return clauses.length ? clauses : null;
}

function matchAlts(hay, acro, alts) {
  for (let i = 0; i < alts.length; i++) {
    const t = alts[i];
    if (hay.includes(t)) return true;
    if (t.length >= 2 && acro && acro.includes(t)) return true;
  }
  return false;
}

export function matchesCompiledQuery(item, compiled) {
  if (!compiled) return true;
  if (item._sNorm === undefined) indexItem(item);
  const hay = item._sNorm;
  const acro = item._sAcro;
  for (const clause of compiled) {
    if (clause.cho) {
      if (!item._sCho.includes(clause.cho)) return false;
      continue;
    }
    if (Array.isArray(clause)) {
      if (!matchAlts(hay, acro, clause)) return false;
    } else {
      if (hay.includes(clause.whole) || (clause.whole.length >= 2 && acro && acro.includes(clause.whole))) continue;
      for (const partAlts of clause.parts) {
        if (!matchAlts(hay, acro, partAlts)) return false;
      }
    }
  }
  return true;
}

/**
 * Semi-global (substring) Levenshtein distance: minimum edits to match pattern `p`
 * anywhere inside text `t`. Stops early if best possible exceeds `maxDist`.
 */
function substringEditDistance(p, t, maxDist) {
  const m = p.length;
  const n = t.length;
  if (!m) return 0;
  if (!n) return m;
  let prev = new Uint16Array(n + 1);
  let curr = new Uint16Array(n + 1);
  // Row 0 is all 0s so `p` can start matching at any offset inside `t`
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = i;
    const pc = p.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = pc === t.charCodeAt(j - 1) ? 0 : 1;
      let v = prev[j - 1] + cost;
      const ins = curr[j - 1] + 1;
      const del = prev[j] + 1;
      if (ins < v) v = ins;
      if (del < v) v = del;
      curr[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  let best = maxDist + 1;
  for (let j = 0; j <= n; j++) {
    if (prev[j] < best) best = prev[j];
  }
  return best;
}

/**
 * Stage-2 typo-tolerant fuzzy fallback (Hangul Jamo + English).
 * Only called when Stage-1 exact/phonetic/synonym search returns 0 results.
 */
export function fuzzyFallbackFilter(items, rawQuery) {
  const qJamo = toFoldedJamo(rawQuery);
  if (qJamo.length < 4) return [];
  const maxDist = qJamo.length >= 12 ? 3 : qJamo.length >= 7 ? 2 : 1;
  // Fast bigram pre-filter set
  const qBigrams = [];
  for (let i = 0; i < qJamo.length - 1; i++) qBigrams.push(qJamo.slice(i, i + 2));
  const minBigramHits = Math.max(1, Math.floor(qBigrams.length * 0.35));

  const scored = [];
  for (const w of items) {
    if (!w) continue;
    if (w._sJamo === undefined) {
      w._sJamo = toFoldedJamo([w.name, w.en, w.grapes, w.producer].join(' '));
    }
    const hay = w._sJamo;
    if (!hay) continue;
    let bHits = 0;
    for (let i = 0; i < qBigrams.length; i++) {
      if (hay.includes(qBigrams[i])) bHits++;
    }
    if (bHits < minBigramHits) continue;
    const dist = substringEditDistance(qJamo, hay, maxDist);
    if (dist <= maxDist) {
      scored.push({ w, dist, bHits });
    }
  }
  scored.sort((a, b) => a.dist - b.dist || b.bHits - a.bHits);
  return scored.map(x => x.w);
}

export function profileForCategory(cat) {
  if (cat === 'whisky') return 'whisky';
  if (cat === 'spirits') return 'spirits';
  if (cat === 'sake') return 'sake';
  return 'wine';
}

export function createEmptyFlavorFilter(profileId = 'wine') {
  return {
    profileId,
    aromas: {},     // aromaName -> minIntensity (1 | 2 | 3)
    aromaMode: 'and', // 'and' | 'or'
    taste: {},      // axisKey -> Array<number> (selected levels 1..5)
    minRating: 0,
    minAbv: '',
    maxAbv: '',
    includePersonal: true,
  };
}

export function cloneFlavorFilter(f) {
  return {
    profileId: f.profileId,
    aromas: { ...(f.aromas || {}) },
    aromaMode: f.aromaMode || 'and',
    taste: Object.fromEntries(Object.entries(f.taste || {}).map(([k, arr]) => [k, [...arr]])),
    minRating: Number(f.minRating || 0),
    minAbv: f.minAbv === '' || f.minAbv == null ? '' : String(f.minAbv),
    maxAbv: f.maxAbv === '' || f.maxAbv == null ? '' : String(f.maxAbv),
    includePersonal: f.includePersonal !== false,
  };
}

export function countActiveCriteria(f) {
  if (!f) return 0;
  let n = Object.keys(f.aromas || {}).length;
  for (const vals of Object.values(f.taste || {})) {
    if (vals && vals.length) n += 1;
  }
  if (Number(f.minRating) > 0) n += 1;
  if (f.minAbv !== '' && f.minAbv != null) n += 1;
  if (f.maxAbv !== '' && f.maxAbv != null) n += 1;
  return n;
}

function splitTags(str) {
  return String(str || '').split(/[,/|·]/).map(s => s.trim()).filter(Boolean);
}

/**
 * Resolve merged aroma & taste profile for an item from window.FLAVOR_INDEX + optional user tasting notes.
 * Returns { profileId, aromas: Map<name, {intensity, mine}>, taste: Record<axisKey, {val, mine}>, quality, hasMine } | null
 */
export function getMergedFlavor(item, personalNotes = null, includePersonal = true) {
  const index = window.FLAVOR_INDEX;
  const raw = index?.items?.[String(item.id)];
  const pId = raw ? (PROFILE_SHORT_TO_ID[raw.p] || profileKeyForItem(item)) : profileKeyForItem(item);
  const meta = index?.meta?.[pId] || {
    aromas: (SHEET_PROFILES[pId]?.aromas || []).map(a => a.name),
    axes: (SHEET_PROFILES[pId]?.tasteRows || []).map(r => r.key),
  };

  const aromas = new Map();
  const taste = {};
  let quality = raw ? (raw.q || 1) : 0;

  if (raw?.a) {
    for (const pair of raw.a) {
      const name = meta.aromas[pair[0]];
      if (name) aromas.set(name, { intensity: pair[1] || 2, mine: false });
    }
  }
  if (raw?.t) {
    for (let i = 0; i < raw.t.length; i++) {
      const v = Number(raw.t[i] || 0);
      const key = meta.axes[i];
      if (key && v >= 1 && v <= 5) {
        taste[key] = { val: v, mine: false };
      }
    }
  }

  let hasMine = false;
  if (includePersonal && personalNotes && personalNotes.length) {
    // Use latest personal note first, merging all recorded aromas and latest non-empty taste axes
    const sorted = [...personalNotes].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    for (const note of sorted) {
      for (const tag of splitTags(note.aromas)) {
        const cur = aromas.get(tag);
        // Personal tasting note marks aroma strongly (intensity 3 if already present, else 2)
        aromas.set(tag, { intensity: cur ? Math.max(cur.intensity, 3) : 2, mine: true });
        hasMine = true;
      }
      if (note.taste && typeof note.taste === 'object') {
        for (const [k, rawV] of Object.entries(note.taste)) {
          const v = Number(rawV);
          if (Number.isFinite(v) && v >= 1 && v <= 5 && !taste[k]?.mine) {
            taste[k] = { val: v, mine: true };
            hasMine = true;
          }
        }
      }
    }
    if (hasMine) quality = Math.max(quality, 3);
  }

  if (!aromas.size && !Object.keys(taste).length) return null;
  return { profileId: pId, aromas, taste, quality, hasMine };
}

function parseItemAbv(item) {
  if (item.alc) {
    const m = String(item.alc).match(/(\d+(?:\.\d+)?)/);
    if (m) return Number(m[1]);
  }
  if (item.itemTp === 'LIQUOR') {
    const code = String(item.id).replace(/^liquor-/, '');
    const raw = window.LIQUOR_TASTE?.[code];
    if (raw?.al) {
      const m = String(raw.al).match(/(\d+(?:\.\d+)?)/);
      if (m) return Number(m[1]);
    }
  } else {
    let code = item.source === 'official' ? String(item.id).replace(/^official-/, '') : null;
    if (!code && item.url && item.url.includes('item_cd=')) {
      const m = item.url.match(/item_cd=(\d+)/);
      if (m) code = m[1];
    }
    const raw = code ? window.TASTE?.[code] : null;
    if (raw && !Array.isArray(raw) && raw.al) {
      const m = String(raw.al).match(/(\d+(?:\.\d+)?)/);
      if (m) return Number(m[1]);
    }
  }
  return null;
}

/**
 * Evaluate whether an item matches an active flavor filter.
 * Returns { matched, score, matchedAromas, matchedAxes, hasMine }
 */
export function evaluateFlavorMatch(item, filter, personalNotes = null) {
  if (!filter || !countActiveCriteria(filter)) {
    return { matched: true, score: 0, matchedAromas: [], matchedAxes: [], hasMine: false };
  }

  const minRating = Number(filter.minRating || 0);
  if (minRating > 0 && !(Number(item.rating) >= minRating)) {
    return { matched: false, score: 0, matchedAromas: [], matchedAxes: [], hasMine: false };
  }

  const minAbv = filter.minAbv !== '' && filter.minAbv != null ? Number(filter.minAbv) : null;
  const maxAbv = filter.maxAbv !== '' && filter.maxAbv != null ? Number(filter.maxAbv) : null;
  if (minAbv !== null || maxAbv !== null) {
    const abv = parseItemAbv(item);
    if (abv === null) return { matched: false, score: 0, matchedAromas: [], matchedAxes: [], hasMine: false };
    if (minAbv !== null && abv < minAbv) return { matched: false, score: 0, matchedAromas: [], matchedAxes: [], hasMine: false };
    if (maxAbv !== null && abv > maxAbv) return { matched: false, score: 0, matchedAromas: [], matchedAxes: [], hasMine: false };
  }

  const reqAromas = Object.entries(filter.aromas || {});
  const reqAxes = Object.entries(filter.taste || {}).filter(([, vals]) => vals && vals.length);

  if (!reqAromas.length && !reqAxes.length) {
    return { matched: true, score: 1, matchedAromas: [], matchedAxes: [], hasMine: false };
  }

  const merged = getMergedFlavor(item, personalNotes, filter.includePersonal !== false);
  if (!merged) {
    return { matched: false, score: 0, matchedAromas: [], matchedAxes: [], hasMine: false };
  }
  if (filter.profileId && merged.profileId !== filter.profileId) {
    return { matched: false, score: 0, matchedAromas: [], matchedAxes: [], hasMine: false };
  }

  let score = 0;
  const matchedAromas = [];

  if (reqAromas.length) {
    let hitCount = 0;
    for (const [name, minInt] of reqAromas) {
      const rec = merged.aromas.get(name);
      if (rec && rec.intensity >= minInt) {
        hitCount += 1;
        score += 10 + rec.intensity * 4 + (rec.mine ? 3 : 0);
        matchedAromas.push({ name, intensity: rec.intensity, mine: rec.mine });
      }
    }
    const mode = filter.aromaMode || 'and';
    if (mode === 'and' && hitCount < reqAromas.length) {
      return { matched: false, score: 0, matchedAromas: [], matchedAxes: [], hasMine: false };
    }
    if (mode === 'or' && hitCount === 0) {
      return { matched: false, score: 0, matchedAromas: [], matchedAxes: [], hasMine: false };
    }
    score += hitCount * 6;
  }

  const matchedAxes = [];
  for (const [axisKey, allowedVals] of reqAxes) {
    const rec = merged.taste[axisKey];
    if (!rec || !allowedVals.includes(rec.val)) {
      return { matched: false, score: 0, matchedAromas: [], matchedAxes: [], hasMine: false };
    }
    score += 8 + (rec.mine ? 2 : 0);
    matchedAxes.push({ key: axisKey, val: rec.val, mine: rec.mine });
  }

  score += merged.quality * 2;
  return { matched: true, score, matchedAromas, matchedAxes, hasMine: merged.hasMine };
}

function renderCircleRing() {
  return '<svg class="ts-ring-svg" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4C14 5 4 17 5 33c1 16 14 27 29 26 16-1 26-13 25-28C58 15 47 5 30 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
}

/**
 * Mount interactive Aroma & Taste Detail Search inside a <dialog>.
 */
export function openFlavorSearchDialog(dialogEl, hostEl, opts) {
  const {
    initialProfile = 'wine',
    allowProfileSwitch = false,
    filter,
    getCandidates,
    historyMap,
    onApply,
  } = opts;

  const draft = cloneFlavorFilter(filter || createEmptyFlavorFilter(initialProfile));
  draft.profileId = allowProfileSwitch ? (draft.profileId || initialProfile) : initialProfile;
  let activeCat = 'all';
  let aromaSearch = '';
  let helpOpen = false;

  function computeMatchCount() {
    const candidates = getCandidates(draft.profileId);
    let cnt = 0;
    for (const w of candidates) {
      const notes = historyMap?.get(String(w.id)) || null;
      if (evaluateFlavorMatch(w, draft, notes).matched) cnt += 1;
    }
    return { matched: cnt, total: candidates.length };
  }

  function render() {
    const profile = SHEET_PROFILES[draft.profileId] || SHEET_PROFILES.wine;
    const { matched, total } = computeMatchCount();
    const selAromas = Object.entries(draft.aromas);
    const critCount = countActiveCriteria(draft);
    const q = aromaSearch.trim().toLowerCase();

    hostEl.innerHTML = `
      <div class="fl-wrap">
        ${allowProfileSwitch ? `
          <div class="fl-prof-bar">
            ${Object.entries(PROFILE_LABELS).map(([pid, lbl]) => `
              <button type="button" class="fl-prof-btn ${draft.profileId === pid ? 'active' : ''}" data-fl-profile="${pid}">${esc(lbl)}</button>
            `).join('')}
          </div>
        ` : `
          <div class="fl-subbar">
            <span class="fl-prof-tag">${esc(PROFILE_LABELS[draft.profileId] || draft.profileId)}</span>
            <span class="fl-sub-hint">아이콘 클릭: 1회 포함 · 2회 강하게(●●●) · 3회 해제</span>
          </div>
        `}

        <section class="fl-sec">
          <div class="fl-sec-head">
            <span class="ts-tag-pill">SMELL</span>
            <strong class="fl-sec-title">원하는 향 선택</strong>
            <div class="fl-mode-group" role="group" aria-label="향 조건 결합 방식">
              <button type="button" class="fl-mode-btn ${draft.aromaMode === 'and' ? 'active' : ''}" data-fl-mode="and">모두 포함 (AND)</button>
              <button type="button" class="fl-mode-btn ${draft.aromaMode === 'or' ? 'active' : ''}" data-fl-mode="or">하나라도 (OR)</button>
            </div>
          </div>

          <div class="fl-aroma-tools">
            <div class="ts-cat-tabs fl-cat-tabs">
              ${profile.aromaCategories.map(c => `<button type="button" class="ts-cat ${activeCat === c.id ? 'active' : ''}" data-fl-cat="${c.id}">${esc(c.label)}</button>`).join('')}
            </div>
            <input type="search" id="flAromaFind" class="fl-aroma-find" value="${esc(aromaSearch)}" placeholder="향 이름 빠르게 찾기...">
          </div>

          <div class="ts-aroma-board fl-aroma-board">
            ${profile.aromas.map(a => {
              const lvl = draft.aromas[a.name] || 0;
              const hiddenByCat = activeCat !== 'all' && a.cat !== activeCat;
              const hiddenBySearch = q && !a.name.toLowerCase().includes(q);
              const hidden = hiddenByCat || hiddenBySearch;
              const icon = a.svg ? a.svg : `<span class="ts-emoji">${a.emoji}</span>`;
              const stateCls = lvl === 3 ? 'selected is-strong' : lvl > 0 ? 'selected' : '';
              return `<button type="button" class="ts-aroma ${stateCls} ${hidden ? 'is-hidden' : ''}" data-fl-aroma="${esc(a.name)}" aria-pressed="${lvl > 0}">
                ${renderCircleRing()}
                ${lvl ? `<span class="fl-lvl-tag">${lvl === 3 ? '강함' : lvl === 2 ? '보통+' : '포함'}</span>` : ''}
                <span class="ts-aroma-icon">${icon}</span>
                <span class="ts-aroma-name">${esc(a.name)}</span>
              </button>`;
            }).join('')}
          </div>

          ${selAromas.length ? `
            <div class="fl-selected-list">
              ${selAromas.map(([name, lvl]) => `
                <div class="fl-sel-chip">
                  <span class="fl-sel-name">${esc(name)}</span>
                  <span class="fl-sel-lvls">
                    ${[1, 2, 3].map(v => `<button type="button" class="fl-lvl-btn ${lvl === v ? 'active' : ''}" data-fl-set-aroma="${esc(name)}" data-fl-set-lvl="${v}">${INTENSITY_LABELS[v]}</button>`).join('')}
                  </span>
                  <button type="button" class="fl-sel-del" data-fl-del-aroma="${esc(name)}" aria-label="${esc(name)} 제거">×</button>
                </div>
              `).join('')}
            </div>
          ` : `<p class="fl-empty-hint">선택된 향이 없습니다. 위 팔레트에서 원하는 향을 클릭해 보세요.</p>`}
        </section>

        <section class="fl-sec">
          <div class="fl-sec-head">
            <span class="ts-tag-pill">TASTE</span>
            <button type="button" class="ts-help-btn ${helpOpen ? 'active' : ''}" id="flTasteHelpBtn" aria-expanded="${helpOpen}" title="맛 평가 용어 설명">?</button>
            <strong class="fl-sec-title">맛 성향 선택 (${profile.tasteRows.length}축 · 복수 단계 선택 가능)</strong>
            <button type="button" class="ts-btn-ghost" id="flClearTaste">맛 초기화</button>
          </div>

          <div class="ts-taste-help" id="flTasteHelp" ${helpOpen ? '' : 'hidden'}>
            <div class="ts-taste-help-head">
              <strong>맛 평가 항목 안내 (${profile.tasteRows.length}축)</strong>
              <button type="button" class="ts-taste-help-close" id="flTasteHelpClose">닫기</button>
            </div>
            <dl class="ts-taste-help-list">
              ${profile.tasteRows.map(row => `
                <div class="ts-taste-help-item">
                  <dt><span>${esc(row.key)}</span><small>${esc(row.low)} ↔ ${esc(row.high)}</small></dt>
                  <dd>${esc(row.desc || '')}</dd>
                </div>
              `).join('')}
            </dl>
          </div>

          <div class="fl-taste-matrix">
            ${profile.tasteRows.map(row => {
              const picked = draft.taste[row.key] || [];
              return `<div class="fl-taste-row">
                <strong class="ts-taste-key" title="${esc(row.desc || '')}">${esc(row.key)}</strong>
                <span class="ts-pole-range" aria-hidden="true">${esc(row.low)} ↔ ${esc(row.high)}</span>
                <span class="ts-pole low">${esc(row.low)}</span>
                <div class="fl-taste-lvls">
                  ${[1, 2, 3, 4, 5].map(lvl => `
                    <button type="button" class="fl-lvl-box ${picked.includes(lvl) ? 'checked' : ''}" data-fl-axis="${esc(row.key)}" data-fl-val="${lvl}" aria-pressed="${picked.includes(lvl)}">${lvl}</button>
                  `).join('')}
                </div>
                <span class="ts-pole high">${esc(row.high)}</span>
                ${picked.length ? `<button type="button" class="fl-row-clear" data-fl-clear-axis="${esc(row.key)}" title="${esc(row.key)} 해제">×</button>` : '<span class="fl-row-spacer"></span>'}
              </div>`;
            }).join('')}
          </div>
        </section>

        <section class="fl-sec fl-extra-sec">
          <div class="fl-sec-head">
            <span class="ts-tag-pill">EXTRA</span>
            <strong class="fl-sec-title">추가 조건</strong>
          </div>
          <div class="fl-extra-grid">
            <label class="fl-extra-field">
              <span>최소 평점</span>
              <select id="flMinRating">
                <option value="0" ${!draft.minRating ? 'selected' : ''}>전체</option>
                <option value="3.5" ${draft.minRating === 3.5 ? 'selected' : ''}>★ 3.5 이상</option>
                <option value="3.8" ${draft.minRating === 3.8 ? 'selected' : ''}>★ 3.8 이상</option>
                <option value="4.0" ${draft.minRating === 4.0 ? 'selected' : ''}>★ 4.0 이상</option>
                <option value="4.3" ${draft.minRating === 4.3 ? 'selected' : ''}>★ 4.3 이상</option>
                <option value="4.5" ${draft.minRating === 4.5 ? 'selected' : ''}>★ 4.5 이상</option>
              </select>
            </label>
            <label class="fl-extra-field">
              <span>도수 범위 (%)</span>
              <div class="fl-abv-pair">
                <input type="number" id="flMinAbv" min="0" max="80" step="0.5" placeholder="최소" value="${esc(draft.minAbv)}">
                <span>~</span>
                <input type="number" id="flMaxAbv" min="0" max="80" step="0.5" placeholder="최대" value="${esc(draft.maxAbv)}">
              </div>
            </label>
            <label class="fl-check-field">
              <input type="checkbox" id="flIncludePersonal" ${draft.includePersonal ? 'checked' : ''}>
              <span>내 시음 노트 기록도 검색에 포함</span>
            </label>
          </div>
        </section>

        <div class="fl-footer">
          <div class="fl-footer-info">
            <strong>${matched.toLocaleString()}종</strong> 일치 <small>(현재 목록 ${total.toLocaleString()}종 중 · 조건 ${critCount}개)</small>
          </div>
          <div class="fl-footer-actions">
            <button type="button" class="ts-btn-cancel" id="flResetAll">전체 초기화</button>
            <button type="button" class="ts-btn-save" id="flApplyBtn">${critCount ? `적용 (${matched.toLocaleString()}종 보기)` : '필터 해제'}</button>
          </div>
        </div>
      </div>
    `;
  }

  // Event delegation on hostEl
  hostEl.onclick = e => {
    const profBtn = e.target.closest('[data-fl-profile]');
    if (profBtn) {
      const next = profBtn.dataset.flProfile;
      if (next !== draft.profileId) {
        draft.profileId = next;
        draft.aromas = {};
        draft.taste = {};
        activeCat = 'all';
        aromaSearch = '';
        render();
      }
      return;
    }

    const modeBtn = e.target.closest('[data-fl-mode]');
    if (modeBtn) {
      draft.aromaMode = modeBtn.dataset.flMode;
      render();
      return;
    }

    const catBtn = e.target.closest('[data-fl-cat]');
    if (catBtn) {
      activeCat = catBtn.dataset.flCat;
      render();
      return;
    }

    const aromaBtn = e.target.closest('[data-fl-aroma]');
    if (aromaBtn) {
      const name = aromaBtn.dataset.flAroma;
      const cur = draft.aromas[name] || 0;
      if (cur === 0) draft.aromas[name] = 1;
      else if (cur < 3) draft.aromas[name] = 3;
      else delete draft.aromas[name];
      render();
      return;
    }

    const setLvlBtn = e.target.closest('[data-fl-set-aroma]');
    if (setLvlBtn) {
      draft.aromas[setLvlBtn.dataset.flSetAroma] = Number(setLvlBtn.dataset.flSetLvl);
      render();
      return;
    }

    const delBtn = e.target.closest('[data-fl-del-aroma]');
    if (delBtn) {
      delete draft.aromas[delBtn.dataset.flDelAroma];
      render();
      return;
    }

    if (e.target.closest('#flTasteHelpBtn')) {
      helpOpen = !helpOpen;
      render();
      return;
    }
    if (e.target.closest('#flTasteHelpClose')) {
      helpOpen = false;
      render();
      return;
    }

    const axisBtn = e.target.closest('[data-fl-axis]');
    if (axisBtn) {
      const k = axisBtn.dataset.flAxis;
      const v = Number(axisBtn.dataset.flVal);
      const cur = new Set(draft.taste[k] || []);
      if (cur.has(v)) cur.delete(v);
      else cur.add(v);
      if (cur.size) draft.taste[k] = [...cur].sort((a, b) => a - b);
      else delete draft.taste[k];
      render();
      return;
    }

    const clearAxisBtn = e.target.closest('[data-fl-clear-axis]');
    if (clearAxisBtn) {
      delete draft.taste[clearAxisBtn.dataset.flClearAxis];
      render();
      return;
    }

    if (e.target.closest('#flClearTaste')) {
      draft.taste = {};
      render();
      return;
    }

    if (e.target.closest('#flResetAll')) {
      const fresh = createEmptyFlavorFilter(draft.profileId);
      Object.assign(draft, fresh);
      aromaSearch = '';
      render();
      return;
    }

    if (e.target.closest('#flApplyBtn')) {
      dialogEl.close();
      onApply(cloneFlavorFilter(draft));
      return;
    }
  };

  hostEl.oninput = e => {
    if (e.target.id === 'flAromaFind') {
      aromaSearch = e.target.value;
      const q = aromaSearch.trim().toLowerCase();
      const profile = SHEET_PROFILES[draft.profileId] || SHEET_PROFILES.wine;
      hostEl.querySelectorAll('[data-fl-aroma]').forEach(btn => {
        const name = btn.dataset.flAroma;
        const item = profile.aromas.find(a => a.name === name);
        const hiddenByCat = activeCat !== 'all' && item && item.cat !== activeCat;
        const hiddenBySearch = q && !name.toLowerCase().includes(q);
        btn.classList.toggle('is-hidden', Boolean(hiddenByCat || hiddenBySearch));
      });
      return;
    }
    if (e.target.id === 'flMinAbv') {
      draft.minAbv = e.target.value;
      updateFooterCounts();
    } else if (e.target.id === 'flMaxAbv') {
      draft.maxAbv = e.target.value;
      updateFooterCounts();
    }
  };

  hostEl.onchange = e => {
    if (e.target.id === 'flMinRating') {
      draft.minRating = Number(e.target.value || 0);
      updateFooterCounts();
    } else if (e.target.id === 'flIncludePersonal') {
      draft.includePersonal = Boolean(e.target.checked);
      updateFooterCounts();
    }
  };

  function updateFooterCounts() {
    const { matched, total } = computeMatchCount();
    const critCount = countActiveCriteria(draft);
    const info = hostEl.querySelector('.fl-footer-info');
    if (info) info.innerHTML = `<strong>${matched.toLocaleString()}종</strong> 일치 <small>(현재 목록 ${total.toLocaleString()}종 중 · 조건 ${critCount}개)</small>`;
    const btn = hostEl.querySelector('#flApplyBtn');
    if (btn) btn.textContent = critCount ? `적용 (${matched.toLocaleString()}종 보기)` : '필터 해제';
  }

  render();
  dialogEl.showModal();
  hostEl.scrollTop = 0;
  dialogEl.scrollTop = 0;
}
