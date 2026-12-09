import { friendlyError, generateUuid, safeGet, safeRemove, safeSet } from './resilience.js?v=20261207c';

const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function compressPhotoFile(file, maxDim = 1200, quality = 0.82) {
  // Path 1: createImageBitmap (fast on modern browsers)
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        const scale = Math.min(1, maxDim / Math.max(bitmap.width || 1, bitmap.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context unavailable');
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', quality);
      } finally {
        bitmap.close?.();
      }
    } catch {
      // Fall through to HTMLImageElement fallback (critical for iOS Safari HEIC / 48MP photos)
    }
  }
  // Path 2: HTMLImageElement + ObjectURL fallback
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('사진을 변환하지 못했습니다. 다른 형식(JPG/PNG)으로 시도해 주세요.'));
      el.src = url;
    });
    const w = img.naturalWidth || img.width || 1;
    const h = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('사진 캔버스 생성에 실패했습니다.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const SVG_ICONS = {
  lime: '<svg viewBox="0 0 28 28" aria-hidden="true"><ellipse cx="14" cy="15" rx="9" ry="7.5" fill="#88c440" stroke="#5b9122" stroke-width="1.4"/><path d="M14 7.5c1-3 4-4 6-3-1 2.5-3 3.5-6 3z" fill="#529a2e"/></svg>',
  grapefruit: '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="9.5" fill="#f38b4a" stroke="#d95f36" stroke-width="1.3"/><circle cx="14" cy="14" r="7" fill="#ff9e8a"/><path d="M14 7v14M7 14h14M9 9l10 10M19 9L9 19" stroke="#fff4ea" stroke-width="1.1"/></svg>',
  blackberry: '<svg viewBox="0 0 28 28" aria-hidden="true"><g fill="#42325c"><circle cx="11" cy="12" r="3"/><circle cx="17" cy="12" r="3"/><circle cx="14" cy="10" r="3"/><circle cx="10.5" cy="16.5" r="3"/><circle cx="17.5" cy="16.5" r="3"/><circle cx="14" cy="15" r="3"/><circle cx="14" cy="19.5" r="3"/></g><path d="M10 8c2-2 6-2 8 0l-4 1.5z" fill="#4f9439"/></svg>',
  plum: '<svg viewBox="0 0 28 28" aria-hidden="true"><ellipse cx="14" cy="16" rx="7.5" ry="8.5" fill="#7c3e7e"/><path d="M14 8c0-2.5 1.5-4 3-4.5" fill="none" stroke="#6c4d35" stroke-width="1.6" stroke-linecap="round"/><path d="M15 7.5c2-2 5-1.5 5.5.5-2 1.5-4 1-5.5-.5z" fill="#5aa13c"/><path d="M14 8.5c-1.8 3-1.8 11 0 15" fill="none" stroke="#5c2860" stroke-width="1.1" opacity=".55"/></svg>',
  greenGrape: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 4v4" stroke="#6c4d35" stroke-width="1.6" stroke-linecap="round"/><g fill="#8cc63f" stroke="#619621" stroke-width=".9"><circle cx="11" cy="11" r="2.8"/><circle cx="17" cy="11" r="2.8"/><circle cx="14" cy="10" r="2.8"/><circle cx="11.5" cy="15.5" r="2.8"/><circle cx="16.5" cy="15.5" r="2.8"/><circle cx="14" cy="14.5" r="2.8"/><circle cx="14" cy="19.5" r="2.8"/></g></svg>',
  jam: '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="7.5" y="10" width="13" height="13" rx="3" fill="#c93b4b" stroke="#8f2431" stroke-width="1.2"/><rect x="8.5" y="6" width="11" height="4" rx="1.4" fill="#d9b26f" stroke="#997538" stroke-width="1.1"/><rect x="10" y="14" width="8" height="5" rx="1" fill="#fff7ea"/></svg>',
  almond: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 5c4.8 3.5 7 9.5 5.5 14.5-1.1 3.2-3.3 4.5-5.5 4.5s-4.4-1.3-5.5-4.5C7 14.5 9.2 8.5 14 5z" fill="#c58a51" stroke="#8b592b" stroke-width="1.3"/><path d="M12 11c-.5 3.5 0 7 .8 9.5M16 11c.5 3.5 0 7-.8 9.5" fill="none" stroke="#9c6734" stroke-width="1" stroke-linecap="round"/></svg>',
  whiteFlower: '<svg viewBox="0 0 28 28" aria-hidden="true"><g fill="#ffffff" stroke="#d5cfc2" stroke-width=".9"><ellipse cx="14" cy="7.5" rx="2.6" ry="4.5"/><ellipse cx="14" cy="20.5" rx="2.6" ry="4.5"/><ellipse cx="7.5" cy="14" rx="4.5" ry="2.6"/><ellipse cx="20.5" cy="14" rx="4.5" ry="2.6"/><ellipse cx="9.4" cy="9.4" rx="2.5" ry="4.2" transform="rotate(-45 9.4 9.4)"/><ellipse cx="18.6" cy="18.6" rx="2.5" ry="4.2" transform="rotate(-45 18.6 18.6)"/><ellipse cx="18.6" cy="9.4" rx="2.5" ry="4.2" transform="rotate(45 18.6 9.4)"/><ellipse cx="9.4" cy="18.6" rx="2.5" ry="4.2" transform="rotate(45 9.4 18.6)"/></g><circle cx="14" cy="14" r="3.4" fill="#f2c44d"/></svg>',
  acacia: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 5v18" stroke="#6aa348" stroke-width="1.5" stroke-linecap="round"/><g fill="#fffdf5" stroke="#d9d1bc" stroke-width=".8"><circle cx="11" cy="10" r="2.7"/><circle cx="17" cy="11.5" r="2.7"/><circle cx="11.5" cy="15" r="2.6"/><circle cx="16.5" cy="16.5" r="2.5"/><circle cx="14" cy="20" r="2.4"/></g></svg>',
  grass: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M7 22c0-6 2-11 4-14-1 5-1 10 0 14M13 22c0-7 1-13 2-16 0 6 1 11 1 16M18 22c0-5 2-9 4-12-1 4-1 8-1 12" fill="none" stroke="#539e38" stroke-width="2" stroke-linecap="round"/><path d="M5 22h18" stroke="#6d9c47" stroke-width="1.6" stroke-linecap="round"/></svg>',
  oak: '<svg viewBox="0 0 28 28" aria-hidden="true"><ellipse cx="14" cy="14" rx="8.5" ry="9.5" fill="#b47b47" stroke="#744923" stroke-width="1.3"/><path d="M6.2 10.5h15.6M6.2 17.5h15.6" stroke="#5a493f" stroke-width="1.8"/><path d="M11 5.5v17M17 5.5v17" stroke="#8d5b2e" stroke-width="1"/></svg>',
  vanilla: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M7 21c4-5 10-10 14-13M9 22c5-4 10-8 13-11" fill="none" stroke="#6d4329" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="3" fill="#f7e8a9" stroke="#d6b95c" stroke-width="1"/><circle cx="12" cy="12" r="1.2" fill="#d99f2c"/></svg>',
  caramel: '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="6" y="10" width="16" height="11" rx="2.5" fill="#cf8636" stroke="#965b1c" stroke-width="1.2"/><path d="M7 10l3-3h8l3 3" fill="#e6a652" stroke="#965b1c" stroke-width="1.1"/></svg>',
  earth: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M4 21c2-5 5-9 10-9s8 4 10 9z" fill="#9a643d" stroke="#694124" stroke-width="1.2"/><circle cx="11" cy="17" r="1" fill="#5e391f"/><circle cx="16" cy="16" r="1.1" fill="#5e391f"/><circle cx="14" cy="19" r=".9" fill="#5e391f"/></svg>',
  mineral: '<svg viewBox="0 0 28 28" aria-hidden="true"><polygon points="10,22 6,13 11,6 15,13 13,22" fill="#5da9a6" stroke="#36706d" stroke-width="1.1"/><polygon points="14,22 14,10 19,7 22,14 18,22" fill="#84cfc9" stroke="#36706d" stroke-width="1.1"/></svg>',
  leather: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M8 6c3 1 9 1 12 0 1 3 2 5 3 7-2 2-2 5-1 8-3 1-5 2-8 2s-5-1-8-2c1-3 1-6-1-8 1-2 2-4 3-7z" fill="#9c562c" stroke="#693617" stroke-width="1.3"/></svg>',
  cigar: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M6 19L19 9l3 3-13 10z" fill="#a87042" stroke="#6b4220" stroke-width="1.1"/><path d="M16.5 11l3 3" stroke="#d9b252" stroke-width="2.2"/><path d="M21 7c1-1.5 0-2.5 1.5-3.5" fill="none" stroke="#9ea6a1" stroke-width="1.2" stroke-linecap="round"/></svg>',
  spice: '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="9" y="10" width="10" height="12" rx="2.5" fill="#b75534" stroke="#7d331b" stroke-width="1.2"/><rect x="10.5" y="6.5" width="7" height="3.5" rx="1" fill="#d9cbb3" stroke="#8c7d66" stroke-width="1"/><circle cx="12.5" cy="15" r="1" fill="#f7dec2"/><circle cx="15.5" cy="17" r="1" fill="#f7dec2"/></svg>',
  smoke: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M9 22c-2-3 1-5 0-8-1-2 1-5 3-6M15 22c-2-3 1-6 0-9-1-2 1-5 3-6M20 21c-1.5-2.5.8-4.5 0-7" fill="none" stroke="#6c757d" stroke-width="2.1" stroke-linecap="round"/><ellipse cx="14" cy="23" rx="8" ry="2" fill="#9aa1a6" opacity=".45"/></svg>',
  peat: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M4 21l4-8 6 2 5-6 5 12z" fill="#5e4934" stroke="#3c2e20" stroke-width="1.2"/><path d="M10 11c0-3 2-5 4-6M16 9c1-2 3-3 4-3" fill="none" stroke="#768572" stroke-width="1.6" stroke-linecap="round"/></svg>',
  malt: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 23V6" stroke="#b88935" stroke-width="1.7" stroke-linecap="round"/><g fill="#e5bd5a" stroke="#a67923" stroke-width=".9"><ellipse cx="11" cy="10" rx="2.2" ry="3.5" transform="rotate(-25 11 10)"/><ellipse cx="17" cy="10" rx="2.2" ry="3.5" transform="rotate(25 17 10)"/><ellipse cx="11" cy="16" rx="2.2" ry="3.5" transform="rotate(-25 11 16)"/><ellipse cx="17" cy="16" rx="2.2" ry="3.5" transform="rotate(25 17 16)"/></g></svg>',
  juniper: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M8 21l12-13" stroke="#477a4d" stroke-width="1.8" stroke-linecap="round"/><g fill="#3a527a" stroke="#223452" stroke-width=".9"><circle cx="11" cy="14" r="3"/><circle cx="16" cy="11" r="3"/><circle cx="16" cy="17" r="3"/></g></svg>',
  koji: '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="15" r="8.5" fill="#f7f2df" stroke="#c8bfa4" stroke-width="1.2"/><g fill="#fffdf6" stroke="#d5cca9" stroke-width=".8"><ellipse cx="11" cy="13" rx="2.4" ry="1.4" transform="rotate(-20 11 13)"/><ellipse cx="16.5" cy="13.5" rx="2.4" ry="1.4" transform="rotate(25 16.5 13.5)"/><ellipse cx="13.5" cy="17.5" rx="2.5" ry="1.4"/></g></svg>',
  cinnamon: '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="6" y="12" width="16" height="4.5" rx="2" transform="rotate(-28 14 14)" fill="#a4572c" stroke="#6b3416" stroke-width="1.1"/><rect x="6" y="14" width="16" height="4.5" rx="2" transform="rotate(18 14 16)" fill="#bd6937" stroke="#6b3416" stroke-width="1.1"/></svg>',
  agave: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 23L9 8l5 6 5-6-5 15z" fill="#4f9972" stroke="#2d6346" stroke-width="1.1"/><path d="M14 23L4 14l7 3M14 23l10-9-7 3" fill="#63b088" stroke="#2d6346" stroke-width="1.1"/></svg>',
  sugarcane: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M10 23L16 5M14 23L20 7" stroke="#7cb342" stroke-width="3" stroke-linecap="round"/><path d="M11 18l4 1M13 12l4 1" stroke="#558b2f" stroke-width="1.2"/></svg>',
  anise: '<svg viewBox="0 0 28 28" aria-hidden="true"><g fill="#8c4c27" stroke="#592e14" stroke-width=".8"><ellipse cx="14" cy="7.5" rx="2" ry="4.5"/><ellipse cx="14" cy="20.5" rx="2" ry="4.5"/><ellipse cx="8.5" cy="11" rx="2" ry="4.5" transform="rotate(-60 8.5 11)"/><ellipse cx="19.5" cy="17" rx="2" ry="4.5" transform="rotate(-60 19.5 17)"/><ellipse cx="19.5" cy="11" rx="2" ry="4.5" transform="rotate(60 19.5 11)"/><ellipse cx="8.5" cy="17" rx="2" ry="4.5" transform="rotate(60 8.5 17)"/></g><circle cx="14" cy="14" r="2.5" fill="#c77e45"/></svg>',
  bitterHerb: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 23V6" stroke="#3c6e47" stroke-width="1.7" stroke-linecap="round"/><path d="M14 18c-5-1-7-4-7-7 4 0 7 2 7 7zM14 14c5-1 7-4 7-7-4 0-7 2-7 7z" fill="#52915f" stroke="#2e5737" stroke-width="1"/></svg>',
  yuzu: '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="15.5" r="8.5" fill="#f5cf3d" stroke="#c99b18" stroke-width="1.3"/><circle cx="11" cy="13.5" r=".8" fill="#d9a81e"/><circle cx="17" cy="14" r=".8" fill="#d9a81e"/><circle cx="14" cy="18.5" r=".8" fill="#d9a81e"/><path d="M14 7c1-2.5 3.5-3.5 5.5-2.5-1 2-3 3-5.5 2.5z" fill="#569e37"/></svg>',
  apricot: '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="15.5" r="8" fill="#f29b4b" stroke="#c76d22" stroke-width="1.3"/><path d="M14 8c-2 3.5-2 11 0 15" fill="none" stroke="#d4762a" stroke-width="1.1" opacity=".6"/><path d="M14 7.5c1.5-2.5 4-3 5.5-1.5-1.5 1.8-3.5 2.2-5.5 1.5z" fill="#589c3b"/></svg>',
  raspberry: '<svg viewBox="0 0 28 28" aria-hidden="true"><g fill="#d62d5b" stroke="#991a3d" stroke-width=".8"><circle cx="11" cy="12" r="2.8"/><circle cx="17" cy="12" r="2.8"/><circle cx="14" cy="11" r="2.8"/><circle cx="10.5" cy="16.5" r="2.8"/><circle cx="17.5" cy="16.5" r="2.8"/><circle cx="14" cy="15.5" r="2.8"/><circle cx="14" cy="20" r="2.8"/></g><path d="M10 8.5c2-2 6-2 8 0l-4 1.5z" fill="#4f9439"/></svg>',
  pomegranate: '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M11 8l1.5-3 1.5 2 1.5-2L17 8z" fill="#b82538"/><circle cx="14" cy="16" r="8.2" fill="#c92a42" stroke="#8c182a" stroke-width="1.2"/><circle cx="11.5" cy="15" r="1.4" fill="#ff7d92"/><circle cx="15" cy="14" r="1.4" fill="#ff7d92"/><circle cx="16.5" cy="17.5" r="1.4" fill="#ff7d92"/><circle cx="12.5" cy="18.5" r="1.4" fill="#ff7d92"/></svg>',
  violet: '<svg viewBox="0 0 28 28" aria-hidden="true"><g fill="#7d4db8" stroke="#532d85" stroke-width=".9"><circle cx="11" cy="10.5" r="4"/><circle cx="17" cy="10.5" r="4"/><circle cx="9.5" cy="16.5" r="4"/><circle cx="18.5" cy="16.5" r="4"/><circle cx="14" cy="19.5" r="4"/></g><circle cx="14" cy="14.5" r="2.4" fill="#f5d152"/></svg>',
};

