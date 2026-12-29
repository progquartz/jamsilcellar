import { SHEET_PROFILES, profileKeyForItem, renderRadarSvg } from './tasting-sheet.js?v=20261215a';
import { getMergedFlavor } from './search-filter.js?v=20261215s';
import { safeGet, safeSet } from './resilience.js?v=20261207c';

const WISHLIST_KEY = 'cellarnote-wishlist-v1';
const WISHLIST_TTL_MS = 365 * 24 * 3600 * 1000;
const CELLAR_KEY = 'cellarnote-cellar-v1';

const esc = x =>
  String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ─── 1. Wishlist Persistence (with deletion tombstones for Drive sync) ───

export function getWishlistState() {
  try {
    const raw = safeGet(WISHLIST_KEY, '');
    if (!raw) return { items: {}, deleted: {} };
    const parsed = JSON.parse(raw);
    const items = parsed?.items && typeof parsed.items === 'object' ? { ...parsed.items } : {};
    const deleted = parsed?.deleted && typeof parsed.deleted === 'object' ? { ...parsed.deleted } : {};
    const cutoff = Date.now() - WISHLIST_TTL_MS;
    for (const [k, iso] of Object.entries(deleted)) {
      const t = Date.parse(String(iso || ''));
      if (!Number.isFinite(t) || t < cutoff) delete deleted[k];
    }
    return { items, deleted };
  } catch {
    return { items: {}, deleted: {} };
  }
}

export function setWishlistState(state) {
  const clean = {
    items: state?.items && typeof state.items === 'object' ? state.items : {},
    deleted: state?.deleted && typeof state.deleted === 'object' ? state.deleted : {},
  };
  safeSet(WISHLIST_KEY, JSON.stringify(clean));
  return clean;
}

export function getWishlistSet() {
  return new Set(Object.keys(getWishlistState().items));
}

const WISH_PRICE_KEY = 'cellarnote-wish-prices-v1';

