import { AROMA_SVGS } from './doodles.js';

const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const WINE_TYPES = [
  { value: 'RED', label: 'RED' },
  { value: 'WHITE', label: 'WHITE' },
  { value: 'ROSE', label: 'ROSE' },
  { value: 'ORANGE', label: 'ORANGE' },
  { value: 'SPARKLING', label: 'SPARKLING' },
];

export const WINE_METHODS = [
  { value: 'NATURAL', label: 'NATURAL' },
  { value: 'CONVENTIONAL', label: 'CONVENTIONAL' },
];

export const WINE_COLORS = [
  { hex: '#f4f1df', name: '연한 밀짚' },
  { hex: '#ece6c5', name: '페일 레몬' },
  { hex: '#e9deaa', name: '레몬' },
  { hex: '#e8d78e', name: '라이트 골드' },
  { hex: '#ecd27d', name: '골드' },
  { hex: '#e8c451', name: '딥 골드' },
  { hex: '#e2a94d', name: '앰버' },
  { hex: '#ebb99f', name: '페일 연어' },
  { hex: '#e0898e', name: '로제 핑크' },
  { hex: '#d45f6f', name: '코랄 로제' },
  { hex: '#b3324c', name: '라이트 루비' },
  { hex: '#941e3a', name: '루비' },
  { hex: '#751530', name: '딥 루비' },
  { hex: '#55122f', name: '딥 퍼플' },
  { hex: '#8b4926', name: '타우니' },
];

const COLOR_BY_HEX = new Map(WINE_COLORS.map(c => [c.hex.toLowerCase(), c.name]));

export const AROMA_CATEGORIES = [
  { id: 'all', label: '전체' },
  { id: 'fruit', label: '과일' },
  { id: 'floral', label: '꽃·허브' },
  { id: 'sweet', label: '오크·디저트' },
  { id: 'earth', label: '미네랄·어시' },
];

export const AROMAS = [
  { name: '레몬', cat: 'fruit' },
  { name: '라임', cat: 'fruit' },
  { name: '자몽', cat: 'fruit' },
  { name: '오렌지', cat: 'fruit' },
  { name: '사과', cat: 'fruit' },
  { name: '배', cat: 'fruit' },
  { name: '복숭아', cat: 'fruit' },
  { name: '청포도', cat: 'fruit' },
  { name: '딸기', cat: 'fruit' },
  { name: '체리', cat: 'fruit' },
  { name: '블랙베리', cat: 'fruit' },
  { name: '자두', cat: 'fruit' },
  { name: '포도', cat: 'fruit' },
  { name: '잼', cat: 'fruit' },
  { name: '파인애플', cat: 'fruit' },
  { name: '멜론', cat: 'fruit' },
  { name: '망고', cat: 'fruit' },
  { name: '바나나', cat: 'fruit' },

  { name: '흰 꽃', cat: 'floral' },
  { name: '장미', cat: 'floral' },
  { name: '아카시아', cat: 'floral' },
  { name: '허브', cat: 'floral' },
  { name: '채소', cat: 'floral' },
  { name: '풀', cat: 'floral' },
  { name: '낙엽', cat: 'floral' },
  { name: '나무', cat: 'floral' },

  { name: '오크', cat: 'sweet' },
  { name: '바닐라', cat: 'sweet' },
  { name: '카라멜', cat: 'sweet' },
  { name: '꿀', cat: 'sweet' },
  { name: '아몬드', cat: 'sweet' },
  { name: '빵', cat: 'sweet' },
  { name: '초콜릿', cat: 'sweet' },
  { name: '커피', cat: 'sweet' },
  { name: '우유', cat: 'sweet' },
  { name: '생강', cat: 'sweet' },
  { name: '향신료', cat: 'sweet' },

  { name: '버섯', cat: 'earth' },
  { name: '흙', cat: 'earth' },
  { name: '굴', cat: 'earth' },
  { name: '소금', cat: 'earth' },
  { name: '미네랄', cat: 'earth' },
  { name: '돌·자갈', cat: 'earth' },
  { name: '시가', cat: 'earth' },
  { name: '가죽', cat: 'earth' },
  { name: '종이상자', cat: 'earth' },
];

export const TASTE_ROWS = [
  { key: '당도', low: '드라이', high: '달콤' },
  { key: '산도', low: '낮음', high: '높음' },
  { key: '타닌', low: '낮음', high: '높음' },
  { key: '바디', low: '라이트', high: '풀' },
  { key: '여운', low: '짧음', high: '긴' },
];