export const SHEET_PROFILES = {
  wine: {
    id: 'wine',
    ribbon: 'SIP BACK AND RELAX · WINE TASTING NOTE',
    colors: [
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
    ],
    typeLabel: 'TYPE',
    types: [
      { value: 'RED', label: 'RED' },
      { value: 'WHITE', label: 'WHITE' },
      { value: 'ROSE', label: 'ROSE' },
      { value: 'ORANGE', label: 'ORANGE' },
      { value: 'SPARKLING', label: 'SPARKLING' },
    ],
    subLabel: 'METHOD',
    subOptions: [
      { value: 'NATURAL', label: 'NATURAL' },
      { value: 'CONVENTIONAL', label: 'CONVENTIONAL' },
    ],
    fieldLabels: {
      grapes: { label: 'GRAPE', placeholder: '품종' },
      region: { label: 'FROM', placeholder: '지역 · 국가' },
      vintage: { label: 'VINTAGE', placeholder: '빈티지' },
      alc: { label: 'ALC.', placeholder: '%' },
    },
    extraChipsField: null,
    extraChips: [],
    aromaCategories: [
      { id: 'all', label: '전체' },
      { id: 'fruit', label: '과일' },
      { id: 'floral', label: '꽃·허브' },
      { id: 'sweet', label: '오크·디저트' },
      { id: 'earth', label: '미네랄·어시' },
    ],
    aromas: [
      { name: '레몬', cat: 'fruit', emoji: '🍋' },
      { name: '라임', cat: 'fruit', svg: SVG_ICONS.lime },
      { name: '자몽', cat: 'fruit', svg: SVG_ICONS.grapefruit },
      { name: '오렌지', cat: 'fruit', emoji: '🍊' },
      { name: '사과', cat: 'fruit', emoji: '🍎' },
      { name: '배', cat: 'fruit', emoji: '🍐' },
      { name: '복숭아', cat: 'fruit', emoji: '🍑' },
      { name: '청포도', cat: 'fruit', svg: SVG_ICONS.greenGrape },
      { name: '딸기', cat: 'fruit', emoji: '🍓' },
      { name: '체리', cat: 'fruit', emoji: '🍒' },
      { name: '블랙베리', cat: 'fruit', svg: SVG_ICONS.blackberry },
      { name: '자두', cat: 'fruit', svg: SVG_ICONS.plum },
      { name: '포도', cat: 'fruit', emoji: '🍇' },
      { name: '잼', cat: 'fruit', svg: SVG_ICONS.jam },
      { name: '파인애플', cat: 'fruit', emoji: '🍍' },
      { name: '멜론', cat: 'fruit', emoji: '🍈' },
      { name: '망고', cat: 'fruit', emoji: '🥭' },
      { name: '바나나', cat: 'fruit', emoji: '🍌' },
      { name: '흰 꽃', cat: 'floral', svg: SVG_ICONS.whiteFlower },
      { name: '장미', cat: 'floral', emoji: '🌹' },
      { name: '아카시아', cat: 'floral', svg: SVG_ICONS.acacia },
      { name: '허브', cat: 'floral', emoji: '🌿' },
      { name: '채소', cat: 'floral', emoji: '🥕' },
      { name: '풀', cat: 'floral', svg: SVG_ICONS.grass },
      { name: '낙엽', cat: 'floral', emoji: '🍂' },
      { name: '나무', cat: 'floral', emoji: '🌳' },
      { name: '오크', cat: 'sweet', svg: SVG_ICONS.oak },
      { name: '바닐라', cat: 'sweet', svg: SVG_ICONS.vanilla },
      { name: '카라멜', cat: 'sweet', svg: SVG_ICONS.caramel },
      { name: '꿀', cat: 'sweet', emoji: '🍯' },
      { name: '아몬드', cat: 'sweet', svg: SVG_ICONS.almond },
      { name: '빵', cat: 'sweet', emoji: '🥖' },
      { name: '초콜릿', cat: 'sweet', emoji: '🍫' },
      { name: '커피', cat: 'sweet', emoji: '☕' },
      { name: '우유', cat: 'sweet', emoji: '🥛' },
      { name: '생강', cat: 'sweet', emoji: '🫚' },
      { name: '향신료', cat: 'sweet', svg: SVG_ICONS.spice },
      { name: '버섯', cat: 'earth', emoji: '🍄' },
      { name: '흙', cat: 'earth', svg: SVG_ICONS.earth },
      { name: '굴', cat: 'earth', emoji: '🦪' },
      { name: '소금', cat: 'earth', emoji: '🧂' },
      { name: '미네랄', cat: 'earth', svg: SVG_ICONS.mineral },
      { name: '돌·자갈', cat: 'earth', emoji: '🪨' },
      { name: '시가', cat: 'earth', svg: SVG_ICONS.cigar },
      { name: '가죽', cat: 'earth', svg: SVG_ICONS.leather },
      { name: '종이상자', cat: 'earth', emoji: '📦' },
    ],
    tasteRows: [
      { key: '당도', low: '드라이', high: '달콤', desc: '입안에서 느껴지는 단맛 정도. 드라이할수록 깔끔하고 단맛이 없으며 높을수록 달콤합니다.' },
      { key: '산도', low: '낮음', high: '높음', desc: '침이 고이는 상큼·짜릿한 신맛. 높을수록 청량하고 기름진 음식의 느끼함을 잘 잡아줍니다.' },
      { key: '타닌', low: '낮음', high: '높음', desc: '포도 껍질·씨·오크에서 나오는 떫고 조이는 느낌(진한 홍차·덜 익은 감). 주로 레드와인에서 두드러집니다.' },
      { key: '바디', low: '라이트', high: '풀', desc: '입안의 무게감·질감. 라이트는 물처럼 가볍고, 풀은 우유·크림처럼 묵직하게 느껴집니다.' },
      { key: '여운', low: '짧음', high: '긴', desc: '삼킨 뒤 입과 목에 향·맛이 머무는 길이(피니시). 길수록 복합미가 오래 남습니다.' },
    ],
    radarOrder: ['당도', '여운', '바디', '타닌', '산도'],
    shapeLabel: '오각형',
    quickPairing: ['치즈', '스테이크', '파스타', '해산물', '과일', '샤퀴테리', '디저트'],
    quickNotes: ['상쾌한 산미', '부드러운 타닌', '과실향 풍부', '밸런스 좋음', '여운이 길다', '음식과 잘 어울림', '가성비 최고', '재구매 의사 있음'],
  },

  whisky: {
    id: 'whisky',
    ribbon: 'SIP BACK AND RELAX · WHISKY TASTING NOTE',
    colors: [
      { hex: '#f2eac7', name: '페일 스트로' },
      { hex: '#eedb93', name: '옐로우 골드' },
      { hex: '#e7c35e', name: '허니 골드' },
      { hex: '#dfa83e', name: '딥 골드' },
      { hex: '#d48a29', name: '앰버' },
      { hex: '#c36d21', name: '번트 앰버' },
      { hex: '#ae521d', name: '코퍼' },
      { hex: '#933b19', name: '올드 오크' },
      { hex: '#732814', name: '마호가니' },
      { hex: '#38130a', name: '트리클' },
    ],
    typeLabel: 'TYPE',
    types: [
      { value: 'SINGLE MALT', label: '싱글몰트' },
      { value: 'BLENDED', label: '블렌디드' },
      { value: 'BOURBON', label: '버번' },
      { value: 'RYE', label: '라이' },
      { value: 'JAPANESE', label: '재패니즈' },
      { value: 'IRISH', label: '아이리쉬' },
    ],
    subLabel: 'SERVE',
    subOptions: [
      { value: '니트', label: '니트' },
      { value: '온더락', label: '온더락' },
      { value: '하이볼', label: '하이볼' },
      { value: '물 몇 방울', label: '물 몇 방울' },
    ],
    fieldLabels: {
      grapes: { label: 'CASK', placeholder: '캐스크 (버번, 셰리 등)' },
      region: { label: 'DISTILLERY', placeholder: '증류소 · 산지' },
      vintage: { label: 'AGE', placeholder: '숙성 연수 (12Y / NAS)' },
      alc: { label: 'ABV', placeholder: '%' },
    },
    extraChipsField: 'grapes',
    extraChips: ['버번 캐스크', '셰리 캐스크', '더블우드', '포트 캐스크', '미즈나라', '피트'],
    aromaCategories: [
      { id: 'all', label: '전체' },
      { id: 'sweet', label: '몰트·달콤' },
      { id: 'fruit', label: '과일·셰리' },
      { id: 'wood', label: '오크·스파이스' },
      { id: 'peat', label: '피트·숙성' },
    ],
    aromas: [
      { name: '몰트·곡물', cat: 'sweet', svg: SVG_ICONS.malt },
      { name: '바닐라', cat: 'sweet', svg: SVG_ICONS.vanilla },
      { name: '꿀', cat: 'sweet', emoji: '🍯' },
      { name: '카라멜', cat: 'sweet', svg: SVG_ICONS.caramel },
      { name: '코코넛', cat: 'sweet', emoji: '🥥' },
      { name: '견과류', cat: 'sweet', svg: SVG_ICONS.almond },
      { name: '초콜릿', cat: 'sweet', emoji: '🍫' },
      { name: '건포도·셰리', cat: 'fruit', emoji: '🍇' },
      { name: '시트러스', cat: 'fruit', emoji: '🍊' },
      { name: '사과·배', cat: 'fruit', emoji: '🍐' },
      { name: '꽃·헤더', cat: 'fruit', svg: SVG_ICONS.whiteFlower },
      { name: '토스트 오크', cat: 'wood', svg: SVG_ICONS.oak },
      { name: '시나몬', cat: 'wood', svg: SVG_ICONS.cinnamon },
      { name: '후추', cat: 'wood', svg: SVG_ICONS.spice },
      { name: '생강', cat: 'wood', emoji: '🫚' },
      { name: '피트 스모크', cat: 'peat', svg: SVG_ICONS.smoke },
      { name: '요오드·정로환', cat: 'peat', svg: SVG_ICONS.peat },
      { name: '바다소금', cat: 'peat', emoji: '🧂' },
      { name: '가죽', cat: 'peat', svg: SVG_ICONS.leather },
      { name: '시가', cat: 'peat', svg: SVG_ICONS.cigar },
    ],
    tasteRows: [
      { key: '단맛', low: '드라이', high: '달콤', desc: '바닐라·꿀·카라멜·건포도(셰리) 등에서 느껴지는 달콤한 풍미의 강도입니다.' },
      { key: '과일·꽃', low: '은은', high: '화려', desc: '사과·배·시트러스·헤더 꽃처럼 화사하고 프루티한 아로마와 맛의 비중입니다.' },
      { key: '스파이시', low: '부드러움', high: '강렬', desc: '후추·시나몬·생강처럼 혀끝을 톡 쏘는 알싸하고 따뜻한 향신료 자극감입니다.' },
      { key: '피트', low: '논피트', high: '피트', desc: '보리를 이탄(피트) 연기로 말릴 때 배는 훈연·모닥불·요오드(정로환)·바다 내음의 강도입니다.' },
      { key: '오크·바디', low: '라이트', high: '풀', desc: '오크통 숙성에서 오는 나무·토스트 풍미와 입안을 채우는 묵직한 질감의 정도입니다.' },
      { key: '여운', low: '짧음', high: '긴', desc: '목넘김 이후 입안과 코끝에 향과 온기가 얼마나 오래 이어지는지(피니시)를 뜻합니다.' },
    ],
    radarOrder: ['단맛', '과일·꽃', '스파이시', '여운', '오크·바디', '피트'],
    shapeLabel: '육각형',
    quickPairing: ['다크초콜릿', '견과류', '건과일', '치즈', '스테이크', '하몽', '단독 음용'],
    quickNotes: ['알코올 부즈 적음', '셰리 풍미 진함', '부드러운 목넘김', '피트향 매력적', '에어링 기대됨', '하이볼에 찰떡', '가성비 좋음', '재구매 의사 있음'],
  },

  spirits: {
    id: 'spirits',
    ribbon: 'SIP BACK AND RELAX · SPIRITS & LIQUEUR NOTE',
    colors: [
      { hex: '#f7fafc', name: '크리스탈 투명' },
      { hex: '#f4ede1', name: '밀키·코코넛' },
      { hex: '#dec9ab', name: '크림 베이지' },
      { hex: '#f4eb9e', name: '페일 레몬' },
      { hex: '#f2d94e', name: '레몬 옐로우' },
      { hex: '#e5b93b', name: '허니 골드' },
      { hex: '#d9922b', name: '딥 앰버' },
      { hex: '#f39b6d', name: '피치·코랄' },
      { hex: '#eb6a2b', name: '선셋 오렌지' },
      { hex: '#d93829', name: '버밀리온 레드' },
      { hex: '#b81d38', name: '루비 레드' },
      { hex: '#6e142d', name: '딥 크림슨' },
      { hex: '#ef9bb4', name: '로즈 핑크' },
      { hex: '#d84b8a', name: '마젠타·베리' },
      { hex: '#a98bd6', name: '라벤더' },
      { hex: '#6b3fa0', name: '바이올렛' },
      { hex: '#64b5e5', name: '스카이 블루' },
      { hex: '#1877cc', name: '사파이어 블루' },
      { hex: '#143d8c', name: '딥 코발트' },
      { hex: '#1c9c9c', name: '청록·틸' },
      { hex: '#38a862', name: '에메랄드 그린' },
      { hex: '#88c43a', name: '라임·샤르트뢰즈' },
      { hex: '#4f6b2f', name: '올리브·허브' },
      { hex: '#a45a2a', name: '코퍼·카라멜' },
      { hex: '#632f17', name: '마호가니' },
      { hex: '#241612', name: '에스프레소 블랙' },
    ],
    typeLabel: 'TYPE',
    types: [
      { value: 'LIQUEUR', label: '리큐르' },
      { value: 'GIN', label: '진' },
      { value: 'RUM', label: '럼' },
      { value: 'TEQUILA', label: '데킬라' },
      { value: 'VODKA', label: '보드카' },
      { value: 'BRANDY', label: '브랜디·꼬냑' },
    ],
    subLabel: 'SERVE',
    subOptions: [
      { value: '니트', label: '니트' },
      { value: '온더락', label: '온더락' },
      { value: '토닉·소다', label: '토닉·소다' },
      { value: '칵테일', label: '칵테일' },
      { value: '우유·크림', label: '우유·크림' },
    ],
    fieldLabels: {
      grapes: { label: 'BASE', placeholder: '원재료 (보태니컬, 아가베, 과일 등)' },
      region: { label: 'ORIGIN', placeholder: '생산자 · 국가' },
      vintage: { label: 'GRADE', placeholder: '등급 (블랑코, VSOP 등)' },
      alc: { label: 'ABV', placeholder: '%' },
    },
    extraChipsField: 'grapes',
    extraChips: ['보태니컬', '아가베', '사탕수수', '과일 리큐르', '허브·비터', '크림·커피'],
    aromaCategories: [
      { id: 'all', label: '전체' },
      { id: 'fruit', label: '시트러스·과일' },
      { id: 'tropical', label: '베리·열대' },
      { id: 'botanical', label: '허브·진·아가베' },
      { id: 'floral', label: '꽃' },
      { id: 'sweet', label: '달콤·크림·견과' },
      { id: 'spice', label: '스파이스·오크' },
    ],
    aromas: [
      { name: '레몬', cat: 'fruit', emoji: '🍋' },
      { name: '라임', cat: 'fruit', svg: SVG_ICONS.lime },
      { name: '오렌지', cat: 'fruit', emoji: '🍊' },
      { name: '자몽', cat: 'fruit', svg: SVG_ICONS.grapefruit },
      { name: '유자', cat: 'fruit', svg: SVG_ICONS.yuzu },
      { name: '복숭아', cat: 'fruit', emoji: '🍑' },
      { name: '살구', cat: 'fruit', svg: SVG_ICONS.apricot },
      { name: '사과', cat: 'fruit', emoji: '🍏' },
      { name: '배', cat: 'fruit', emoji: '🍐' },
      { name: '체리', cat: 'fruit', emoji: '🍒' },
      { name: '자두', cat: 'fruit', svg: SVG_ICONS.plum },
      { name: '멜론', cat: 'fruit', emoji: '🍈' },
      { name: '수박', cat: 'fruit', emoji: '🍉' },
      { name: '포도·머스캣', cat: 'fruit', svg: SVG_ICONS.greenGrape },
      { name: '건과일·무화과', cat: 'fruit', svg: SVG_ICONS.jam },
      { name: '딸기', cat: 'tropical', emoji: '🍓' },
      { name: '라즈베리', cat: 'tropical', svg: SVG_ICONS.raspberry },
      { name: '블랙베리', cat: 'tropical', svg: SVG_ICONS.blackberry },
      { name: '카시스·블루베리', cat: 'tropical', emoji: '🫐' },
      { name: '석류·크랜베리', cat: 'tropical', svg: SVG_ICONS.pomegranate },
      { name: '파인애플', cat: 'tropical', emoji: '🍍' },
      { name: '망고', cat: 'tropical', emoji: '🥭' },
      { name: '리치·패션프루트', cat: 'tropical', emoji: '🥝' },
      { name: '바나나', cat: 'tropical', emoji: '🍌' },
      { name: '코코넛', cat: 'tropical', emoji: '🥥' },
      { name: '주니퍼', cat: 'botanical', svg: SVG_ICONS.juniper },
      { name: '로즈마리', cat: 'botanical', emoji: '🌿' },
      { name: '민트', cat: 'botanical', emoji: '🍃' },
      { name: '바질·타임', cat: 'botanical', emoji: '🌱' },
      { name: '솔잎·유칼립투스', cat: 'botanical', emoji: '🌲' },
      { name: '오이', cat: 'botanical', emoji: '🥒' },
      { name: '아가베', cat: 'botanical', svg: SVG_ICONS.agave },
      { name: '사탕수수·당밀', cat: 'botanical', svg: SVG_ICONS.sugarcane },
      { name: '약초·비터', cat: 'botanical', svg: SVG_ICONS.bitterHerb },
      { name: '아니스·감초', cat: 'botanical', svg: SVG_ICONS.anise },
      { name: '고수(코리앤더)', cat: 'botanical', svg: SVG_ICONS.grass },
      { name: '안젤리카·뿌리', cat: 'botanical', svg: SVG_ICONS.earth },
      { name: '녹차·홍차', cat: 'botanical', emoji: '🍵' },
      { name: '장미', cat: 'floral', emoji: '🌹' },
      { name: '엘더플라워', cat: 'floral', svg: SVG_ICONS.whiteFlower },
      { name: '라벤더', cat: 'floral', emoji: '🪻' },
      { name: '바이올렛', cat: 'floral', svg: SVG_ICONS.violet },
      { name: '히비스커스', cat: 'floral', emoji: '🌺' },
      { name: '자스민·오렌지꽃', cat: 'floral', emoji: '🌼' },
      { name: '바닐라', cat: 'sweet', svg: SVG_ICONS.vanilla },
      { name: '카라멜·토피', cat: 'sweet', svg: SVG_ICONS.caramel },
      { name: '꿀', cat: 'sweet', emoji: '🍯' },
      { name: '크림·우유', cat: 'sweet', emoji: '🥛' },
      { name: '커피·에스프레소', cat: 'sweet', emoji: '☕' },
      { name: '초콜릿·카카오', cat: 'sweet', emoji: '🍫' },
      { name: '아몬드', cat: 'sweet', svg: SVG_ICONS.almond },
      { name: '헤이즐넛', cat: 'sweet', emoji: '🌰' },
      { name: '피스타치오·견과', cat: 'sweet', emoji: '🥜' },
      { name: '시나몬', cat: 'spice', svg: SVG_ICONS.cinnamon },
      { name: '정향·카다멈', cat: 'spice', svg: SVG_ICONS.spice },
      { name: '생강', cat: 'spice', emoji: '🫚' },
      { name: '후추·칠리', cat: 'spice', emoji: '🌶️' },
      { name: '오크·나무', cat: 'spice', svg: SVG_ICONS.oak },
      { name: '스모크·메스칼', cat: 'spice', svg: SVG_ICONS.smoke },
      { name: '미네랄·소금', cat: 'spice', emoji: '🧂' },
    ],
    tasteRows: [
      { key: '당도', low: '드라이', high: '스위트', desc: '설탕·시럽·과즙의 단맛 정도. 진·보드카·드라이 데킬라는 낮고, 과일·크림 리큐르는 높습니다.' },
      { key: '보태니컬', low: '깔끔', high: '허브·풍부', desc: '주니퍼·로즈마리·민트·약초·향신료 등 식물성 원료에서 오는 허브·향신 풍미의 비중입니다.' },
      { key: '과일·꽃', low: '은은', high: '화려', desc: '복숭아·오렌지·베리·열대과일·꽃잎처럼 직관적이고 화사한 과실·플로럴 느낌입니다.' },
      { key: '비터', low: '부드러움', high: '쌉싸름', desc: '캄파리·아페롤·예거마이스터처럼 약초·시트러스 껍질에서 나오는 기분 좋은 씁쓸함입니다.' },
      { key: '알코올감', low: '순함', high: '강렬', desc: '도수에 따른 타격감과 목넘김의 화끈함(부즈감). 순하게 넘어갈수록 낮고 묵직·짜릿할수록 높습니다.' },
      { key: '여운', low: '짧음', high: '긴', desc: '삼킨 뒤 입안과 목에 남는 향과 맛의 지속 시간입니다.' },
    ],
    radarOrder: ['당도', '보태니컬', '과일·꽃', '여운', '알코올감', '비터'],
    shapeLabel: '육각형',
    quickPairing: ['토닉워터', '탄산수', '과일', '초콜릿', '디저트', '타파스', '치즈'],
    quickNotes: ['토닉에 찰떡', '향긋한 보태니컬', '달콤하고 부드러움', '쌉싸름한 매력', '칵테일 베이스 추천', '얼음과 잘 어울림', '가성비 좋음', '재구매 의사 있음'],
  },

  sake: {
    id: 'sake',
    ribbon: 'SIP BACK AND RELAX · SAKE & ORIENTAL NOTE',
    colors: [
      { hex: '#f6f8f9', name: '무색 투명' },
      { hex: '#f2f4ef', name: '수정빛' },
      { hex: '#eceee9', name: '유백색(니고리)' },
      { hex: '#f4f1df', name: '연한 상아' },
      { hex: '#ece7c8', name: '페일 옐로우' },
      { hex: '#e2c46c', name: '황금빛' },
      { hex: '#d69e46', name: '호박색(고슈)' },
      { hex: '#844b1e', name: '숙성 브라운' },
    ],
    typeLabel: 'STYLE',
    types: [
      { value: '훈주(향화려)', label: '훈주(향화려)' },
      { value: '상주(깔끔)', label: '상주(깔끔)' },
      { value: '순주(감칠맛)', label: '순주(감칠맛)' },
      { value: '숙주(숙성)', label: '숙주(숙성)' },
      { value: '백주(고량주)', label: '백주(고량주)' },
    ],
    subLabel: 'TEMP',
    subOptions: [
      { value: '설냉(5℃)', label: '설냉 5℃' },
      { value: '화냉(10℃)', label: '화냉 10℃' },
      { value: '상온(20℃)', label: '상온 20℃' },
      { value: '누루칸(40℃)', label: '누루칸 40℃' },
      { value: '아츠칸(50℃)', label: '아츠칸 50℃' },
    ],
    fieldLabels: {
      grapes: { label: 'POLISH %', placeholder: '정미보합률 (예: 50%)' },
      region: { label: 'BREWERY', placeholder: '양조장 · 지역' },
      vintage: { label: 'SMV', placeholder: '일본주도 (예: +3)' },
      alc: { label: 'ALC.', placeholder: '%' },
    },
    extraChipsField: 'grapes',
    extraChips: ['정미 35%', '정미 50%', '정미 60%', '준마이 다이긴조', '준마이 긴조', '나마자케'],
    aromaCategories: [
      { id: 'all', label: '전체' },
      { id: 'fruit', label: '긴죠(과일)' },
      { id: 'floral', label: '꽃·식물' },
      { id: 'rice', label: '쌀·유산균' },
      { id: 'aged', label: '숙성·기타' },
    ],
    aromas: [
      { name: '청사과', cat: 'fruit', emoji: '🍏' },
      { name: '배', cat: 'fruit', emoji: '🍐' },
      { name: '멜론', cat: 'fruit', emoji: '🍈' },
      { name: '바나나', cat: 'fruit', emoji: '🍌' },
      { name: '복숭아', cat: 'fruit', emoji: '🍑' },
      { name: '파인애플', cat: 'fruit', emoji: '🍍' },
      { name: '흰 꽃', cat: 'floral', svg: SVG_ICONS.whiteFlower },
      { name: '대나무', cat: 'floral', emoji: '🎋' },
      { name: '허브', cat: 'floral', emoji: '🌿' },
      { name: '갓 지은 밥', cat: 'rice', emoji: '🍚' },
      { name: '누룩(코지)', cat: 'rice', svg: SVG_ICONS.koji },
      { name: '떡(모찌)', cat: 'rice', emoji: '🍡' },
      { name: '요거트', cat: 'rice', emoji: '🥛' },
      { name: '크림·치즈', cat: 'rice', emoji: '🧀' },
      { name: '견과류', cat: 'rice', emoji: '🥜' },
      { name: '삼나무(다루)', cat: 'aged', emoji: '🌲' },
      { name: '버섯', cat: 'aged', emoji: '🍄' },
      { name: '카라멜·꿀', cat: 'aged', emoji: '🍯' },
      { name: '향신료', cat: 'aged', svg: SVG_ICONS.spice },
      { name: '미네랄', cat: 'aged', svg: SVG_ICONS.mineral },
    ],
    tasteRows: [
      { key: '단맛', low: '카라구치', high: '아마구치', desc: '카라구치(辛口)는 깔끔·드라이한 맛, 아마구치(甘口)는 부드럽고 달콤한 맛을 뜻합니다.' },
      { key: '향화려함', low: '은은', high: '화려', desc: '멜론·청사과·배 같은 긴죠향(吟醸香)이나 백주의 과실·꽃 아로마가 얼마나 화사하게 퍼지는지입니다.' },
      { key: '산미', low: '부드러움', high: '상쾌', desc: '맛의 윤곽을 잡아주는 산뜻한 산도. 높을수록 청량하고 음식과 페어링하기 좋습니다.' },
      { key: '감칠맛', low: '깔끔', high: '진함', desc: '쌀·누룩(코지)에서 우러나는 우마미(아미노산의 구수하고 깊은 풍미)의 농도입니다.' },
      { key: '바디', low: '라이트', high: '풀', desc: '입안에서 느껴지는 질감의 무게. 물처럼 가볍고 투명할수록 라이트, 쫀득·묵직할수록 풀바디입니다.' },
      { key: '여운', low: '키레·짧음', high: '긴 여운', desc: '키레(キレ)는 목넘김 뒤 칼처럼 깔끔하게 끊어지는 마무리, 높을수록 풍미가 길게 남는 스타일입니다.' },
    ],
    radarOrder: ['단맛', '향화려함', '산미', '여운', '바디', '감칠맛'],
    shapeLabel: '육각형',
    quickPairing: ['사시미', '스시', '야키토리', '튀김', '나베', '치즈', '중식'],
    quickNotes: ['깔끔한 키레', '화려한 긴죠향', '쌀의 감칠맛', '차갑게 마시면 최고', '데워 마셔도 좋음', '회와 찰떡', '부드러운 목넘김', '재구매 의사 있음'],
  },
};