function readWishPriceMap() {
  try {
    const raw = safeGet(WISH_PRICE_KEY, '');
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getWishlistSavedPrice(id) {
  const map = readWishPriceMap();
  return Number(map[String(id || '')] || 0) || 0;
}

export function toggleWishlistItem(id, currentPrice = 0) {
  const key = String(id || '');
  if (!key) return false;
  const st = getWishlistState();
  const prices = readWishPriceMap();
  const now = new Date().toISOString();
  if (st.items[key]) {
    delete st.items[key];
    st.deleted[key] = now;
    if (key in prices) {
      delete prices[key];
      safeSet(WISH_PRICE_KEY, JSON.stringify(prices));
    }
    setWishlistState(st);
    return false;
  }
  st.items[key] = now;
  delete st.deleted[key];
  if (Number(currentPrice) > 0) {
    prices[key] = Number(currentPrice);
    safeSet(WISH_PRICE_KEY, JSON.stringify(prices));
  }
  setWishlistState(st);
  return true;
}

export function mergeWishlistStates(localSt, remoteSt) {
  const toMs = iso => {
    const t = Date.parse(String(iso || ''));
    return Number.isFinite(t) ? t : 0;
  };
  const items = { ...(remoteSt?.items || {}) };
  for (const [k, iso] of Object.entries(localSt?.items || {})) {
    if (toMs(iso) >= toMs(items[k])) items[k] = iso;
  }
  const deleted = { ...(remoteSt?.deleted || {}) };
  for (const [k, iso] of Object.entries(localSt?.deleted || {})) {
    if (toMs(iso) >= toMs(deleted[k])) deleted[k] = iso;
  }
  for (const [k, delIso] of Object.entries({ ...deleted })) {
    const addMs = toMs(items[k]);
    const delMs = toMs(delIso);
    if (addMs && delMs >= addMs) {
      delete items[k];
    } else if (addMs > delMs) {
      delete deleted[k];
    }
  }
  return { items, deleted };
}

// ─── 1.5 Owned Cellar ("내가 가진 술") Persistence (with qty & Drive sync) ───

export function getCellarState() {
  try {
    const raw = safeGet(CELLAR_KEY, '');
    if (!raw) return { items: {}, deleted: {} };
    const parsed = JSON.parse(raw);
    const items = {};
    if (parsed?.items && typeof parsed.items === 'object') {
      for (const [k, v] of Object.entries(parsed.items)) {
        const qty = Math.max(0, Math.min(99, Math.round(Number(v?.qty ?? v) || 0)));
        if (qty > 0) {
          items[String(k)] = {
            qty,
            updatedAt: typeof v?.updatedAt === 'string' && v.updatedAt ? v.updatedAt : new Date().toISOString(),
          };
        }
      }
    }
    const deleted = parsed?.deleted && typeof parsed.deleted === 'object' ? { ...parsed.deleted } : {};
    const cutoff = Date.now() - WISHLIST_TTL_MS;
    for (const [k, iso] of Object.entries(deleted)) {
      const t = Date.parse(String(iso || ''));
      if (!Number.isFinite(t) || t < cutoff) delete deleted[k];
    }
    return { items, deleted };
  } catch {
    return { items: {}, deleted: {} };
  }
}

export function setCellarState(state) {
  const clean = {
    items: state?.items && typeof state.items === 'object' ? state.items : {},
    deleted: state?.deleted && typeof state.deleted === 'object' ? state.deleted : {},
  };
  safeSet(CELLAR_KEY, JSON.stringify(clean));
  return clean;
}

export function getCellarMap() {
  const st = getCellarState();
  const map = new Map();
  for (const [k, v] of Object.entries(st.items)) {
    if (v?.qty > 0) map.set(String(k), v);
  }
  return map;
}

export function getCellarQty(id) {
  const key = String(id || '');
  if (!key) return 0;
  return Number(getCellarState().items[key]?.qty || 0);
}

export function setCellarItemQty(id, nextQty) {
  const key = String(id || '');
  if (!key) return 0;
  const st = getCellarState();
  const now = new Date().toISOString();
  const clamped = Math.max(0, Math.min(99, Math.round(Number(nextQty) || 0)));
  if (clamped <= 0) {
    delete st.items[key];
    st.deleted[key] = now;
    setCellarState(st);
    return 0;
  }
  st.items[key] = { qty: clamped, updatedAt: now };
  delete st.deleted[key];
  setCellarState(st);
  return clamped;
}

export function adjustCellarItemQty(id, delta) {
  const cur = getCellarQty(id);
  return setCellarItemQty(id, cur + (Number(delta) || 0));
}

export function mergeCellarStates(localSt, remoteSt) {
  const toMs = iso => {
    const t = Date.parse(String(iso || ''));
    return Number.isFinite(t) ? t : 0;
  };
  const items = { ...(remoteSt?.items || {}) };
  for (const [k, v] of Object.entries(localSt?.items || {})) {
    if (toMs(v?.updatedAt) >= toMs(items[k]?.updatedAt)) items[k] = v;
  }
  const deleted = { ...(remoteSt?.deleted || {}) };
  for (const [k, iso] of Object.entries(localSt?.deleted || {})) {
    if (toMs(iso) >= toMs(deleted[k])) deleted[k] = iso;
  }
  for (const [k, delIso] of Object.entries({ ...deleted })) {
    const addMs = toMs(items[k]?.updatedAt);
    const delMs = toMs(delIso);
    if (addMs && delMs >= addMs) {
      delete items[k];
    } else if (addMs > delMs) {
      delete deleted[k];
    }
  }
  return { items, deleted };
}

// ─── 2. Personal Taste Profile & Match % Engine ───

function splitAromas(str) {
  return String(str || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

export function buildUserTasteProfile(notes, byId, { wishlistIds = [] } = {}) {
  const list = Array.isArray(notes) ? notes : [];
  const wishList = Array.isArray(wishlistIds) ? wishlistIds : [];
  const uniqueWines = new Set();
  let starSum = 0;
  let starCnt = 0;
  let priceSum = 0;
  let priceCnt = 0;

  const kindCounts = new Map();
  const countryCounts = new Map();
  const kindAffinity = new Map();
  const countryAffinity = new Map();
  const grapeAffinity = new Map();
  const aromaPref = new Map(); // aroma -> { weight, posCount, total }
  const profileBuckets = new Map(); // profileId -> { count, axisSums: {}, axisCounts: {} }

  // First pass: compute user's personal average rating for mean-centering
  for (const n of list) {
    const w = byId.get(String(n.wine));
    if (w) uniqueWines.add(String(w.id));
    const stars = Number(n.stars);
    if (Number.isFinite(stars) && stars > 0) {
      starSum += stars;
      starCnt++;
    }
    const price = Number(n.price || w?.price || 0);
    if (price > 0) {
      priceSum += price;
      priceCnt++;
    }
  }
  const avgStars = starCnt ? starSum / starCnt : 3.5;

  // Second pass: accumulate mean-centered + absolute preference signals
  for (const n of list) {
    const w = byId.get(String(n.wine));
    const stars = Number(n.stars);
    const hasStar = Number.isFinite(stars) && stars > 0;
    // Blend absolute score (stars - 3.2) with personal mean-centered delta (stars - avgStars)
    // so generous raters (mostly 4.5~5.0) still distinguish their true favorites from average picks
    const absDelta = hasStar ? stars - 3.2 : 0.25;
    const relDelta = hasStar && starCnt >= 2 ? stars - avgStars : 0;
    const prefDelta = starCnt >= 2 ? absDelta * 0.55 + relDelta * 0.45 : absDelta;
    const posWeight = hasStar ? Math.max(0, stars - 3.0) : 0.4;

    const kind = w?.kind || n.kind || '';
    if (kind && kind !== '미확인') {
      kindCounts.set(kind, (kindCounts.get(kind) || 0) + 1);
      const [s, c] = kindAffinity.get(kind) || [0, 0];
      kindAffinity.set(kind, [s + prefDelta, c + 1]);
    }
    const country = w?.country || '';
    if (country && country !== '미확인') {
      countryCounts.set(country, (countryCounts.get(country) || 0) + 1);
      const [s, c] = countryAffinity.get(country) || [0, 0];
      countryAffinity.set(country, [s + prefDelta, c + 1]);
    }
    const grapes = w?.grapes || '';
    if (grapes && grapes !== '미확인') {
      const [s, c] = grapeAffinity.get(grapes) || [0, 0];
      grapeAffinity.set(grapes, [s + prefDelta, c + 1]);
    }

    for (const a of splitAromas(n.aromas)) {
      const rec = aromaPref.get(a) || { weight: 0, posCount: 0, total: 0 };
      rec.weight += prefDelta;
      if (posWeight >= 0.5) rec.posCount += 1;
      rec.total += 1;
      aromaPref.set(a, rec);
    }

    const pid = n.profileType || (w ? profileKeyForItem(w) : 'wine');
    const prof = SHEET_PROFILES[pid] || SHEET_PROFILES.wine;
    const bucket = profileBuckets.get(pid) || { count: 0, axisSums: {}, axisCounts: {}, likedAxisSums: {}, likedAxisWeights: {} };
    bucket.count += 1;
    for (const row of prof.tasteRows) {
      const v = Number(n[row.key]);
      if (v >= 1 && v <= 5) {
        bucket.axisSums[row.key] = (bucket.axisSums[row.key] || 0) + v;
        bucket.axisCounts[row.key] = (bucket.axisCounts[row.key] || 0) + 1;
        if (posWeight > 0) {
          bucket.likedAxisSums[row.key] = (bucket.likedAxisSums[row.key] || 0) + v * posWeight;
          bucket.likedAxisWeights[row.key] = (bucket.likedAxisWeights[row.key] || 0) + posWeight;
        }
      }
    }
    profileBuckets.set(pid, bucket);
  }

  // Third pass: gently blend wishlisted drinks (not already reviewed) as positive taste signals
  let wishlistCount = 0;
  let wishlistAdded = 0;
  for (const rawId of wishList) {
    const wid = String(rawId);
    const w = byId.get(wid);
    if (!w) continue;
    wishlistCount++;
    if (uniqueWines.has(wid)) continue;
    wishlistAdded++;
    const prefDelta = 0.55;
    const posWeight = 0.55;
    const wPrice = Number(w.price || 0);
    if (wPrice > 0 && priceCnt < 3) {
      priceSum += wPrice;
      priceCnt++;
    }
    const kind = w.kind || '';
    if (kind && kind !== '미확인') {
      kindCounts.set(kind, (kindCounts.get(kind) || 0) + 1);
      const [s, c] = kindAffinity.get(kind) || [0, 0];
      kindAffinity.set(kind, [s + prefDelta, c + 0.6]);
    }
    const country = w.country || '';
    if (country && country !== '미확인') {
      countryCounts.set(country, (countryCounts.get(country) || 0) + 1);
      const [s, c] = countryAffinity.get(country) || [0, 0];
      countryAffinity.set(country, [s + prefDelta, c + 0.6]);
    }
    const grapes = w.grapes || '';
    if (grapes && grapes !== '미확인') {
      const [s, c] = grapeAffinity.get(grapes) || [0, 0];
      grapeAffinity.set(grapes, [s + prefDelta, c + 0.6]);
    }
    const merged = getMergedFlavor(w, null, true);
    if (merged?.aromas?.size) {
      const topWishAromas = [...merged.aromas.entries()]
        .sort((a, b) => (b[1]?.intensity || 0) - (a[1]?.intensity || 0))
        .slice(0, 4);
      for (const [aName] of topWishAromas) {
        const rec = aromaPref.get(aName) || { weight: 0, posCount: 0, total: 0 };
        rec.weight += prefDelta * 0.8;
        rec.posCount += 0.5;
        rec.total += 0.6;
        aromaPref.set(aName, rec);
      }
    }
    const pid = profileKeyForItem(w);
    const prof = SHEET_PROFILES[pid] || SHEET_PROFILES.wine;
    const bucket = profileBuckets.get(pid) || { count: 0, axisSums: {}, axisCounts: {}, likedAxisSums: {}, likedAxisWeights: {} };
    bucket.count += 0.6;
    if (merged?.taste) {
      for (const row of prof.tasteRows) {
        const v = Number(merged.taste[row.key]?.val || 0);
        if (v >= 1 && v <= 5) {
          bucket.axisSums[row.key] = (bucket.axisSums[row.key] || 0) + v * 0.6;
          bucket.axisCounts[row.key] = (bucket.axisCounts[row.key] || 0) + 0.6;
          bucket.likedAxisSums[row.key] = (bucket.likedAxisSums[row.key] || 0) + v * posWeight;
          bucket.likedAxisWeights[row.key] = (bucket.likedAxisWeights[row.key] || 0) + posWeight;
        }
      }
    }
    profileBuckets.set(pid, bucket);
  }

  // Compute top aromas (prioritizing high-rated notes)
  const topAromas = [...aromaPref.entries()]
    .map(([name, r]) => ({ name, score: r.weight + r.posCount * 0.4, count: r.total }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || b.count - a.count)
    .slice(0, 6);

  const topKinds = [...kindCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, count]) => ({ name, count }));

  const topCountries = [...countryCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, count]) => ({ name, count }));

  // Build average & Bayesian-shrunk preferred taste centroids per profile
  const profileStats = {};
  for (const [pid, b] of profileBuckets.entries()) {
    const prof = SHEET_PROFILES[pid] || SHEET_PROFILES.wine;
    const avg = {};
    const preferred = {};
    let hasAxes = false;
    for (const row of prof.tasteRows) {
      if (b.axisCounts[row.key]) {
        avg[row.key] = Number((b.axisSums[row.key] / b.axisCounts[row.key]).toFixed(1));
        hasAxes = true;
      }
      if (b.likedAxisWeights[row.key]) {
        // Shrink small-sample axis preference toward neutral 3.0 (prior weight = 1.5)
        const wSum = b.likedAxisWeights[row.key];
        preferred[row.key] = (b.likedAxisSums[row.key] + 3.0 * 1.5) / (wSum + 1.5);
      } else if (avg[row.key]) {
        preferred[row.key] = avg[row.key];
      }
    }
    profileStats[pid] = { count: b.count, avg, preferred, hasAxes };
  }

  const primaryProfile = [...profileBuckets.entries()]
    .sort((a, b) => b[1].count - a[1].count)[0]?.[0] || 'wine';

  // Global Bayesian confidence: N / (N + 5) prevents small-sample overconfidence
  const effectiveSignals = list.length + wishlistAdded * 0.55;
  const hasTasteSignals = list.length > 0 || wishlistAdded > 0;
  const confidence = effectiveSignals / (effectiveSignals + 5);

  return {
    totalNotes: list.length,
    wishlistCount,
    wishlistAdded,
    hasTasteSignals,
    uniqueWines: uniqueWines.size,
    avgStars: starCnt ? avgStars : 0,
    avgPrice: priceCnt ? Math.round(priceSum / priceCnt) : 0,
    topKinds,
    topCountries,
    topAromas,
    kindAffinity,
    countryAffinity,
    grapeAffinity,
    aromaPref,
    profileStats,
    primaryProfile,
    confidence,
    readyForMatch: list.length >= 2 || (list.length + wishlistAdded) >= 3,
  };
}

/**
 * Compute Bayesian taste recommendation delta (calibrated to Vivino 0.1~0.2 rating equivalent:
 * roughly -20 .. +22 points at high sample confidence, shrunk by N/(N+5) for small sample sizes).
 * Returns { bonus, signalCount, confidence } so both rec(w) = value(w) + bonus and match % stay unified.
 */
export function computeTasteBonus(wine, userProfile, personalNotes = null) {
  if (!userProfile || !userProfile.hasTasteSignals || !wine) {
    return { bonus: 0, signalCount: 0, confidence: 0 };
  }
  const merged = getMergedFlavor(wine, personalNotes, true);
  const pid = profileKeyForItem(wine);
  const pStat = userProfile.profileStats[pid];

  let rawDelta = 0;
  let signalCount = 0;

  // 1. Aroma preference signal (Bayesian-smoothed by +3 prior, capped at ±10 pts)
  if (merged?.aromas?.size && userProfile.aromaPref.size) {
    let aromaSum = 0;
    let aromaHits = 0;
    for (const [name, info] of merged.aromas.entries()) {
      const pref = userProfile.aromaPref.get(name);
      if (pref) {
        const smoothed = pref.weight / (pref.total + 3);
        aromaSum += smoothed * (0.75 + info.intensity * 0.2);
        aromaHits++;
      }
    }
    if (aromaHits > 0) {
      rawDelta += Math.max(-10, Math.min(10, aromaSum * 6.5));
      signalCount += aromaHits;
    }
  }

  // 2. 5/6-axis taste profile similarity (profile-specific shrinkage, capped at ±8 pts)
  if (pStat?.hasAxes && merged?.taste) {
    let diffSum = 0;
    let axisCount = 0;
    for (const [axisKey, rec] of Object.entries(merged.taste)) {
      const prefVal = pStat.preferred[axisKey];
      if (prefVal && rec?.val >= 1 && rec?.val <= 5) {
        diffSum += Math.abs(rec.val - prefVal);
        axisCount++;
      }
    }
    if (axisCount >= 2) {
      const avgDiff = diffSum / axisCount; // 0 (exact) .. 4 (opposite)
      const profConf = pStat.count / (pStat.count + 3);
      const axisPts = (1.35 - avgDiff) * 7.5 * profConf;
      rawDelta += Math.max(-8, Math.min(8, axisPts));
      signalCount += axisCount;
    }
  }

  // 3. Kind, country & grape affinity (each smoothed by +3 prior, total capped at ±6 pts)
  let traitPts = 0;
  if (wine.kind && userProfile.kindAffinity.has(wine.kind)) {
    const [s, c] = userProfile.kindAffinity.get(wine.kind);
    traitPts += (s / (c + 3)) * 5.0;
    signalCount++;
  }
  if (wine.country && userProfile.countryAffinity.has(wine.country)) {
    const [s, c] = userProfile.countryAffinity.get(wine.country);
    traitPts += (s / (c + 3)) * 3.5;
    signalCount++;
  }
  if (wine.grapes && userProfile.grapeAffinity.has(wine.grapes)) {
    const [s, c] = userProfile.grapeAffinity.get(wine.grapes);
    traitPts += (s / (c + 3)) * 4.5;
    signalCount++;
  }
  rawDelta += Math.max(-6, Math.min(6, traitPts));

  if (signalCount === 0) return { bonus: 0, signalCount: 0, confidence: userProfile.confidence };

  const clampedRaw = Math.max(-20, Math.min(22, rawDelta));
  // Scale by global sample confidence N/(N+5) so 1-2 reviews never overfit
  const bonus = Number((clampedRaw * userProfile.confidence).toFixed(1));
  return { bonus, signalCount, confidence: userProfile.confidence };
}

/**
 * Compute personalized taste match percentage (52..99) directly from the unified Bayesian bonus.
 * Returns null if user has < 3 notes or item has insufficient signal.
 */
export function computeTasteMatch(wine, userProfile, personalNotes = null) {
  if (!userProfile?.readyForMatch || !wine) return null;
  const { bonus, signalCount } = computeTasteBonus(wine, userProfile, personalNotes);
  if (signalCount < 2) return null;
  return Math.max(52, Math.min(99, Math.round(72 + bonus * 1.25)));
}

export function renderTasteDashboard(userProfile) {
  if (!userProfile || !userProfile.hasTasteSignals) return '';
  const pid = userProfile.primaryProfile;
  const prof = SHEET_PROFILES[pid] || SHEET_PROFILES.wine;
  const pStat = userProfile.profileStats[pid];
  const radarSvg = pStat?.hasAxes ? renderRadarSvg(pStat.avg, false, prof.radarOrder) : '';

  const avgStarText = userProfile.avgStars ? userProfile.avgStars.toFixed(1) : '—';
  const avgPriceText = userProfile.avgPrice
    ? (userProfile.avgPrice >= 10000
        ? `${(userProfile.avgPrice / 10000).toFixed(userProfile.avgPrice % 10000 === 0 ? 0 : 1)}만`
        : `${userProfile.avgPrice.toLocaleString('ko-KR')}원`)
    : '—';

  const topKindName = userProfile.topKinds?.[0]?.name || '';
  const topAromaNames = (userProfile.topAromas || []).slice(0, 2).map(a => a.name);
  let headline = '나만의 취향을 기록하고 있어요';
  if (topKindName && topAromaNames.length) {
    headline = `${topKindName} 중심 · ${topAromaNames.join(', ')} 향을 즐겨요`;
  } else if (topKindName) {
    headline = `${topKindName} 위주로 즐겨 마시는 편이에요`;
  } else if (topAromaNames.length) {
    headline = `${topAromaNames.join(', ')} 계열의 향을 선호해요`;
  }

  const topAromasHtml = userProfile.topAromas.length
    ? userProfile.topAromas
        .slice(0, 6)
        .map(a => `<span class="td-tag is-aroma">${esc(a.name)}<i>${Math.max(1, Math.round(a.count))}</i></span>`)
        .join('')
    : '<span class="td-empty">시음 노트에 향을 남기면 선호 아로마가 정리됩니다</span>';

  const topKindsHtml = userProfile.topKinds
    .slice(0, 4)
    .map(k => `<span class="td-tag">${esc(k.name)}<i>${k.count}</i></span>`)
    .join('');

  const topCountriesHtml = userProfile.topCountries
    .slice(0, 4)
    .map(c => `<span class="td-tag">${esc(c.name)}<i>${c.count}</i></span>`)
    .join('');

  return `
    <details class="taste-dash" open aria-label="내 취향 프로필">
      <summary class="td-summary">
        <div class="td-title-col">
          <span class="td-eyebrow">MY PALATE</span>
          <strong class="td-headline">${esc(headline)}</strong>
        </div>
        <span class="td-toggle" aria-hidden="true"></span>
      </summary>
      <div class="td-metrics">
        <div class="td-metric"><span>기록</span><strong>${userProfile.totalNotes}건</strong></div>
        <div class="td-metric"><span>마신 술</span><strong>${userProfile.uniqueWines}종</strong></div>
        <div class="td-metric"><span>평균 별점</span><strong class="is-star">★ ${avgStarText}</strong></div>
        <div class="td-metric"><span>평균 가격</span><strong>${avgPriceText}</strong></div>
      </div>
      <div class="td-content${radarSvg ? ' has-radar' : ''}">
        <div class="td-rows">
          <div class="td-row">
            <span class="td-k">선호 향</span>
            <div class="td-v">${topAromasHtml}</div>
          </div>
          ${topKindsHtml ? `<div class="td-row"><span class="td-k">즐겨 마신 종류</span><div class="td-v">${topKindsHtml}</div></div>` : ''}
          ${topCountriesHtml ? `<div class="td-row"><span class="td-k">선호 산지</span><div class="td-v">${topCountriesHtml}</div></div>` : ''}
        </div>
        ${
          radarSvg
            ? `<div class="td-radar-clean">
                ${radarSvg}
                <span class="td-radar-cap">평균 맛 밸런스</span>
              </div>`
            : ''
        }
      </div>
    </details>
  `;
}

// ─── 3. Quick Compare (Up to 3 Bottles Side-by-Side + Overlaid Radar) ───

const COMPARE_COLORS = [
  { stroke: '#c9333f', fill: 'rgba(201,51,63,.18)', label: 'A' },
  { stroke: '#1b382a', fill: 'rgba(27,56,42,.18)', label: 'B' },
  { stroke: '#c48b28', fill: 'rgba(196,139,40,.20)', label: 'C' },
];

function polygonCoord(index, total, radius) {
  const angle = (2 * Math.PI * index) / total;
  return [115 + radius * Math.sin(angle), 108 - radius * Math.cos(angle)];
}

function renderOverlayRadarSvg(items, axes) {
  const total = axes.length;
  const polyPoints = arr => arr.map((r, i) => polygonCoord(i, total, r).map(n => n.toFixed(1)).join(',')).join(' ');
  const grids = [14, 28, 42, 56, 70]
    .map(r => `<polygon class="ts-radar-grid" points="${polyPoints(axes.map(() => r))}"/>`)
    .join('');
  const spokes = axes
    .map((_, i) => {
      const [x, y] = polygonCoord(i, total, 70);
      return `<line class="ts-radar-spoke" x1="115" y1="108" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    })
    .join('');

  const layers = items
    .map((item, idx) => {
      const c = COMPARE_COLORS[idx % COMPARE_COLORS.length];
      const vals = axes.map(k => {
        const v = Number(item.taste?.[k]?.val || 0);
        return v >= 1 && v <= 5 ? v : 0;
      });
      if (!vals.some(v => v > 0)) return '';
      const area = `<polygon points="${polyPoints(vals.map(v => (v > 0 ? v * 14 : 7)))}" fill="${c.fill}" stroke="${c.stroke}" stroke-width="2.2" stroke-linejoin="round"/>`;
      const dots = vals
        .map((v, i) => {
          if (v <= 0) return '';
          const [x, y] = polygonCoord(i, total, v * 14);
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" fill="${c.stroke}" stroke="#fff" stroke-width="1.2"/>`;
        })
        .join('');
      return area + dots;
    })
    .join('');

  const labels = axes
    .map((k, i) => {
      const [x, y] = polygonCoord(i, total, 90);
      return `<text class="ts-radar-label" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle">${esc(k)}</text>`;
    })
    .join('');

  return `<svg class="ts-radar cmp-radar-svg" viewBox="0 0 230 218" role="img" aria-label="비교 레이더 차트">${grids}${spokes}${layers}${labels}</svg>`;
}