// Clockwise from top (matches the paper tasting card layout)
export const RADAR_ORDER = ['당도', '여운', '바디', '타닌', '산도'];

const QUICK_WHERE = ['집', '레스토랑', '와인바', '피크닉', '모임'];
const QUICK_WITH = ['혼자', '연인', '가족', '친구', '동료'];
const QUICK_PAIRING = ['치즈', '스테이크', '파스타', '해산물', '과일', '샤퀴테리', '디저트'];
const QUICK_NOTES = [
  '상쾌한 산미',
  '부드러운 타닌',
  '과실향 풍부',
  '밸런스 좋음',
  '여운이 길다',
  '음식과 잘 어울림',
  '가성비 최고',
  '재구매 의사 있음',
];

export function inferType(kind = '') {
  const s = String(kind || '').toUpperCase();
  if (s.includes('SPARK') || s.includes('스파클링') || s.includes('샴페인')) return 'SPARKLING';
  if (s.includes('ROSE') || s.includes('로제')) return 'ROSE';
  if (s.includes('ORANGE') || s.includes('오렌지')) return 'ORANGE';
  if (s.includes('WHITE') || s.includes('화이트')) return 'WHITE';
  if (s.includes('RED') || s.includes('레드')) return 'RED';
  return '';
}

export function inferMethod(kind = '') {
  const s = String(kind || '');
  if (s.includes('내추럴') || s.includes('내츄럴') || s.toUpperCase().includes('NATURAL')) return 'NATURAL';
  return 'CONVENTIONAL';
}

export function defaultColorForType(type) {
  if (type === 'WHITE') return '#ece6c5';
  if (type === 'SPARKLING') return '#f4f1df';
  if (type === 'ROSE') return '#e0898e';
  if (type === 'ORANGE') return '#e2a94d';
  return '#941e3a';
}

function todayISO() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function radarCoord(index, radius) {
  const angle = (2 * Math.PI * index) / 5;
  return [110 + radius * Math.sin(angle), 106 - radius * Math.cos(angle)];
}

export function renderRadarSvg(values, interactive = false) {
  const vals = RADAR_ORDER.map(k => {
    const v = Number(values[k]);
    return v >= 1 && v <= 5 ? v : 0;
  });
  const hasAny = vals.some(v => v > 0);
  if (!interactive && !hasAny) return '';

  const polyPoints = arr => arr.map((r, i) => radarCoord(i, r).map(n => n.toFixed(1)).join(',')).join(' ');
  const grids = [14, 28, 42, 56, 70]
    .map(r => `<polygon class="ts-radar-grid" points="${polyPoints([r, r, r, r, r])}"/>`)
    .join('');
  const spokes = RADAR_ORDER.map((_, i) => {
    const [x, y] = radarCoord(i, 70);
    return `<line class="ts-radar-spoke" x1="110" y1="106" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
  }).join('');

  const dataPoly = hasAny
    ? `<polygon class="ts-radar-area" points="${polyPoints(vals.map(v => v * 14))}"/>`
    : '';
  const dataDots = vals
    .map((v, i) => {
      if (v <= 0) return '';
      const [x, y] = radarCoord(i, v * 14);
      return `<circle class="ts-radar-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`;
    })
    .join('');

  const hitTargets = interactive
    ? RADAR_ORDER.map((key, i) =>
        [1, 2, 3, 4, 5]
          .map(lvl => {
            const [x, y] = radarCoord(i, lvl * 14);
            return `<circle class="ts-radar-hit" data-axis="${key}" data-level="${lvl}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9"><title>${key} ${lvl}</title></circle>`;
          })
          .join('')
      ).join('')
    : '';

  const labels = RADAR_ORDER.map((k, i) => {
    const [x, y] = radarCoord(i, 89);
    return `<text class="ts-radar-label" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle">${k}</text>`;
  }).join('');

  return `<svg class="ts-radar ${interactive ? 'is-interactive' : ''}" viewBox="0 0 220 212" role="img" aria-label="시음 오각형 차트">${grids}${spokes}${dataPoly}${dataDots}${hitTargets}${labels}</svg>`;
}