export const ALL_COLOR_BY_HEX = new Map();
for (const p of Object.values(SHEET_PROFILES)) {
  for (const c of p.colors) {
    if (!ALL_COLOR_BY_HEX.has(c.hex.toLowerCase())) {
      ALL_COLOR_BY_HEX.set(c.hex.toLowerCase(), c.name);
    }
  }
}

const WHISKY_NAME_HINTS = [
  '위스키', 'whisky', 'whiskey', '조니워커', 'johnnie', '발베니', 'balvenie', '맥캘란', 'macallan',
  '글렌피딕', 'glenfiddich', '글렌리벳', 'glenlivet', '글렌알라키', '글렌드로낙', '잭다니엘', 'jack daniel',
  '짐빔', 'jim beam', '와일드터키', '와일드 터키', '메이커스', '제임슨', 'jameson', '산토리', 'suntory',
  '히비키', 'hibiki', '야마자키', '하쿠슈', '탈리스커', '라가불린', '아드벡', '라프로익', '시바스', '발렌타인',
  '로얄살루트', '몽키숄더', '버팔로', '듀어스', '에반 윌리엄스', '우드포드', '노브크릭', '싱글몰트', '버번',
];

export function profileKeyForItem(item) {
  const cat = item?.category || 'wine';
  if (cat === 'sake') return 'sake';
  if (cat === 'whisky') return 'whisky';
  if (cat === 'spirits') return 'spirits';
  if (cat === 'etc' || item?.itemTp === 'LIQUOR') {
    const txt = `${item?.name || ''} ${item?.en || ''} ${item?.kind || ''}`.toLowerCase();
    return WHISKY_NAME_HINTS.some(k => txt.includes(k)) ? 'whisky' : 'spirits';
  }
  return 'wine';
}