export function renderCompareModalBody(items, helpers) {
  const { img, money, effectivePrice, parseVolumeMl, value, stockLabel, historyMap, userProfile, bunkerTaste, liquorProfile } = helpers;
  if (!items.length) {
    return '<p class="cmp-empty">비교할 술을 2~3종 담아주세요.</p>';
  }

  const enriched = items.map((w, idx) => {
    const notes = historyMap.get(String(w.id)) || null;
    const merged = getMergedFlavor(w, notes, true);
    const pid = profileKeyForItem(w);
    const vol = parseVolumeMl(w);
    const eff = effectivePrice(w);
    const stdVol = w.itemTp === 'LIQUOR' ? 700 : 750;
    const bt = w.itemTp === 'LIQUOR' ? null : bunkerTaste(w);
    const lp = w.itemTp === 'LIQUOR' ? liquorProfile(w) : null;
    const pairings = bt?.pairings
      ? bt.pairings.split(',').map(s => s.trim()).filter(Boolean)
      : [];
    const aromas = merged?.aromas ? [...merged.aromas.entries()].sort((a, b) => b[1].intensity - a[1].intensity).map(x => x[0]) : [];
    const matchPct = computeTasteMatch(w, userProfile, notes);
    return {
      w,
      idx,
      color: COMPARE_COLORS[idx % COMPARE_COLORS.length],
      pid,
      vol,
      eff,
      stdVol,
      valScore: value(w),
      stockText: stockLabel(w),
      alc: lp?.alc || w.alc || '',
      country: lp?.country || w.country || '',
      pairings,
      aromas,
      taste: merged?.taste || {},
      matchPct,
    };
  });

  // Check if all compared items share the same profile for overlaid radar
  const pids = new Set(enriched.map(x => x.pid));
  const sameProfile = pids.size === 1;
  const sharedProfile = SHEET_PROFILES[enriched[0].pid] || SHEET_PROFILES.wine;
  const hasAnyTaste = enriched.some(x => Object.keys(x.taste).length > 0);

  // Common aromas across all compared bottles (when >= 2 items)
  let commonAromas = [];
  if (enriched.length >= 2) {
    const firstSet = new Set(enriched[0].aromas);
    commonAromas = [...firstSet].filter(a => enriched.every(x => x.aromas.includes(a)));
  }
  const commonSet = new Set(commonAromas);

  // Find best price / best value / best rating for highlighting
  const validPrices = enriched.map(x => Number(x.eff || x.w.price) || Infinity);
  const minPrice = Math.min(...validPrices);
  const maxVal = Math.max(...enriched.map(x => x.valScore ?? -999));
  const maxRating = Math.max(...enriched.map(x => Number(x.w.rating) || 0));

  const colsHtml = enriched
    .map(item => {
      const { w, color, vol, eff, stdVol, valScore, stockText, alc, country, pairings, aromas, matchPct } = item;
      const isCheapest = enriched.length >= 2 && Number(eff || w.price) === minPrice && minPrice < Infinity;
      const isBestVal = enriched.length >= 2 && valScore != null && valScore === maxVal;
      const isBestRate = enriched.length >= 2 && Number(w.rating) > 0 && Number(w.rating) === maxRating;
      const priceHtml =
        w.discountPct >= 1
          ? `<span class="cmp-price"><span class="dc-badge">-${w.discountPct}%</span> <del>${money(w.basePrice)}</del> <strong>${money(w.price)}</strong></span>`
          : `<span class="cmp-price"><strong>${money(w.price)}</strong></span>`;
      const effHtml = vol && vol !== stdVol && eff ? `<small class="cmp-sub">${stdVol}ml 환산 ${money(eff)}</small>` : '';
      const uniqueAromas = aromas.filter(a => !commonSet.has(a)).slice(0, 6);

      return `
        <article class="cmp-col" style="--cmp-accent:${color.stroke}">
          <div class="cmp-col-top">
            <span class="cmp-letter" style="background:${color.stroke}">${color.label}</span>
            <button type="button" class="cmp-remove" data-cmp-remove="${esc(w.id)}" aria-label="${esc(w.name)} 비교에서 제거">×</button>
          </div>
          <div class="cmp-thumb">${img(w)}</div>
          <h4 class="cmp-name">${esc(w.name)}</h4>
          <small class="cmp-kind">${esc(w.kind || '')}${country ? ` · ${esc(country)}` : ''}</small>

          <div class="cmp-metrics">
            <div class="cmp-metric ${isCheapest ? 'is-win' : ''}">
              <small>가격 ${isCheapest ? '🏆 최저' : ''}</small>
              ${priceHtml}
              ${effHtml}
            </div>
            <div class="cmp-metric ${isBestRate ? 'is-win' : ''}">
              <small>공식 평점 ${isBestRate ? '🏆' : ''}</small>
              <strong>${w.rating ? `★ ${Number(w.rating).toFixed(1)}` : '미확인'}</strong>
            </div>
            <div class="cmp-metric ${isBestVal ? 'is-win' : ''}">
              <small>가성비 지수 ${isBestVal ? '🏆' : ''}</small>
              <strong>${valScore ?? '—'}</strong>
            </div>
            ${
              matchPct != null
                ? `<div class="cmp-metric"><small>내 취향 일치</small><strong class="is-match">${matchPct}%</strong></div>`
                : ''
            }
            <div class="cmp-metric"><small>재고 · 도수</small><span>${esc(stockText)}${alc ? ` · ${esc(String(alc).replace(/%?$/, '%'))}` : ''}</span></div>
          </div>

          <div class="cmp-block">
            <small>특징 향</small>
            <div class="cmp-tags">
              ${uniqueAromas.length ? uniqueAromas.map(a => `<span class="cmp-tag">${esc(a)}</span>`).join('') : '<span class="td-muted">정보 부족</span>'}
            </div>
          </div>

          ${
            pairings.length
              ? `<div class="cmp-block"><small>추천 페어링</small><div class="cmp-tags">${pairings.slice(0, 4).map(p => `<span class="cmp-tag is-pair">${esc(p)}</span>`).join('')}</div></div>`
              : ''
          }

          <button type="button" class="cmp-open-btn" data-cmp-open="${esc(w.id)}">상세 · 시음 기록 보기</button>
        </article>
      `;
    })
    .join('');

  const radarBlock =
    sameProfile && hasAnyTaste
      ? `<section class="cmp-radar-sec">
          <div class="cmp-radar-legend">
            <strong>맛 프로필 겹쳐 비교 (${sharedProfile.tasteRows.length}축)</strong>
            <div class="cmp-legend-items">
              ${enriched.map(item => `<span class="cmp-legend-item"><i style="background:${item.color.stroke}"></i>${item.color.label}. ${esc(item.w.name)}</span>`).join('')}
            </div>
          </div>
          <div class="cmp-radar-wrap">${renderOverlayRadarSvg(enriched, sharedProfile.radarOrder)}</div>
        </section>`
      : '';

  const commonBlock =
    commonAromas.length
      ? `<div class="cmp-common">
          <strong>공통 아로마</strong>
          <div class="cmp-tags">${commonAromas.slice(0, 8).map(a => `<span class="cmp-tag is-common">${esc(a)}</span>`).join('')}</div>
        </div>`
      : '';

  return `
    <div class="cmp-wrap">
      ${radarBlock}
      ${commonBlock}
      <div class="cmp-grid" style="--cmp-cols:${enriched.length}">
        ${colsHtml}
      </div>
    </div>
  `;
}
