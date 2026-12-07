import { SHEET_PROFILES, profileKeyForItem } from './tasting-sheet.js?v=20261207e';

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