const RED_GRAPE_HINTS = [
  'cabernet sauvignon', 'cabernet franc', 'merlot', 'pinot noir', 'syrah', 'shiraz', 'malbec',
  'sangiovese', 'nebbiolo', 'tempranillo', 'grenache', 'garnacha', 'zinfandel', 'primitivo',
  'barbera', 'gamay', 'carmenere', 'carménère', 'pinotage', 'mourvedre', 'mourvèdre', 'monastrell',
  'petit verdot', 'petite sirah', 'tannat', 'dolcetto', 'corvina', 'montepulciano', 'negroamaro',
  'nero d', 'dornfelder', 'touriga', 'aglianico', 'cinsault', 'carignan', 'mencia', 'mencía',
  'blaufrankisch', 'blaufränkisch', 'zweigelt', 'spätburgunder', 'spatburgunder', 'nerello',
  'lambrusco', 'brachetto', 'bonarda', 'bobal', 'tinta', 'tinto', 'castelao', 'sagrantino',
  '카베르네', '까베르네', '메를로', '멜롯', '피노 누아', '피노누아', '쉬라즈', '시라', '말벡',
  '산지오베제', '네비올로', '템프라니요', '그르나슈', '가르나차', '진판델', '프리미티보',
  '바르베라', '가메', '카르메네르', '피노타주', '무르베드르', '모나스트렐', '몬테풀치아노',
  '네그로아마로', '돈펠더', '네로 다볼라', '람브루스코', '투리가', '코르비나', '알리아니코',
];