function splitTags(str) {
  return String(str || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

function renderCheckMark() {
  return '<svg class="ts-check-svg" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 10.5l4.2 4.5 8.8-10.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

function renderCircleRing() {
  return '<svg class="ts-ring-svg" viewBox="0 0 80 74" preserveAspectRatio="none" aria-hidden="true"><path d="M39 5 C61 4, 76 16, 75 37 C74 58, 58 70, 38 69 C16 68, 4 55, 6 35 C7 16, 22 6, 44 6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>';
}

export function renderSavedNote(note) {
  const stars = Number(note.stars) || 0;
  const starHtml = [1, 2, 3, 4, 5]
    .map(i => `<span class="ts-mini-star ${i <= stars ? 'on' : ''}">${i <= stars ? '★' : '☆'}</span>`)
    .join('');
  const colorName = COLOR_BY_HEX.get(String(note.color || '').toLowerCase());
  const colorPill = note.color
    ? `<span class="ts-color-chip"><i style="background:${esc(note.color)}"></i>${esc(colorName || note.color)}</span>`
    : '';
  const badges = [note.kind, note.method && note.method !== '미확인' ? note.method : '']
    .filter(Boolean)
    .map(b => `<span class="ts-badge">${esc(b)}</span>`)
    .join('');

  const metaParts = [
    note.price > 0 ? `${Number(note.price).toLocaleString('ko-KR')}원` : '',
    note.where ? `장소 · ${note.where}` : '',
    note.with ? `동반 · ${note.with}` : '',
    note.pairing ? `페어링 · ${note.pairing}` : '',
  ].filter(Boolean);

  const aromaTags = splitTags(note.aromas)
    .map(a => `<span class="ts-aroma-tag">${esc(a)}</span>`)
    .join('');

  const radar = renderRadarSvg(note, false);
  const photo = String(note.photo || '').startsWith('data:image/jpeg;base64,')
    ? `<div class="ts-polaroid"><img class="ts-saved-photo" src="${esc(note.photo)}" alt="시음 사진"></div>`
    : '';

  return `
    <article class="ts-saved-card" data-note-id="${esc(note.id)}">
      <div class="ts-saved-head">
        <div>
          <span class="ts-saved-date">${esc(note.date)}</span>
          <span class="ts-saved-no">BOTTLE NO. ${esc(note.number || '-')}</span>
          <span class="ts-saved-stars" aria-label="평점 ${stars}점">${starHtml}</span>
        </div>
        <div class="ts-saved-actions">
          <button type="button" class="ts-btn-ghost" data-edit-note="${esc(note.id)}">수정</button>
          <button type="button" class="ts-btn-ghost danger" data-delete-note="${esc(note.id)}">삭제</button>
        </div>
      </div>
      <div class="ts-saved-meta">${badges}${colorPill}${metaParts.map(p => `<span class="ts-meta-item">${esc(p)}</span>`).join('')}</div>
      <div class="ts-saved-body">
        <div class="ts-saved-left">
          ${aromaTags ? `<div class="ts-aroma-tags">${aromaTags}</div>` : ''}
          ${note.memo ? `<p class="note ts-saved-memo">${esc(note.memo)}</p>` : ''}
          ${photo}
        </div>
        ${radar ? `<div class="ts-saved-radar">${radar}</div>` : ''}
      </div>
    </article>`;
}

export function mountTastingSheet(container, { wine, nextNumber, initialNote = null, onSubmit, onCancel }) {
  const inferredType = inferType(initialNote?.kind || wine.kind);
  const state = {
    id: initialNote?.id || null,
    date: initialNote?.date || todayISO(),
    number: initialNote?.number || nextNumber,
    stars: Number(initialNote?.stars) || 4,
    name: initialNote?.name || wine.name || '',
    kind: inferredType || initialNote?.kind || wine.kind || '',
    method: initialNote?.method && initialNote.method !== '미확인' ? initialNote.method : inferMethod(wine.kind),
    grapes: initialNote?.grapes ?? wine.grapes ?? '',
    region: initialNote?.region ?? (wine.region || wine.country || ''),
    vintage: initialNote?.vintage ?? wine.vintage ?? '',
    alc: initialNote?.alc ?? wine.alc ?? '',
    price: initialNote?.price ?? wine.price ?? '',
    where: initialNote?.where || '',
    with: initialNote?.with || '',
    pairing: initialNote?.pairing || '',
    color: initialNote?.color || defaultColorForType(inferredType),
    aromas: new Set(splitTags(initialNote?.aromas)),
    aromaCat: 'all',
    taste: {
      당도: Number(initialNote?.['당도']) || 0,
      산도: Number(initialNote?.['산도']) || 0,
      타닌: Number(initialNote?.['타닌']) || 0,
      바디: Number(initialNote?.['바디']) || 0,
      여운: Number(initialNote?.['여운']) || 0,
    },
    memo: initialNote?.memo || '',
    photoDataUrl: initialNote?.photo || '',
    photoFile: null,
  };

  function buildHtml() {
    const colorName = COLOR_BY_HEX.get(String(state.color).toLowerCase()) || '직접 선택';
    const pairingSet = new Set(splitTags(state.pairing));

    return `
      <form id="taste" class="ts-card" novalidate>
        <div class="ts-ribbon" aria-hidden="true"><span>SIP BACK AND RELAX · CELLAR NOTE</span></div>
        <div class="ts-content">
          <div class="ts-topbar">
            <label class="ts-inline-field">
              <span class="ts-key">TASTING DATE</span>
              <input type="date" name="date" value="${esc(state.date)}" required>
            </label>
            <div class="ts-star-picker" role="radiogroup" aria-label="나의 평점">
              ${[1, 2, 3, 4, 5]
                .map(
                  n => `<button type="button" class="ts-star ${n <= state.stars ? 'on' : ''}" data-star="${n}" aria-label="${n}점" aria-checked="${n === state.stars}">★</button>`
                )
                .join('')}
              <span class="ts-star-score">${state.stars}.0</span>
            </div>
            <label class="ts-inline-field ts-no-field">
              <span class="ts-key">BOTTLE NO.</span>
              <input type="number" name="number" min="1" value="${esc(state.number)}" required>
            </label>
          </div>

          <div class="ts-upper">
            <div class="ts-photo-box ${state.photoDataUrl ? 'has-photo' : ''}" id="tsPhotoDrop" tabindex="0" role="button" aria-label="시음 사진 선택">
              <input type="file" accept="image/*" name="photo" id="tsPhotoInput" hidden>
              ${
                state.photoDataUrl
                  ? `<img src="${esc(state.photoDataUrl)}" alt="시음 사진 미리보기"><button type="button" class="ts-photo-clear" id="tsPhotoClear" aria-label="사진 제거">×</button>`
                  : `<div class="ts-photo-empty"><strong>사진을 넣어주세요</strong><small>클릭하거나 이미지를 끌어다 놓기</small></div>`
              }
            </div>

            <div class="ts-meta-sheet">
              <label class="ts-line">
                <span class="ts-key">NAME</span>
                <input type="text" name="name" value="${esc(state.name)}" placeholder="와인 이름">
              </label>

              <div class="ts-line ts-check-row">
                <span class="ts-key">TYPE</span>
                <div class="ts-checks">
                  ${WINE_TYPES.map(
                    t => `<button type="button" class="ts-check-btn ${state.kind === t.value ? 'checked' : ''}" data-type="${t.value}"><span class="ts-box">${renderCheckMark()}</span>${t.label}</button>`
                  ).join('')}
                </div>
              </div>

              <div class="ts-line ts-check-row">
                <span class="ts-key">METHOD</span>
                <div class="ts-checks">
                  ${WINE_METHODS.map(
                    m => `<button type="button" class="ts-check-btn ${state.method === m.value ? 'checked' : ''}" data-method="${m.value}"><span class="ts-box">${renderCheckMark()}</span>${m.label}</button>`
                  ).join('')}
                </div>
              </div>

              <label class="ts-line">
                <span class="ts-key">GRAPE</span>
                <input type="text" name="grapes" value="${esc(state.grapes)}" placeholder="품종">
              </label>

              <label class="ts-line">
                <span class="ts-key">FROM</span>
                <input type="text" name="region" value="${esc(state.region)}" placeholder="지역 · 국가">
              </label>

              <div class="ts-line-pair">
                <label class="ts-line">
                  <span class="ts-key">VINTAGE</span>
                  <input type="text" name="vintage" value="${esc(state.vintage)}" placeholder="빈티지">
                </label>
                <label class="ts-line">
                  <span class="ts-key">ALC.</span>
                  <input type="text" name="alc" value="${esc(state.alc)}" placeholder="%">
                </label>
              </div>

              <div class="ts-line-pair">
                <label class="ts-line">
                  <span class="ts-key">PRICE</span>
                  <input type="number" name="price" min="0" value="${esc(state.price)}" placeholder="원">
                </label>
                <label class="ts-line">
                  <span class="ts-key">WHERE</span>
                  <input type="text" name="where" value="${esc(state.where)}" placeholder="시음 장소">
                </label>
              </div>
              <div class="ts-quick-row">
                ${QUICK_WHERE.map(v => `<button type="button" class="ts-chip ${state.where === v ? 'on' : ''}" data-quick-where="${v}">${v}</button>`).join('')}
              </div>

              <div class="ts-line-pair">
                <label class="ts-line">
                  <span class="ts-key">WITH</span>
                  <input type="text" name="with" value="${esc(state.with)}" placeholder="함께한 사람">
                </label>
                <label class="ts-line">
                  <span class="ts-key">PAIRING</span>
                  <input type="text" name="pairing" value="${esc(state.pairing)}" placeholder="페어링 음식">
                </label>
              </div>
              <div class="ts-quick-split">
                <div class="ts-quick-row">
                  ${QUICK_WITH.map(v => `<button type="button" class="ts-chip ${state.with === v ? 'on' : ''}" data-quick-with="${v}">${v}</button>`).join('')}
                </div>
                <div class="ts-quick-row">
                  ${QUICK_PAIRING.map(v => `<button type="button" class="ts-chip ${pairingSet.has(v) ? 'on' : ''}" data-quick-pairing="${v}">${v}</button>`).join('')}
                </div>
              </div>
            </div>
          </div>

          <section class="ts-section">
            <div class="ts-section-head">
              <span class="ts-tag-pill">COLOR</span>
              <span class="ts-hint" id="tsColorLabel">${esc(colorName)}</span>
            </div>
            <div class="ts-color-bar" role="radiogroup" aria-label="와인 색상 선택">
              ${WINE_COLORS.map(
                c => `<button type="button" class="ts-swatch ${state.color.toLowerCase() === c.hex ? 'checked' : ''}" data-color="${c.hex}" title="${c.name}" aria-label="${c.name}">
                  <span class="ts-swatch-top" style="background:${c.hex}"></span>
                  <span class="ts-swatch-bot">${renderCheckMark()}</span>
                </button>`
              ).join('')}
            </div>
          </section>

          <section class="ts-section">
            <div class="ts-section-head">
              <span class="ts-tag-pill">SMELL</span>
              <span class="ts-hint" id="tsAromaCount">${state.aromas.size ? `${state.aromas.size}개 향 선택됨` : '느껴지는 향을 클릭해 동그라미 치세요'}</span>
              <div class="ts-cat-tabs">
                ${AROMA_CATEGORIES.map(c => `<button type="button" class="ts-cat ${state.aromaCat === c.id ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>`).join('')}
              </div>
            </div>
            <div class="ts-aroma-board" id="tsAromaBoard">
              ${AROMAS.map(a => {
                const selected = state.aromas.has(a.name);
                const hidden = state.aromaCat !== 'all' && a.cat !== state.aromaCat;
                const icon = AROMA_SVGS[a.name] || '';
                return `<button type="button" class="ts-aroma ${selected ? 'selected' : ''} ${hidden ? 'is-hidden' : ''}" data-aroma="${a.name}" data-aroma-cat="${a.cat}" aria-pressed="${selected}">
                  ${renderCircleRing()}
                  <span class="ts-aroma-icon">${icon}</span>
                  <span class="ts-aroma-name">${a.name}</span>
                </button>`;
              }).join('')}
            </div>
            <div class="ts-aroma-footer">
              <div class="ts-selected-aromas" id="tsSelectedAromas">
                ${[...state.aromas].map(a => `<button type="button" class="ts-selected-pill" data-remove-aroma="${esc(a)}">${esc(a)} ×</button>`).join('')}
              </div>
              <div class="ts-custom-aroma">
                <input type="text" id="tsCustomAromaInput" placeholder="직접 향 추가 (예: 라벤더)">
                <button type="button" id="tsAddAromaBtn">+ 추가</button>
              </div>
            </div>
          </section>

          <section class="ts-section">
            <div class="ts-section-head">
              <span class="ts-tag-pill">TASTE</span>
              <span class="ts-hint">색연필 칸이나 오른쪽 오각형을 클릭하면 실시간으로 반영됩니다</span>
              <button type="button" class="ts-btn-ghost" id="tsClearTaste">초기화</button>
            </div>
            <div class="ts-taste-grid">
              <div class="ts-taste-matrix" id="tsTasteMatrix">
                ${TASTE_ROWS.map(row => {
                  const val = state.taste[row.key];
                  return `<div class="ts-taste-row" data-taste-row="${row.key}">
                    <strong class="ts-taste-key">${row.key}</strong>
                    <span class="ts-pole low">${row.low}</span>
                    <div class="ts-taste-boxes">
                      ${[1, 2, 3, 4, 5]
                        .map(
                          lvl => `<button type="button" class="ts-taste-box ${val >= lvl ? 'filled' : ''} ${val === lvl ? 'checked' : ''}" data-taste-key="${row.key}" data-taste-val="${lvl}" aria-label="${row.key} ${lvl}" aria-pressed="${val === lvl}" title="${row.key} ${lvl}/5"></button>`
                        )
                        .join('')}
                    </div>
                    <span class="ts-pole high">${row.high}</span>
                  </div>`;
                }).join('')}
              </div>
              <div class="ts-radar-wrap" id="tsRadarWrap">
                ${renderRadarSvg(state.taste, true)}
              </div>
            </div>
          </section>

          <section class="ts-section">
            <div class="ts-section-head">
              <span class="ts-tag-pill">NOTE</span>
              <span class="ts-hint">키워드를 클릭하거나 자유롭게 기록하세요</span>
            </div>
            <div class="ts-quick-row ts-note-chips">
              ${QUICK_NOTES.map(phrase => `<button type="button" class="ts-chip" data-quick-note="${phrase}">+ ${phrase}</button>`).join('')}
            </div>
            <textarea class="ts-note-pad" name="memo" rows="4" placeholder="처음 느낀 향, 맛의 변화, 다음에 마시고 싶은 순간 등을 적어보세요…">${esc(state.memo)}</textarea>
          </section>

          <div class="ts-submit-bar">
            <p role="status" id="message" class="ts-status"></p>
            <div class="ts-submit-actions">
              ${onCancel ? '<button type="button" class="ts-btn-cancel" id="tsCancelBtn">취소</button>' : ''}
              <button type="submit" class="ts-btn-save">${state.id ? '시음 기록 수정 저장' : '시음함에 기록 저장'}</button>
            </div>
          </div>
        </div>
      </form>
    `;
  }

  container.innerHTML = buildHtml();
  const form = container.querySelector('#taste');

  function syncStars(hoverVal = 0) {
    const activeVal = hoverVal || state.stars;
    form.querySelectorAll('.ts-star').forEach(btn => {
      const n = Number(btn.dataset.star);
      btn.classList.toggle('on', n <= activeVal);
      btn.setAttribute('aria-checked', String(n === state.stars));
    });
    const score = form.querySelector('.ts-star-score');
    if (score) score.textContent = `${activeVal}.0`;
  }

  function syncAromaUI() {
    const countEl = form.querySelector('#tsAromaCount');
    countEl.textContent = state.aromas.size ? `${state.aromas.size}개 향 선택됨` : '느껴지는 향을 클릭해 동그라미 치세요';
    form.querySelectorAll('.ts-aroma').forEach(btn => {
      const on = state.aromas.has(btn.dataset.aroma);
      btn.classList.toggle('selected', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const pills = form.querySelector('#tsSelectedAromas');
    pills.innerHTML = [...state.aromas]
      .map(a => `<button type="button" class="ts-selected-pill" data-remove-aroma="${esc(a)}">${esc(a)} ×</button>`)
      .join('');
  }

  function syncTasteUI() {
    form.querySelectorAll('.ts-taste-box').forEach(btn => {
      const k = btn.dataset.tasteKey;
      const lvl = Number(btn.dataset.tasteVal);
      const val = state.taste[k];
      btn.classList.toggle('filled', val >= lvl);
      btn.classList.toggle('checked', val === lvl);
      btn.setAttribute('aria-pressed', String(val === lvl));
    });
    const wrap = form.querySelector('#tsRadarWrap');
    wrap.innerHTML = renderRadarSvg(state.taste, true);
  }

  function setPhotoFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    state.photoFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      state.photoDataUrl = String(reader.result || '');
      const box = form.querySelector('#tsPhotoDrop');
      box.classList.add('has-photo');
      let img = box.querySelector('img');
      if (!img) {
        const empty = box.querySelector('.ts-photo-empty');
        if (empty) empty.remove();
        img = document.createElement('img');
        img.alt = '시음 사진 미리보기';
        box.appendChild(img);
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'ts-photo-clear';
        clearBtn.id = 'tsPhotoClear';
        clearBtn.setAttribute('aria-label', '사진 제거');
        clearBtn.textContent = '×';
        box.appendChild(clearBtn);
      }
      img.src = state.photoDataUrl;
    };
    reader.readAsDataURL(file);
  }

  function clearPhoto() {
    state.photoFile = null;
    state.photoDataUrl = '';
    const input = form.querySelector('#tsPhotoInput');
    if (input) input.value = '';
    const box = form.querySelector('#tsPhotoDrop');
    box.classList.remove('has-photo');
    box.querySelector('img')?.remove();
    box.querySelector('#tsPhotoClear')?.remove();
    if (!box.querySelector('.ts-photo-empty')) {
      const div = document.createElement('div');
      div.className = 'ts-photo-empty';
      div.innerHTML = '<strong>사진을 넣어주세요</strong><small>클릭하거나 이미지를 끌어다 놓기</small>';
      box.appendChild(div);
    }
  }

  const starPicker = form.querySelector('.ts-star-picker');
  starPicker.addEventListener('mouseover', e => {
    const btn = e.target.closest('[data-star]');
    if (btn) syncStars(Number(btn.dataset.star));
  });
  starPicker.addEventListener('mouseleave', () => syncStars(0));

  const photoDrop = form.querySelector('#tsPhotoDrop');
  const photoInput = form.querySelector('#tsPhotoInput');
  photoDrop.addEventListener('click', e => {
    if (e.target.closest('#tsPhotoClear')) {
      e.stopPropagation();
      clearPhoto();
      return;
    }
    photoInput.click();
  });
  photoDrop.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      photoInput.click();
    }
  });
  photoDrop.addEventListener('dragover', e => {
    e.preventDefault();
    photoDrop.classList.add('dragover');
  });
  photoDrop.addEventListener('dragleave', () => photoDrop.classList.remove('dragover'));
  photoDrop.addEventListener('drop', e => {
    e.preventDefault();
    photoDrop.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) setPhotoFile(file);
  });
  photoInput.addEventListener('change', () => {
    const file = photoInput.files?.[0];
    if (file) setPhotoFile(file);
  });

  function addCustomAroma() {
    const inp = form.querySelector('#tsCustomAromaInput');
    const val = inp.value.trim();
    if (!val) return;
    for (const part of splitTags(val)) state.aromas.add(part);
    inp.value = '';
    syncAromaUI();
  }
  form.querySelector('#tsCustomAromaInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustomAroma();
    }
  });

  form.addEventListener('click', e => {
    const starBtn = e.target.closest('[data-star]');
    if (starBtn) {
      state.stars = Number(starBtn.dataset.star);
      syncStars(0);
      return;
    }

    const typeBtn = e.target.closest('[data-type]');
    if (typeBtn) {
      const val = typeBtn.dataset.type;
      state.kind = state.kind === val ? '' : val;
      form.querySelectorAll('[data-type]').forEach(b => b.classList.toggle('checked', b.dataset.type === state.kind));
      return;
    }

    const methodBtn = e.target.closest('[data-method]');
    if (methodBtn) {
      const val = methodBtn.dataset.method;
      state.method = state.method === val ? '미확인' : val;
      form.querySelectorAll('[data-method]').forEach(b => b.classList.toggle('checked', b.dataset.method === state.method));
      return;
    }

    const colorBtn = e.target.closest('[data-color]');
    if (colorBtn) {
      state.color = colorBtn.dataset.color;
      form.querySelectorAll('[data-color]').forEach(b => b.classList.toggle('checked', b.dataset.color === state.color));
      const label = form.querySelector('#tsColorLabel');
      if (label) label.textContent = COLOR_BY_HEX.get(state.color.toLowerCase()) || state.color;
      return;
    }

    const catBtn = e.target.closest('[data-cat]');
    if (catBtn) {
      state.aromaCat = catBtn.dataset.cat;
      form.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('active', b.dataset.cat === state.aromaCat));
      form.querySelectorAll('.ts-aroma').forEach(b => {
        b.classList.toggle('is-hidden', state.aromaCat !== 'all' && b.dataset.aromaCat !== state.aromaCat);
      });
      return;
    }

    const aromaBtn = e.target.closest('[data-aroma]');
    if (aromaBtn) {
      const name = aromaBtn.dataset.aroma;
      if (state.aromas.has(name)) state.aromas.delete(name);
      else state.aromas.add(name);
      syncAromaUI();
      return;
    }

    const remAromaBtn = e.target.closest('[data-remove-aroma]');
    if (remAromaBtn) {
      state.aromas.delete(remAromaBtn.dataset.removeAroma);
      syncAromaUI();
      return;
    }

    if (e.target.closest('#tsAddAromaBtn')) {
      addCustomAroma();
      return;
    }

    const tasteBox = e.target.closest('[data-taste-key]');
    if (tasteBox) {
      const key = tasteBox.dataset.tasteKey;
      const lvl = Number(tasteBox.dataset.tasteVal);
      state.taste[key] = state.taste[key] === lvl ? 0 : lvl;
      syncTasteUI();
      return;
    }

    const radarHit = e.target.closest('[data-axis]');
    if (radarHit) {
      const key = radarHit.dataset.axis;
      const lvl = Number(radarHit.dataset.level);
      state.taste[key] = state.taste[key] === lvl ? 0 : lvl;
      syncTasteUI();
      return;
    }

    if (e.target.closest('#tsClearTaste')) {
      for (const k of RADAR_ORDER) state.taste[k] = 0;
      syncTasteUI();
      return;
    }

    const qWhere = e.target.closest('[data-quick-where]');
    if (qWhere) {
      const v = qWhere.dataset.quickWhere;
      const inp = form.elements.where;
      inp.value = inp.value === v ? '' : v;
      form.querySelectorAll('[data-quick-where]').forEach(b => b.classList.toggle('on', b.dataset.quickWhere === inp.value));
      return;
    }

    const qWith = e.target.closest('[data-quick-with]');
    if (qWith) {
      const v = qWith.dataset.quickWith;
      const inp = form.elements.with;
      inp.value = inp.value === v ? '' : v;
      form.querySelectorAll('[data-quick-with]').forEach(b => b.classList.toggle('on', b.dataset.quickWith === inp.value));
      return;
    }

    const qPair = e.target.closest('[data-quick-pairing]');
    if (qPair) {
      const v = qPair.dataset.quickPairing;
      const inp = form.elements.pairing;
      const set = new Set(splitTags(inp.value));
      if (set.has(v)) set.delete(v);
      else set.add(v);
      inp.value = [...set].join(', ');
      form.querySelectorAll('[data-quick-pairing]').forEach(b => b.classList.toggle('on', set.has(b.dataset.quickPairing)));
      return;
    }

    const qNote = e.target.closest('[data-quick-note]');
    if (qNote) {
      const phrase = qNote.dataset.quickNote;
      const ta = form.elements.memo;
      const cur = ta.value.trim();
      ta.value = cur ? `${cur}${cur.endsWith('.') || cur.endsWith('\n') ? ' ' : ', '}${phrase}` : phrase;
      ta.focus();
      return;
    }

    if (e.target.closest('#tsCancelBtn') && onCancel) {
      onCancel();
    }
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const saveBtn = form.querySelector('.ts-btn-save');
    const msgEl = form.querySelector('#message');
    saveBtn.disabled = true;
    msgEl.textContent = '';

    try {
      let photo = state.photoDataUrl;
      if (state.photoFile && state.photoFile.size) {
        const bitmap = await createImageBitmap(state.photoFile);
        const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        photo = canvas.toDataURL('image/jpeg', 0.82);
      }

      const entry = {
        id: state.id || crypto.randomUUID(),
        wine: String(wine.id),
        date: form.elements.date.value || todayISO(),
        number: form.elements.number.value || String(nextNumber),
        stars: String(state.stars),
        name: form.elements.name.value.trim() || wine.name,
        kind: state.kind || wine.kind || '',
        method: state.method || '미확인',
        grapes: form.elements.grapes.value.trim(),
        region: form.elements.region.value.trim(),
        vintage: form.elements.vintage.value.trim(),
        alc: form.elements.alc.value.trim(),
        price: form.elements.price.value.trim(),
        where: form.elements.where.value.trim(),
        with: form.elements.with.value.trim(),
        pairing: form.elements.pairing.value.trim(),
        color: state.color,
        aromas: [...state.aromas].join(', '),
        당도: state.taste['당도'] ? String(state.taste['당도']) : '미기록',
        산도: state.taste['산도'] ? String(state.taste['산도']) : '미기록',
        타닌: state.taste['타닌'] ? String(state.taste['타닌']) : '미기록',
        바디: state.taste['바디'] ? String(state.taste['바디']) : '미기록',
        여운: state.taste['여운'] ? String(state.taste['여운']) : '미기록',
        memo: form.elements.memo.value.trim(),
        updatedAt: new Date().toISOString(),
      };
      if (photo) entry.photo = photo;

      await onSubmit(entry);
    } catch (err) {
      msgEl.textContent = '저장 실패 · ' + err.message;
      saveBtn.disabled = false;
    }
  });
}