const WHITE_GRAPE_HINTS = [
  'chardonnay', 'sauvignon blanc', 'riesling', 'pinot grigio', 'pinot gris', 'moscato', 'muscat',
  'chenin blanc', 'gewurztraminer', 'gewürztraminer', 'semillon', 'sémillon', 'viognier',
  'albarino', 'albariño', 'alvarinho', 'verdejo', 'gruner veltliner', 'grüner veltliner',
  'trebbiano', 'ugni blanc', 'garganega', 'vermentino', 'pinot blanc', 'pinot bianco', 'cortese',
  'torrontes', 'torrontés', 'furmint', 'glera', 'prosecco', 'macabeo', 'viura', 'xarel', 'parellada',
  'melon de bourgogne', 'muscadet', 'marsanne', 'roussanne', 'silvaner', 'sylvaner', 'muller-thurgau',
  'müller-thurgau', 'colombard', 'arneis', 'fiano', 'greco', 'assyrtiko', 'picpoul', 'piquepoul',
  'godello', 'loureiro', 'pedro ximenez', 'palomino', 'verdicchio', 'pecorino', 'falanghina',
  'treixadura', 'savagnin', 'chasselas', 'huxelrebe', 'bacchus', 'scheurebe', 'weissburgunder',
  '샤르도네', '샤도네이', '소비뇽 블랑', '소비뇽블랑', '리슬링', '피노 그리', '피노그리',
  '모스카토', '뮈스까', '머스캣', '슈냉 블랑', '게뷔르츠', '세미용', '비오니에', '알바리뇨',
  '베르데호', '그뤼너 벨트리너', '트레비아노', '베르멘티노', '피노 블랑', '코르테제', '토론테스',
  '글레라', '마카베오', '실바너', '콜롱바르', '아시르티코', '베르디키오', '파랑기나', '피아노',
];

export function classifyGrapes(grapesStr = '', fallbackText = '') {
  const hay = `${grapesStr || ''}`.toLowerCase();
  const check = text => {
    const hasRed = RED_GRAPE_HINTS.some(k => text.includes(k));
    const hasWhite = WHITE_GRAPE_HINTS.some(k => text.includes(k));
    if (hasRed && hasWhite) return { type: 'BLEND', label: '적·청포도 블렌딩', kindKo: '' };
    if (hasRed) return { type: 'RED', label: '적포도(레드)', kindKo: '레드와인' };
    if (hasWhite) return { type: 'WHITE', label: '청포도(화이트)', kindKo: '화이트와인' };
    return null;
  };
  const direct = hay.trim() ? check(hay) : null;
  if (direct) return direct;
  const fb = `${fallbackText || ''}`.toLowerCase();
  if (fb.includes('champagne') || fb.includes('crémant') || fb.includes('cremant') || fb.includes('cava') || fb.includes('prosecco') || fb.includes('brut') || fb.includes('스파클링') || fb.includes('샴페인') || fb.includes('크레망') || fb.includes('까바') || fb.includes('프로세코')) {
    return { type: 'SPARKLING', label: '스파클링', kindKo: '스파클링와인' };
  }
  if (fb.includes('rosé') || fb.includes('rose') || fb.includes('로제')) {
    return { type: 'ROSE', label: '로제', kindKo: '로제와인' };
  }
  return fb.trim() ? check(fb) : null;
}

export function inferType(kind = '', profileId = 'wine', grapes = '', nameText = '') {
  const s = `${kind || ''} ${nameText || ''}`.toUpperCase();
  if (profileId === 'wine') {
    const k = String(kind || '').toUpperCase();
    if (k.includes('SPARK') || k.includes('스파클링') || k.includes('샴페인')) return 'SPARKLING';
    if (k.includes('ROSE') || k.includes('로제')) return 'ROSE';
    if (k.includes('ORANGE') || k.includes('오렌지')) return 'ORANGE';
    if (k.includes('WHITE') || k.includes('화이트')) return 'WHITE';
    if (k.includes('RED') || k.includes('레드')) return 'RED';
    const inferred = classifyGrapes(grapes, nameText);
    if (inferred && inferred.type !== 'BLEND') return inferred.type;
    return '';
  }
  if (profileId === 'sake') {
    if (s.includes('중국') || s.includes('백주') || s.includes('고량')) return '백주(고량주)';
    return '';
  }
  if (profileId === 'spirits') {
    if (s.includes('진') || s.includes('GIN')) return 'GIN';
    if (s.includes('럼') || s.includes('RUM')) return 'RUM';
    if (s.includes('데킬라') || s.includes('TEQUILA')) return 'TEQUILA';
    if (s.includes('보드카') || s.includes('VODKA')) return 'VODKA';
    if (s.includes('브랜디') || s.includes('꼬냑') || s.includes('BRANDY') || s.includes('COGNAC')) return 'BRANDY';
    if (s.includes('리큐르') || s.includes('LIQUEUR')) return 'LIQUEUR';
    return 'LIQUEUR';
  }
  if (s.includes('싱글몰트') || s.includes('SINGLE MALT')) return 'SINGLE MALT';
  if (s.includes('블렌디드') || s.includes('BLENDED')) return 'BLENDED';
  if (s.includes('라이') || s.includes('RYE')) return 'RYE';
  if (s.includes('버번') || s.includes('BOURBON')) return 'BOURBON';
  if (s.includes('일본') || s.includes('JAPAN')) return 'JAPANESE';
  if (s.includes('아이리') || s.includes('IRISH')) return 'IRISH';
  return '';
}

export function inferSubOption(kind = '', profileId = 'wine') {
  if (profileId === 'wine') {
    const s = String(kind || '');
    if (s.includes('내추럴') || s.includes('내츄럴') || s.toUpperCase().includes('NATURAL')) return 'NATURAL';
    return 'CONVENTIONAL';
  }
  if (profileId === 'sake') return '화냉(10℃)';
  if (profileId === 'spirits') return '온더락';
  return '니트';
}

export function defaultColorForProfile(profileId, type, nameText = '') {
  const txt = String(nameText || '').toLowerCase();
  if (profileId === 'sake') return '#f6f8f9';
  if (profileId === 'whisky') return '#dfa83e';
  if (profileId === 'spirits') {
    if (txt.includes('블루') || txt.includes('blue')) return '#1877cc';
    if (txt.includes('미도리') || txt.includes('멜론') || txt.includes('그린 민트')) return '#38a862';
    if (txt.includes('샤르트뢰즈') || txt.includes('라임') || txt.includes('애플') || txt.includes('압생트')) return '#88c43a';
    if (txt.includes('베일리스') || txt.includes('아마룰라') || txt.includes('크림')) return '#dec9ab';
    if (txt.includes('밀크') || txt.includes('요거트') || txt.includes('코코넛')) return '#f4ede1';
    if (txt.includes('깔루아') || txt.includes('커피') || txt.includes('예거') || txt.includes('페르넷')) return '#241612';
    if (txt.includes('카시스') || txt.includes('샴보드') || txt.includes('블랙베리') || txt.includes('베르무트')) return '#6e142d';
    if (txt.includes('캄파리')) return '#d93829';
    if (txt.includes('체리') || txt.includes('스트로베리') || txt.includes('석류')) return '#b81d38';
    if (txt.includes('아페롤') || txt.includes('오렌지')) return '#eb6a2b';
    if (txt.includes('리몬첼로') || txt.includes('레몬') || txt.includes('바나나')) return '#f2d94e';
    if (txt.includes('유자') || txt.includes('생제르맹') || txt.includes('엘더')) return '#f4eb9e';
    if (txt.includes('피치') || txt.includes('살구') || txt.includes('자몽')) return '#f39b6d';
    if (txt.includes('핑크') || txt.includes('로즈') || txt.includes('리치')) return '#ef9bb4';
    if (txt.includes('히비스커스') || txt.includes('라즈베리')) return '#d84b8a';
    if (txt.includes('바이올렛') || txt.includes('블루베리')) return '#6b3fa0';
    if (txt.includes('라벤더')) return '#a98bd6';
    if (txt.includes('아마레또') || txt.includes('디사론노') || txt.includes('초콜릿') || txt.includes('카카오')) return '#632f17';
    if (type === 'GIN' || type === 'VODKA' || type === 'TEQUILA') return '#f7fafc';
    if (type === 'BRANDY' || type === 'RUM') return '#a45a2a';
    return '#d9922b';
  }
  if (type === 'WHITE') return '#ece6c5';
  if (type === 'SPARKLING') return '#f4f1df';
  if (type === 'ROSE') return '#e0898e';
  if (type === 'ORANGE') return '#e2a94d';
  return '#941e3a';
}

const QUICK_WHERE = ['집', '레스토랑', '와인바', '위스키바', '칵테일바', '이자카야'];
const QUICK_WITH = ['혼자', '연인', '가족', '친구', '동료'];

function todayISO() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function polygonCoord(index, total, radius) {
  const angle = (2 * Math.PI * index) / total;
  return [115 + radius * Math.sin(angle), 108 - radius * Math.cos(angle)];
}

export function renderRadarSvg(values, interactive = false, axes = SHEET_PROFILES.wine.radarOrder) {
  const total = axes.length;
  const vals = axes.map(k => {
    const v = Number(values[k]);
    return v >= 1 && v <= 5 ? v : 0;
  });
  const hasAny = vals.some(v => v > 0);
  if (!interactive && !hasAny) return '';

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

  const dataPoly = hasAny
    ? `<polygon class="ts-radar-area" points="${polyPoints(vals.map(v => (v > 0 ? v * 14 : 7)))}"/>`
    : '';
  const dataDots = vals
    .map((v, i) => {
      if (v <= 0) return '';
      const [x, y] = polygonCoord(i, total, v * 14);
      return `<circle class="ts-radar-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`;
    })
    .join('');

  const hitTargets = interactive
    ? axes
        .map((key, i) =>
          [1, 2, 3, 4, 5]
            .map(lvl => {
              const [x, y] = polygonCoord(i, total, lvl * 14);
              return `<circle class="ts-radar-hit" data-axis="${key}" data-level="${lvl}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9"><title>${key} ${lvl}</title></circle>`;
            })
            .join('')
        )
        .join('')
    : '';

  const labels = axes
    .map((k, i) => {
      const [x, y] = polygonCoord(i, total, 90);
      return `<text class="ts-radar-label" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle">${k}</text>`;
    })
    .join('');

  return `<svg class="ts-radar ${interactive ? 'is-interactive' : ''}" viewBox="0 0 230 218" role="img" aria-label="시음 ${total}각형 차트">${grids}${spokes}${dataPoly}${dataDots}${hitTargets}${labels}</svg>`;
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

function clampTenths(v) {
  const n = Math.round(Number(v) * 10);
  if (!Number.isFinite(n)) return 40;
  return Math.max(0, Math.min(50, n));
}

function parseOptionalTenths(v) {
  if (v == null || v === '' || v === '미기록') return null;
  const n = Math.round(Number(v) * 10);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(50, n));
}

function formatTenths(tenths) {
  return (tenths / 10).toFixed(1);
}

function renderStarControl({ key, label, tenths, optional = false }) {
  const hasVal = tenths !== null;
  const pct = hasVal ? (tenths * 2).toFixed(1) : '0.0';
  const text = hasVal ? formatTenths(tenths) : '';
  return `<div class="ts-star-picker ${optional ? 'is-sub' : ''} ${hasVal ? '' : 'is-empty'}" data-star-group="${key}" aria-label="${label} (0.1 단위)">
    <span class="ts-star-label">${label}</span>
    <div class="ts-star-track" tabindex="0" role="slider" aria-label="${label} 별점 선택" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${text || '0'}" title="클릭하거나 드래그해서 0.1 단위로 평점 선택">
      <span class="ts-stars-bg" aria-hidden="true">★★★★★</span>
      <span class="ts-stars-fill" style="width:${pct}%" aria-hidden="true">★★★★★</span>
    </div>
    <div class="ts-star-stepper">
      <button type="button" class="ts-star-step" data-step="-1" aria-label="${label} 0.1점 내리기">−</button>
      <input type="number" class="ts-star-input" min="0" max="5" step="0.1" value="${text}" placeholder="—" aria-label="${label} 직접 입력">
      <button type="button" class="ts-star-step" data-step="1" aria-label="${label} 0.1점 올리기">+</button>
      ${optional ? `<button type="button" class="ts-star-clear" data-step="clear" title="미기록으로 비우기" aria-label="${label} 초기화" ${hasVal ? '' : 'hidden'}>×</button>` : ''}
    </div>
  </div>`;
}

export function renderSavedNote(note) {
  const profile = SHEET_PROFILES[note.profileType] || SHEET_PROFILES.wine;
  const tenths = note.stars != null && note.stars !== '' ? clampTenths(note.stars) : 0;
  const starText = formatTenths(tenths);
  const pct = (tenths * 2).toFixed(1);
  const starHtml = `<span class="ts-mini-stars"><span class="ts-mini-stars-bg">★★★★★</span><span class="ts-mini-stars-fill" style="width:${pct}%">★★★★★</span></span><strong class="ts-mini-score">${starText}</strong>`;
  const aromaT = parseOptionalTenths(note.aromaStars);
  const tasteT = parseOptionalTenths(note.tasteStars);
  const subRatings = [
    aromaT !== null ? `<span class="ts-sub-score">향 ★ ${formatTenths(aromaT)}</span>` : '',
    tasteT !== null ? `<span class="ts-sub-score">맛 ★ ${formatTenths(tasteT)}</span>` : '',
  ]
    .filter(Boolean)
    .join('');
  const colorName = ALL_COLOR_BY_HEX.get(String(note.color || '').toLowerCase());
  const colorPill = note.color
    ? `<span class="ts-color-chip"><i style="background:${esc(note.color)}"></i>${esc(colorName || note.color)}</span>`
    : '';
  const badges = [note.kind, note.method && note.method !== '미확인' ? note.method : '']
    .filter(Boolean)
    .map(b => `<span class="ts-badge">${esc(b)}</span>`)
    .join('');

  const metaParts = [
    note.price > 0 ? `${Number(note.price).toLocaleString('ko-KR')}원` : '',
    note.where ? `📍 ${note.where}` : '',
    note.with ? `👥 ${note.with}` : '',
    note.pairing ? `🍽️ ${note.pairing}` : '',
  ].filter(Boolean);

  const aromaTags = splitTags(note.aromas)
    .map(a => `<span class="ts-aroma-tag">${esc(a)}</span>`)
    .join('');

  const radar = renderRadarSvg(note, false, profile.radarOrder);
  const photo = String(note.photo || '').startsWith('data:image/jpeg;base64,')
    ? `<img class="ts-saved-photo" src="${esc(note.photo)}" alt="시음 사진">`
    : '';

  return `
    <article class="ts-saved-card" data-note-id="${esc(note.id)}">
      <div class="ts-saved-head">
        <div class="ts-saved-head-main">
          <div class="ts-saved-head-top">
            <span class="ts-saved-date">${esc(note.date)}</span>
            <span class="ts-saved-no">BOTTLE NO. ${esc(note.number || '-')}</span>
          </div>
          <div class="ts-saved-head-scores">
            <span class="ts-saved-stars" aria-label="전체 평점 ${starText}점">${starHtml}</span>
            ${subRatings}
          </div>
        </div>
        <div class="ts-saved-actions">
          <button type="button" class="ts-btn-ghost ts-btn-share" data-share-note="${esc(note.id)}">공유 카드</button>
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

export function mountTastingSheet(
  container,
  { wine, nextNumber, initialNote = null, officialPairings = [], officialProfile = null, onSubmit, onCancel }
) {
  const profileId = initialNote?.profileType || profileKeyForItem(wine);
  const profile = SHEET_PROFILES[profileId] || SHEET_PROFILES.wine;
  const pairingOptions = [...new Set([...officialPairings.slice(0, 5), ...profile.quickPairing])];
  const fullNameText = `${wine.name || ''} ${wine.en || ''}`;
  const inferredType = inferType(initialNote?.kind || wine.kind, profileId, initialNote?.grapes || wine.grapes || '', fullNameText);

  const defaultRegion =
    profileId === 'wine'
      ? wine.region || wine.country || ''
      : [officialProfile?.dist, officialProfile?.country || wine.country].filter(Boolean).join(' · ');
  const defaultGrapes =
    profileId === 'sake'
      ? officialProfile?.ricePr != null
        ? `${officialProfile.ricePr}%`
        : ''
      : wine.grapes || '';
  const defaultVintage =
    profileId === 'sake'
      ? officialProfile?.smv != null
        ? (officialProfile.smv > 0 ? `+${officialProfile.smv}` : String(officialProfile.smv))
        : ''
      : wine.vintage || '';
  const defaultAlc = officialProfile?.alc || wine.alc || '';

  const draftKey = !initialNote ? `cellarnote-draft:${wine.id}` : '';
  let restoredDraft = null;
  if (draftKey) {
    try {
      const rawDraft = safeGet(draftKey, '');
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft);
        if (parsed && typeof parsed === 'object') restoredDraft = parsed;
      }
    } catch {
      safeRemove(draftKey);
    }
  }
  const srcNote = initialNote || restoredDraft;

  const tasteInit = {};
  for (const row of profile.tasteRows) {
    tasteInit[row.key] = Number(srcNote?.[row.key]) || 0;
  }

  const state = {
    id: initialNote?.id || null,
    profileType: profileId,
    date: srcNote?.date || todayISO(),
    number: srcNote?.number || nextNumber,
    ratings: {
      overall: srcNote?.stars != null && srcNote.stars !== '' ? clampTenths(srcNote.stars) : 40,
      aroma: parseOptionalTenths(srcNote?.aromaStars),
      taste: parseOptionalTenths(srcNote?.tasteStars),
    },
    name: srcNote?.name || wine.name || '',
    kind: (srcNote?.kind || inferredType || wine.kind || ''),
    method:
      srcNote?.method && srcNote.method !== '미확인'
        ? srcNote.method
        : inferSubOption(wine.kind, profileId),
    grapes: srcNote?.grapes ?? defaultGrapes,
    region: srcNote?.region ?? defaultRegion,
    vintage: srcNote?.vintage ?? defaultVintage,
    alc: srcNote?.alc ?? defaultAlc,
    price: srcNote?.price ?? wine.price ?? '',
    where: srcNote?.where || '',
    with: srcNote?.with || '',
    pairing: srcNote?.pairing || '',
    color: srcNote?.color || defaultColorForProfile(profileId, inferredType, fullNameText),
    aromas: new Set(splitTags(srcNote?.aromas)),
    aromaCat: 'all',
    taste: tasteInit,
    memo: srcNote?.memo || '',
    photoDataUrl: initialNote?.photo || '',
    photoFile: null,
  };

  const colorMap = new Map(profile.colors.map(c => [c.hex.toLowerCase(), c.name]));
  const officialAromaHint = officialProfile?.aromas ? `보틀벙커 공식 향: ${officialProfile.aromas}` : '';

  function buildHtml() {
    const colorName = colorMap.get(String(state.color).toLowerCase()) || ALL_COLOR_BY_HEX.get(String(state.color).toLowerCase()) || '직접 선택';
    const pairingSet = new Set(splitTags(state.pairing));
    const fl = profile.fieldLabels;
    const mobileSwatchCols = profile.colors.length <= 8 ? 4 : profile.colors.length <= 15 ? 5 : 7;
    const metaSummaryParts = [
      state.kind || '',
      state.price ? `${Number(state.price).toLocaleString('ko-KR')}원` : '',
      state.photoDataUrl ? '사진 1장' : '',
      state.where ? `📍 ${state.where}` : '',
    ].filter(Boolean);
    const metaSummaryText = metaSummaryParts.length ? metaSummaryParts.join(' · ') : '사진 추가 · 상세 정보 입력';

    return `
      <form id="taste" class="ts-card" novalidate>
        <div class="ts-ribbon" aria-hidden="true"><span>${esc(profile.ribbon)}</span></div>
        <div class="ts-content">
          ${restoredDraft ? `<div class="ts-draft-bar" id="tsDraftBar"><span>작성 중이던 임시 저장 내용을 불러왔습니다.</span><button type="button" id="tsClearDraftBtn">초안 비우기</button></div>` : ''}
          <div class="ts-topbar">
            <label class="ts-inline-field ts-date-field">
              <span class="ts-key">TASTING DATE</span>
              <input type="date" name="date" value="${esc(state.date)}" required>
            </label>
            ${renderStarControl({ key: 'overall', label: '총평', tenths: state.ratings.overall, optional: false })}
            <label class="ts-inline-field ts-no-field">
              <span class="ts-key">BOTTLE NO.</span>
              <input type="number" name="number" min="1" value="${esc(state.number)}" required>
            </label>
          </div>

          <div class="ts-upper-wrap" id="tsUpperWrap">
            <button type="button" class="ts-fold-toggle" id="tsMetaToggle" aria-expanded="false" aria-controls="tsUpperBody">
              <span class="ts-fold-main">
                <strong>📷 사진 · 기본 정보 · 장소/페어링</strong>
                <small id="tsMetaSummary">${esc(metaSummaryText)}</small>
              </span>
              <span class="ts-fold-arrow" aria-hidden="true">펼치기 ▾</span>
            </button>
            <div class="ts-upper" id="tsUpperBody">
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
                  <input type="text" name="name" value="${esc(state.name)}" placeholder="상품 이름">
                </label>

                <div class="ts-line ts-check-row">
                  <span class="ts-key">${esc(profile.typeLabel)}</span>
                  <div class="ts-checks">
                    ${profile.types
                      .map(
                        t => `<button type="button" class="ts-check-btn ${state.kind === t.value ? 'checked' : ''}" data-type="${esc(t.value)}"><span class="ts-box">${renderCheckMark()}</span>${esc(t.label)}</button>`
                      )
                      .join('')}
                  </div>
                </div>

                <div class="ts-line ts-check-row">
                  <span class="ts-key">${esc(profile.subLabel)}</span>
                  <div class="ts-checks">
                    ${profile.subOptions
                      .map(
                        m => `<button type="button" class="ts-check-btn ${state.method === m.value ? 'checked' : ''}" data-method="${esc(m.value)}"><span class="ts-box">${renderCheckMark()}</span>${esc(m.label)}</button>`
                      )
                      .join('')}
                  </div>
                </div>

                <label class="ts-line">
                  <span class="ts-key">${esc(fl.grapes.label)}</span>
                  <input type="text" name="grapes" value="${esc(state.grapes)}" placeholder="${esc(fl.grapes.placeholder)}">
                </label>
                ${
                  profile.extraChips.length
                    ? `<div class="ts-quick-row">${profile.extraChips.map(v => `<button type="button" class="ts-chip ${state.grapes.includes(v) ? 'on' : ''}" data-quick-extra="${esc(v)}">${esc(v)}</button>`).join('')}</div>`
                    : ''
                }

                <label class="ts-line">
                  <span class="ts-key">${esc(fl.region.label)}</span>
                  <input type="text" name="region" value="${esc(state.region)}" placeholder="${esc(fl.region.placeholder)}">
                </label>

                <div class="ts-line-pair">
                  <label class="ts-line">
                    <span class="ts-key">${esc(fl.vintage.label)}</span>
                    <input type="text" name="vintage" value="${esc(state.vintage)}" placeholder="${esc(fl.vintage.placeholder)}">
                  </label>
                  <label class="ts-line">
                    <span class="ts-key">${esc(fl.alc.label)}</span>
                    <input type="text" name="alc" value="${esc(state.alc)}" placeholder="${esc(fl.alc.placeholder)}">
                  </label>
                </div>

                <div class="ts-line-pair ts-pair-blocks">
                  <div class="ts-field-block">
                    <label class="ts-line">
                      <span class="ts-key">PRICE</span>
                      <input type="number" name="price" min="0" value="${esc(state.price)}" placeholder="원">
                    </label>
                  </div>
                  <div class="ts-field-block">
                    <label class="ts-line">
                      <span class="ts-key">WHERE</span>
                      <input type="text" name="where" value="${esc(state.where)}" placeholder="시음 장소">
                    </label>
                    <div class="ts-quick-row">
                      ${QUICK_WHERE.map(v => `<button type="button" class="ts-chip ${state.where === v ? 'on' : ''}" data-quick-where="${v}">${v}</button>`).join('')}
                    </div>
                  </div>
                </div>

                <div class="ts-line-pair ts-pair-blocks">
                  <div class="ts-field-block">
                    <label class="ts-line">
                      <span class="ts-key">WITH</span>
                      <input type="text" name="with" value="${esc(state.with)}" placeholder="함께한 사람">
                    </label>
                    <div class="ts-quick-row">
                      ${QUICK_WITH.map(v => `<button type="button" class="ts-chip ${state.with === v ? 'on' : ''}" data-quick-with="${v}">${v}</button>`).join('')}
                    </div>
                  </div>
                  <div class="ts-field-block">
                    <label class="ts-line">
                      <span class="ts-key">PAIRING</span>
                      <input type="text" name="pairing" value="${esc(state.pairing)}" placeholder="페어링 안주">
                    </label>
                    <div class="ts-quick-row">
                      ${pairingOptions.map(v => `<button type="button" class="ts-chip ${pairingSet.has(v) ? 'on' : ''}" data-quick-pairing="${esc(v)}">${esc(v)}</button>`).join('')}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <section class="ts-section">
            <div class="ts-section-head">
              <span class="ts-tag-pill">COLOR</span>
              <span class="ts-hint" id="tsColorLabel">${esc(colorName)}</span>
            </div>
            <div class="ts-color-bar" style="--swatch-cols:${profile.colors.length > 15 ? Math.ceil(profile.colors.length / 2) : profile.colors.length};--swatch-cols-m:${mobileSwatchCols}" role="radiogroup" aria-label="색상 선택">
              ${profile.colors
                .map(
                  c => `<button type="button" class="ts-swatch ${state.color.toLowerCase() === c.hex ? 'checked' : ''}" data-color="${c.hex}" title="${c.name}" aria-label="${c.name}">
                  <span class="ts-swatch-top" style="background:${c.hex}"></span>
                  <span class="ts-swatch-bot">${renderCheckMark()}</span>
                </button>`
                )
                .join('')}
            </div>
          </section>

          <section class="ts-section">
            <div class="ts-section-head">
              <span class="ts-tag-pill">SMELL</span>
              ${renderStarControl({ key: 'aroma', label: '향 평점', tenths: state.ratings.aroma, optional: true })}
              <span class="ts-hint" id="tsAromaCount">${state.aromas.size ? `${state.aromas.size}개 향 선택됨` : '느껴지는 향을 클릭해 동그라미 치세요'}</span>
              <div class="ts-cat-tabs">
                ${profile.aromaCategories.map(c => `<button type="button" class="ts-cat ${state.aromaCat === c.id ? 'active' : ''}" data-cat="${c.id}">${c.label}</button>`).join('')}
              </div>
            </div>
            ${officialAromaHint ? `<p class="ts-official-hint">${esc(officialAromaHint)}</p>` : ''}
            <div class="ts-aroma-board" id="tsAromaBoard">
              ${profile.aromas
                .map(a => {
                  const selected = state.aromas.has(a.name);
                  const hidden = state.aromaCat !== 'all' && a.cat !== state.aromaCat;
                  const icon = a.svg ? a.svg : `<span class="ts-emoji">${a.emoji}</span>`;
                  return `<button type="button" class="ts-aroma ${selected ? 'selected' : ''} ${hidden ? 'is-hidden' : ''}" data-aroma="${esc(a.name)}" data-aroma-cat="${a.cat}" aria-pressed="${selected}">
                    ${renderCircleRing()}
                    <span class="ts-aroma-icon">${icon}</span>
                    <span class="ts-aroma-name">${esc(a.name)}</span>
                  </button>`;
                })
                .join('')}
            </div>
            <div class="ts-aroma-footer">
              <div class="ts-selected-aromas" id="tsSelectedAromas">
                ${[...state.aromas].map(a => `<button type="button" class="ts-selected-pill" data-remove-aroma="${esc(a)}">${esc(a)} ×</button>`).join('')}
              </div>
              <div class="ts-custom-aroma">
                <span class="ts-custom-aroma-label">직접 추가</span>
                <input type="text" id="tsCustomAromaInput" placeholder="목록에 없는 향 입력 (쉼표 구분)">
                <button type="button" id="tsAddAromaBtn">+ 추가</button>
              </div>
            </div>
          </section>

          <section class="ts-section">
            <div class="ts-section-head">
              <span class="ts-tag-pill">TASTE</span>
              <button type="button" class="ts-help-btn" id="tsTasteHelpBtn" aria-expanded="false" aria-controls="tsTasteHelp" aria-label="맛 평가 용어 설명" title="맛 평가 용어 설명">?</button>
              ${renderStarControl({ key: 'taste', label: '맛 평점', tenths: state.ratings.taste, optional: true })}
              <span class="ts-hint">단계 버튼이나 ${profile.shapeLabel} 차트를 클릭하면 실시간 반영됩니다</span>
              <button type="button" class="ts-btn-ghost" id="tsClearTaste">초기화</button>
            </div>
            <div class="ts-taste-help" id="tsTasteHelp" hidden>
              <div class="ts-taste-help-head">
                <strong>맛 평가 항목 안내 (${profile.tasteRows.length}축)</strong>
                <button type="button" class="ts-taste-help-close" id="tsTasteHelpClose" aria-label="설명 닫기">닫기</button>
              </div>
              <dl class="ts-taste-help-list">
                ${profile.tasteRows
                  .map(
                    row => `<div class="ts-taste-help-item">
                      <dt><span>${esc(row.key)}</span><small>${esc(row.low)} ↔ ${esc(row.high)}</small></dt>
                      <dd>${esc(row.desc || '')}</dd>
                    </div>`
                  )
                  .join('')}
              </dl>
            </div>
            <div class="ts-taste-grid">
              <div class="ts-taste-matrix" id="tsTasteMatrix">
                ${profile.tasteRows
                  .map(row => {
                    const val = state.taste[row.key];
                    return `<div class="ts-taste-row" data-taste-row="${esc(row.key)}">
                      <strong class="ts-taste-key" title="${esc(row.desc || '')}">${esc(row.key)}</strong>
                      <span class="ts-pole-range" aria-hidden="true">${esc(row.low)} ↔ ${esc(row.high)}</span>
                      <span class="ts-pole low">${esc(row.low)}</span>
                      <div class="ts-taste-boxes">
                        ${[1, 2, 3, 4, 5]
                          .map(
                            lvl => `<button type="button" class="ts-taste-box ${val === lvl ? 'checked' : ''}" data-taste-key="${esc(row.key)}" data-taste-val="${lvl}" aria-label="${esc(row.key)} ${lvl}" aria-pressed="${val === lvl}"><span class="ts-taste-num" aria-hidden="true">${lvl}</span>${renderCheckMark()}</button>`
                          )
                          .join('')}
                      </div>
                      <span class="ts-pole high">${esc(row.high)}</span>
                    </div>`;
                  })
                  .join('')}
              </div>
              <div class="ts-radar-wrap" id="tsRadarWrap">
                ${renderRadarSvg(state.taste, true, profile.radarOrder)}
              </div>
            </div>
          </section>

          <section class="ts-section">
            <div class="ts-section-head">
              <span class="ts-tag-pill">NOTE</span>
              <span class="ts-hint">키워드를 클릭하거나 자유롭게 기록하세요</span>
            </div>
            <div class="ts-quick-row ts-note-chips">
              ${profile.quickNotes.map(phrase => `<button type="button" class="ts-chip ${state.memo.includes(phrase) ? 'on' : ''}" data-quick-note="${esc(phrase)}">+ ${esc(phrase)}</button>`).join('')}
            </div>
            <textarea class="ts-note-pad" name="memo" rows="4" placeholder="처음 느낀 향, 입안에서의 변화, 피니시와 여운 등을 적어보세요…">${esc(state.memo)}</textarea>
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

  function syncStarControl(key, previewTenths = undefined) {
    const picker = form.querySelector(`[data-star-group="${key}"]`);
    if (!picker) return;
    const val = previewTenths !== undefined ? previewTenths : state.ratings[key];
    const hasVal = val !== null;
    const fill = picker.querySelector('.ts-stars-fill');
    const inp = picker.querySelector('.ts-star-input');
    const track = picker.querySelector('.ts-star-track');
    const clearBtn = picker.querySelector('.ts-star-clear');
    const text = hasVal ? formatTenths(val) : '';
    picker.classList.toggle('is-empty', !hasVal);
    if (fill) fill.style.width = hasVal ? `${(val * 2).toFixed(1)}%` : '0.0%';
    if (inp && document.activeElement !== inp) inp.value = text;
    if (track) track.setAttribute('aria-valuenow', text || '0');
    if (clearBtn) clearBtn.hidden = state.ratings[key] === null;
  }

  function setRatingTenths(key, nextTenths) {
    state.ratings[key] = nextTenths === null ? null : Math.max(0, Math.min(50, Math.round(nextTenths)));
    syncStarControl(key);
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
      const on = state.taste[k] === lvl;
      btn.classList.toggle('checked', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const wrap = form.querySelector('#tsRadarWrap');
    wrap.innerHTML = renderRadarSvg(state.taste, true, profile.radarOrder);
  }

  function setPhotoFile(file) {
    const msgEl = form.querySelector('#message');
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
      if (msgEl) msgEl.textContent = '이미지 파일만 첨부할 수 있습니다.';
      return;
    }
    state.photoFile = file;
    const reader = new FileReader();
    reader.onerror = () => {
      state.photoFile = null;
      if (msgEl) msgEl.textContent = '사진을 불러오지 못했습니다. 다시 선택해 주세요.';
    };
    reader.onload = () => {
      state.photoDataUrl = String(reader.result || '');
      const box = form.querySelector('#tsPhotoDrop');
      box.classList.add('has-photo');
      let img = box.querySelector('img');
      if (!img) {
        box.querySelector('.ts-photo-empty')?.remove();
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

  form.querySelectorAll('[data-star-group]').forEach(picker => {
    const key = picker.dataset.starGroup;
    const optional = key !== 'overall';
    const track = picker.querySelector('.ts-star-track');
    const inp = picker.querySelector('.ts-star-input');
    let dragging = false;

    function tenthsFromClientX(clientX) {
      const rect = track.getBoundingClientRect();
      if (!rect.width) return state.ratings[key] ?? 40;
      const ratio = (clientX - rect.left) / rect.width;
      if (ratio <= 0.01) return 0;
      return Math.max(1, Math.min(50, Math.round(ratio * 50)));
    }

    track.addEventListener('pointerdown', e => {
      dragging = true;
      try { track.setPointerCapture(e.pointerId); } catch {}
      setRatingTenths(key, tenthsFromClientX(e.clientX));
    });
    track.addEventListener('pointermove', e => {
      const t = tenthsFromClientX(e.clientX);
      if (dragging) setRatingTenths(key, t);
      else syncStarControl(key, t);
    });
    track.addEventListener('pointerup', e => {
      if (!dragging) return;
      dragging = false;
      setRatingTenths(key, tenthsFromClientX(e.clientX));
    });
    track.addEventListener('pointercancel', () => {
      dragging = false;
      syncStarControl(key);
    });
    track.addEventListener('mouseleave', () => {
      if (!dragging) syncStarControl(key);
    });
    track.addEventListener('keydown', e => {
      const base = state.ratings[key] ?? 30;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        setRatingTenths(key, base + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        setRatingTenths(key, base - 1);
      }
    });
    inp.addEventListener('input', () => {
      if (optional && inp.value.trim() === '') {
        state.ratings[key] = null;
        const fill = picker.querySelector('.ts-stars-fill');
        if (fill) fill.style.width = '0.0%';
        picker.classList.add('is-empty');
        const clearBtn = picker.querySelector('.ts-star-clear');
        if (clearBtn) clearBtn.hidden = true;
        return;
      }
      const val = Number(inp.value);
      if (Number.isFinite(val)) {
        state.ratings[key] = clampTenths(val);
        const fill = picker.querySelector('.ts-stars-fill');
        if (fill) fill.style.width = `${(state.ratings[key] * 2).toFixed(1)}%`;
        picker.classList.remove('is-empty');
        const clearBtn = picker.querySelector('.ts-star-clear');
        if (clearBtn) clearBtn.hidden = false;
      }
    });
    inp.addEventListener('blur', () => syncStarControl(key));
  });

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
    const stepBtn = e.target.closest('[data-step]');
    if (stepBtn) {
      const picker = stepBtn.closest('[data-star-group]');
      if (picker) {
        const key = picker.dataset.starGroup;
        if (stepBtn.dataset.step === 'clear') {
          setRatingTenths(key, null);
        } else {
          const delta = Number(stepBtn.dataset.step);
          const cur = state.ratings[key];
          setRatingTenths(key, cur === null ? (delta > 0 ? 35 : 25) : cur + delta);
        }
      }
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

    const qExtra = e.target.closest('[data-quick-extra]');
    if (qExtra && profile.extraChipsField) {
      const v = qExtra.dataset.quickExtra;
      const inp = form.elements[profile.extraChipsField];
      if (inp) {
        const set = new Set(splitTags(inp.value));
        if (set.has(v)) set.delete(v);
        else set.add(v);
        inp.value = [...set].join(', ');
        form.querySelectorAll('[data-quick-extra]').forEach(b => b.classList.toggle('on', set.has(b.dataset.quickExtra)));
      }
      return;
    }

    const colorBtn = e.target.closest('[data-color]');
    if (colorBtn) {
      state.color = colorBtn.dataset.color;
      form.querySelectorAll('[data-color]').forEach(b => b.classList.toggle('checked', b.dataset.color === state.color));
      const label = form.querySelector('#tsColorLabel');
      if (label) label.textContent = colorMap.get(state.color.toLowerCase()) || state.color;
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

    if (e.target.closest('#tsTasteHelpBtn')) {
      const btn = form.querySelector('#tsTasteHelpBtn');
      const box = form.querySelector('#tsTasteHelp');
      if (btn && box) {
        const nextOpen = box.hidden;
        box.hidden = !nextOpen;
        btn.classList.toggle('active', nextOpen);
        btn.setAttribute('aria-expanded', String(nextOpen));
      }
      return;
    }

    if (e.target.closest('#tsTasteHelpClose')) {
      const btn = form.querySelector('#tsTasteHelpBtn');
      const box = form.querySelector('#tsTasteHelp');
      if (box) box.hidden = true;
      if (btn) {
        btn.classList.remove('active');
        btn.setAttribute('aria-expanded', 'false');
      }
      return;
    }

    if (e.target.closest('#tsClearTaste')) {
      for (const k of profile.radarOrder) state.taste[k] = 0;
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
      qNote.classList.add('on');
      ta.focus();
      return;
    }

    if (e.target.closest('#tsMetaToggle')) {
      const wrap = form.querySelector('#tsUpperWrap');
      const btn = form.querySelector('#tsMetaToggle');
      if (wrap && btn) {
        const nextOpen = !wrap.classList.contains('is-open');
        wrap.classList.toggle('is-open', nextOpen);
        btn.setAttribute('aria-expanded', String(nextOpen));
        const arrow = btn.querySelector('.ts-fold-arrow');
        if (arrow) arrow.textContent = nextOpen ? '접기 ▴' : '펼치기 ▾';
      }
      return;
    }

    if (e.target.closest('#tsClearDraftBtn') && draftKey) {
      safeRemove(draftKey);
      mountTastingSheet(container, { wine, nextNumber, initialNote: null, officialPairings, officialProfile, onSubmit, onCancel });
      return;
    }

    if (e.target.closest('#tsCancelBtn') && onCancel) {
      onCancel();
    }
  });

  // Auto-save draft for new notes so iOS Safari tab reloads never lose typed tasting notes
  let draftTimer = null;
  function scheduleDraftSave() {
    if (!draftKey) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      const tasteDraft = {};
      for (const row of profile.tasteRows) {
        if (state.taste[row.key]) tasteDraft[row.key] = state.taste[row.key];
      }
      const payload = {
        date: form.elements.date?.value || state.date,
        number: form.elements.number?.value || state.number,
        stars: formatTenths(state.ratings.overall),
        ...(state.ratings.aroma !== null ? { aromaStars: formatTenths(state.ratings.aroma) } : {}),
        ...(state.ratings.taste !== null ? { tasteStars: formatTenths(state.ratings.taste) } : {}),
        name: form.elements.name?.value || state.name,
        kind: state.kind,
        method: state.method,
        grapes: form.elements.grapes?.value ?? state.grapes,
        region: form.elements.region?.value ?? state.region,
        vintage: form.elements.vintage?.value ?? state.vintage,
        alc: form.elements.alc?.value ?? state.alc,
        price: form.elements.price?.value ?? state.price,
        where: form.elements.where?.value || '',
        with: form.elements.with?.value || '',
        pairing: form.elements.pairing?.value || '',
        color: state.color,
        aromas: [...state.aromas].join(', '),
        ...tasteDraft,
        memo: form.elements.memo?.value || '',
      };
      const hasUserInput = Boolean(
        payload.memo.trim() ||
        payload.aromas ||
        payload.where ||
        payload.with ||
        payload.pairing ||
        Object.keys(tasteDraft).length ||
        state.ratings.overall !== 40 ||
        state.ratings.aroma !== null ||
        state.ratings.taste !== null
      );
      if (hasUserInput) safeSet(draftKey, JSON.stringify(payload));
      else safeRemove(draftKey);
    }, 300);
  }
  form.addEventListener('input', scheduleDraftSave);
  form.addEventListener('click', e => {
    if (!e.target.closest('#tsCancelBtn') && !e.target.closest('#tsClearDraftBtn') && !e.target.closest('.ts-btn-save')) {
      scheduleDraftSave();
    }
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    clearTimeout(draftTimer);
    addCustomAroma();
    const saveBtn = form.querySelector('.ts-btn-save');
    const msgEl = form.querySelector('#message');
    saveBtn.disabled = true;
    msgEl.textContent = '';

    try {
      let photo = state.photoDataUrl;
      if (state.photoFile && state.photoFile.size) {
        photo = await compressPhotoFile(state.photoFile, 1200, 0.82);
      }

      const tastePayload = {};
      for (const row of profile.tasteRows) {
        tastePayload[row.key] = state.taste[row.key] ? String(state.taste[row.key]) : '미기록';
      }

      const entry = {
        id: state.id || generateUuid(),
        wine: String(wine.id),
        profileType: profileId,
        date: form.elements.date.value || todayISO(),
        number: form.elements.number.value || String(nextNumber),
        stars: formatTenths(state.ratings.overall),
        ...(state.ratings.aroma !== null ? { aromaStars: formatTenths(state.ratings.aroma) } : {}),
        ...(state.ratings.taste !== null ? { tasteStars: formatTenths(state.ratings.taste) } : {}),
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
        ...tastePayload,
        memo: form.elements.memo.value.trim(),
        updatedAt: new Date().toISOString(),
      };
      if (photo) entry.photo = photo;

      try {
        await onSubmit(entry);
      } catch (saveErr) {
        // Retry once with stronger photo compression if browser storage quota was hit
        if (saveErr?.name === 'QuotaExceededError' && state.photoFile && state.photoFile.size) {
          entry.photo = await compressPhotoFile(state.photoFile, 760, 0.6);
          await onSubmit(entry);
        } else {
          throw saveErr;
        }
      }
      if (draftKey) safeRemove(draftKey);
    } catch (err) {
      msgEl.textContent = '저장 실패 · ' + friendlyError(err);
      saveBtn.disabled = false;
    }
  });
}
