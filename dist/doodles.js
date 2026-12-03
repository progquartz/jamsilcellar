// Unified 3D-shaded Watercolor + Fineliner Doodle SVG Kit
// - Wine type palette & 3D-shaded doodle wine bottle placeholders (for 1,578 unphotographed wines)
// - All 46 unified aroma doodle SVG icons (replacing all 28 inconsistent OS emojis)

let uidCounter = 0;

export function getWineVisualProfile(kind = '') {
  const s = String(kind || '').toUpperCase();
  if (s.includes('스파클링') || s.includes('SPARK') || s.includes('샴페인')) {
    return { key: 'sparkling', dot: '#c8a645', capsule: '#c8a645', dark: '#233b24', mid: '#486d42', label: '#fff9e6', shape: 'champagne' };
  }
  if (s.includes('화이트') || s.includes('WHITE')) {
    return { key: 'white', dot: '#c9b148', capsule: '#b99c38', dark: '#544e1e', mid: '#978d39', label: '#fffdf2', shape: 'burgundy' };
  }
  if (s.includes('로제') || s.includes('ROSE')) {
    return { key: 'rose', dot: '#d67080', capsule: '#d67080', dark: '#a65a66', mid: '#e8a2ac', label: '#fff9f8', shape: 'bordeaux' };
  }
  if (s.includes('오렌지') || s.includes('ORANGE') || s.includes('디저트') || s.includes('주정강화')) {
    return { key: 'amber', dot: '#cf8836', capsule: '#b87228', dark: '#5c3314', mid: '#a8652e', label: '#fdf5e3', shape: 'bordeaux' };
  }
  if (s.includes('내추럴') || s.includes('내츄럴') || s.includes('NATURAL')) {
    return { key: 'natural', dot: '#5f8769', capsule: '#587d62', dark: '#352620', mid: '#6e4e3f', label: '#faf4e6', shape: 'burgundy' };
  }
  if (s.includes('선물세트')) {
    return { key: 'gift', dot: '#8c283b', capsule: '#c49b46', dark: '#3d1019', mid: '#782233', label: '#fff9eb', shape: 'bordeaux' };
  }
  if (s.includes('논알콜')) {
    return { key: 'nonalc', dot: '#6e8a9c', capsule: '#5e7a8c', dark: '#2d414d', mid: '#5f7e90', label: '#f8fbfc', shape: 'bordeaux' };
  }
  // Default: Red wine
  return { key: 'red', dot: '#982036', capsule: '#8c1a2f', dark: '#340b14', mid: '#6f1a2b', label: '#fcf6ea', shape: 'bordeaux' };
}

export function renderDoodleBottlePlaceholder(kind = '') {
  const p = getWineVisualProfile(kind);
  const uid = 'db' + (++uidCounter);
  const bodyPath = p.shape === 'champagne'
    ? 'M34 11 h12 v22 c0 12 14 22 14 38 v44 c0 5-4 8-9 8 H29 c-5 0-9-3-9-8 V71 c0-16 14-26 14-38 Z'
    : p.shape === 'burgundy'
      ? 'M34.5 11 h11 v20 c0 11 13.5 20 13.5 35 v49 c0 5-4 8-9 8 H30 c-5 0-9-3-9-8 V66 c0-15 13.5-24 13.5-35 Z'
      : 'M34 11 h12 v21 c0 7 12.5 10 12.5 22 v61 c0 5-4 8-9 8 H30.5 c-5 0-9-3-9-8 V54 c0-12 12.5-15 12.5-22 Z';

  return `<svg class="doodle-bottle-svg" viewBox="0 0 80 132" role="img" aria-label="와인 보틀 일러스트">
    <defs>
      <linearGradient id="${uid}_b" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="${p.dark}"/>
        <stop offset="28%" stop-color="${p.mid}"/>
        <stop offset="58%" stop-color="${p.dark}"/>
        <stop offset="88%" stop-color="#1a0b0e"/>
        <stop offset="100%" stop-color="${p.mid}"/>
      </linearGradient>
      <linearGradient id="${uid}_c" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#3c0c15"/>
        <stop offset="38%" stop-color="${p.capsule}"/>
        <stop offset="100%" stop-color="#2c0810"/>
      </linearGradient>
      <linearGradient id="${uid}_l" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#e7dcc7"/>
        <stop offset="28%" stop-color="${p.label}"/>
        <stop offset="78%" stop-color="#f7f0e2"/>
        <stop offset="100%" stop-color="#d4c4aa"/>
      </linearGradient>
    </defs>
    <ellipse cx="42" cy="124" rx="20" ry="4.5" fill="rgba(54,28,22,0.20)"/>
    <path d="${bodyPath}" fill="url(#${uid}_b)" fill-opacity="0.88" stroke="#2c1916" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M33.5 9.5 h13 v13.5 h-13 Z" fill="url(#${uid}_c)" stroke="#2c1916" stroke-width="1.5"/>
    <rect x="32.5" y="9.5" width="15" height="3.2" rx="1.2" fill="#e6c478" stroke="#2c1916" stroke-width="1.1"/>
    <path d="M22.5 64 Q40 67.5 57.5 64 V98 Q40 101.5 22.5 98 Z" fill="url(#${uid}_l)" stroke="#2c1916" stroke-width="1.35"/>
    <circle cx="40" cy="74" r="4.2" fill="${p.dot}" fill-opacity="0.24" stroke="${p.dot}" stroke-width="1.2"/>
    <path d="M29 84 h22 M32 89.5 h16 M34 94 h12" stroke="#472d28" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M27.5 58 c1-9 5-15 8-22 v-10" fill="none" stroke="#ffffff" stroke-opacity="0.46" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M26.5 67 v44" fill="none" stroke="#ffffff" stroke-opacity="0.26" stroke-width="2" stroke-linecap="round"/>
    <path d="M53.5 69 v40" fill="none" stroke="#ffe0c2" stroke-opacity="0.18" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`;
}

// 46 Unified Fineliner + Watercolor Shaded Aroma SVG Icons (consistent 28x28 art style!)
export const AROMA_SVGS = {
  // --- FRUIT (18) ---
  '레몬': '<svg viewBox="0 0 28 28" aria-hidden="true"><ellipse cx="14" cy="15.5" rx="9" ry="6.6" fill="#f3d85b" stroke="#3c2622" stroke-width="1.4"/><path d="M5.2 15.5 c1.5 2.8 5 4.2 8.8 4.2 c3.8 0 7.2-1.4 8.8-4.2" fill="#d9b22e" fill-opacity="0.35"/><path d="M14 9 c1.6-3 4.2-3.6 5.8-2.4 -1.2 2.2-3.2 3.2-5.8 2.4 Z" fill="#5e9c40" stroke="#3c2622" stroke-width="1.15"/><ellipse cx="11.2" cy="13.2" rx="2.4" ry="1.1" fill="#fff" opacity="0.6" transform="rotate(-14 11.2 13.2)"/></svg>',
  '라임': '<svg viewBox="0 0 28 28" aria-hidden="true"><ellipse cx="14" cy="15.5" rx="8.8" ry="6.8" fill="#89c442" stroke="#3c2622" stroke-width="1.4"/><path d="M6 16.5 c2 3 5.5 4 8 4 c3.5 0 6.5-1.3 8-4" fill="#4f881e" fill-opacity="0.35"/><path d="M14 8.5 c1.4-2.8 4-3.6 5.8-2.6 -1.1 2.2-3 3.2-5.8 2.6 Z" fill="#4d8f2d" stroke="#3c2622" stroke-width="1.15"/><ellipse cx="11.5" cy="13" rx="2.2" ry="1" fill="#fff" opacity="0.5" transform="rotate(-15 11.5 13)"/></svg>',
  '자몽': '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="9.4" fill="#f29152" stroke="#3c2622" stroke-width="1.4"/><circle cx="14" cy="14" r="7.1" fill="#f77a72"/><path d="M14 7 v14 M7 14 h14 M9 9 l10 10 M19 9 L9 19" stroke="#fff4ea" stroke-width="1.2"/><circle cx="14" cy="14" r="1.4" fill="#fff4ea"/></svg>',
  '오렌지': '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="15.2" r="8.6" fill="#f08c2e" stroke="#3c2622" stroke-width="1.4"/><path d="M8 19.5 c2 2.5 5 3.6 8 3 c3-.6 5-2.8 6-5.5" fill="#c96114" fill-opacity="0.35"/><path d="M14 6.6 c0-1.6 1-2.6 2-3 M14.5 6.8 c2-1.8 4.8-1.5 5.4 0.6 -1.8 1.4-4 1.2-5.4-.6 Z" fill="#549438" stroke="#3c2622" stroke-width="1.15"/><circle cx="10.8" cy="12.2" r="1.8" fill="#fff" opacity="0.45"/></svg>',
  '사과': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 9.5 c-2.8-2-7.5-.5-7.5 4.8 c0 5.4 3.4 9.2 6.2 9.2 c.8 0 1-.4 1.3-.4 s.5.4 1.3.4 c2.8 0 6.2-3.8 6.2-9.2 c0-5.3-4.7-6.8-7.5-4.8 Z" fill="#d43f48" stroke="#3c2622" stroke-width="1.4"/><path d="M14 9.2 c0-2.5 1-4 2.5-4.6" fill="none" stroke="#5c3b22" stroke-width="1.5" stroke-linecap="round"/><path d="M14.8 7.5 c2-2 4.5-1.8 5.2 0.2 -1.8 1.4-3.8 1.2-5.2-.2 Z" fill="#5e9c40" stroke="#3c2622" stroke-width="1.1"/><ellipse cx="10.5" cy="13.5" rx="1.4" ry="2.4" fill="#fff" opacity="0.48" transform="rotate(-18 10.5 13.5)"/></svg>',
  '배': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 7.5 c2.2 0 3.2 2.4 3.8 4.8 c.8 2.8 3.2 4.2 3.2 7.2 c0 3.4-3 5.5-7 5.5 s-7-2.1-7-5.5 c0-3 2.4-4.4 3.2-7.2 c.6-2.4 1.6-4.8 3.8-4.8 Z" fill="#d9ce62" stroke="#3c2622" stroke-width="1.4"/><path d="M14 7.5 c0-2 1-3.2 2.2-3.8" fill="none" stroke="#5c3b22" stroke-width="1.5" stroke-linecap="round"/><ellipse cx="11.2" cy="17.5" rx="1.3" ry="2.6" fill="#fff" opacity="0.48" transform="rotate(-12 11.2 17.5)"/></svg>',
  '복숭아': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 9.5 c-2.5-1.8-7.5-.5-7.5 4.8 c0 5.4 4.2 8.8 7.5 9.8 c3.3-1 7.5-4.4 7.5-9.8 c0-5.3-5-6.6-7.5-4.8 Z" fill="#f5a28c" stroke="#3c2622" stroke-width="1.4"/><path d="M14 10 c-1.6 3.5-1.4 9.5 0 13.5" fill="none" stroke="#c75d4e" stroke-width="1.2" opacity="0.6"/><path d="M14.5 8.5 c2-2.2 4.8-2 5.6 0 -1.8 1.5-4 1.4-5.6 0 Z" fill="#5e9c40" stroke="#3c2622" stroke-width="1.1"/></svg>',
  '청포도': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 4 v4" stroke="#5c3b22" stroke-width="1.6" stroke-linecap="round"/><g fill="#9cd14f" stroke="#3c2622" stroke-width="1.15"><circle cx="10.8" cy="11.2" r="2.9"/><circle cx="17.2" cy="11.2" r="2.9"/><circle cx="14" cy="10.2" r="2.9"/><circle cx="11.4" cy="15.8" r="2.9"/><circle cx="16.6" cy="15.8" r="2.9"/><circle cx="14" cy="14.8" r="2.9"/><circle cx="14" cy="19.8" r="2.9"/></g></svg>',
  '딸기': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 23.5 c-3.8-1.5-7.2-6.5-7.2-10.5 c0-3 2.8-4.5 7.2-4.5 s7.2 1.5 7.2 4.5 c0 4-3.4 9-7.2 10.5 Z" fill="#dc4352" stroke="#3c2622" stroke-width="1.4"/><path d="M9.2 9.5 l2.6-2.8 l2.2 2.2 l2.2-2.2 l2.6 2.8 l-4.8 1.4 Z" fill="#56963d" stroke="#3c2622" stroke-width="1.1" stroke-linejoin="round"/><g fill="#fde8a6"><circle cx="11.5" cy="13.5" r=".75"/><circle cx="16.5" cy="13.5" r=".75"/><circle cx="14" cy="16" r=".75"/><circle cx="12" cy="18.5" r=".75"/><circle cx="16" cy="18.5" r=".75"/></g></svg>',
  '체리': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M10.5 16 Q12.5 7 18 5.5 Q16.5 10.5 18.5 17" fill="none" stroke="#476e34" stroke-width="1.5" stroke-linecap="round"/><circle cx="10" cy="19" r="4.5" fill="#c2293d" stroke="#3c2622" stroke-width="1.35"/><circle cx="18.2" cy="20" r="4.5" fill="#9e1c30" stroke="#3c2622" stroke-width="1.35"/><circle cx="8.6" cy="17.5" r="1.2" fill="#fff" opacity="0.55"/><circle cx="16.8" cy="18.5" r="1.2" fill="#fff" opacity="0.55"/></svg>',
  '블랙베리': '<svg viewBox="0 0 28 28" aria-hidden="true"><g fill="#4c3568" stroke="#2d1c3d" stroke-width="1.1"><circle cx="10.8" cy="12.2" r="3"/><circle cx="17.2" cy="12.2" r="3"/><circle cx="14" cy="10.4" r="3"/><circle cx="10.4" cy="16.8" r="3"/><circle cx="17.6" cy="16.8" r="3"/><circle cx="14" cy="15.2" r="3"/><circle cx="14" cy="19.8" r="3"/></g><path d="M9.5 8.5 c2.2-2.2 6.8-2.2 9 0 l-4.5 1.8 Z" fill="#52943b" stroke="#3c2622" stroke-width="1.1"/></svg>',
  '자두': '<svg viewBox="0 0 28 28" aria-hidden="true"><ellipse cx="14" cy="16.2" rx="7.6" ry="8.4" fill="#823c7e" stroke="#3c2622" stroke-width="1.4"/><path d="M14 8 c0-2.4 1.4-3.8 2.8-4.4" fill="none" stroke="#5c3b22" stroke-width="1.5" stroke-linecap="round"/><path d="M15 7.6 c2-1.8 4.8-1.4 5.4 .5 -1.8 1.4-3.8 1-5.4-.5 Z" fill="#5aa13c" stroke="#3c2622" stroke-width="1.1"/><path d="M14 8.5 c-1.8 3.2-1.8 11.2 0 15.2" fill="none" stroke="#4f1c52" stroke-width="1.15" opacity="0.65"/><ellipse cx="10.6" cy="13.8" rx="1.3" ry="2.4" fill="#fff" opacity="0.35" transform="rotate(-14 10.6 13.8)"/></svg>',
  '포도': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 4 v4" stroke="#5c3b22" stroke-width="1.6" stroke-linecap="round"/><g fill="#753d87" stroke="#3c2622" stroke-width="1.15"><circle cx="10.8" cy="11.2" r="2.9"/><circle cx="17.2" cy="11.2" r="2.9"/><circle cx="14" cy="10.2" r="2.9"/><circle cx="11.4" cy="15.8" r="2.9"/><circle cx="16.6" cy="15.8" r="2.9"/><circle cx="14" cy="14.8" r="2.9"/><circle cx="14" cy="19.8" r="2.9"/></g></svg>',
  '잼': '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="7.5" y="10.5" width="13" height="12.5" rx="3" fill="#c73647" stroke="#3c2622" stroke-width="1.35"/><rect x="8.5" y="6.2" width="11" height="4.2" rx="1.4" fill="#dfb973" stroke="#3c2622" stroke-width="1.25"/><rect x="10" y="14.2" width="8" height="5.2" rx="1" fill="#fff8ec" stroke="#3c2622" stroke-width="0.9"/><path d="M11.5 16.8 h5" stroke="#c73647" stroke-width="1.1" stroke-linecap="round"/></svg>',
  '파인애플': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 10 l-3.8-4.5 l2.6 1 l1.2-3 l1.2 3 l2.6-1 Z" fill="#55963c" stroke="#3c2622" stroke-width="1.15" stroke-linejoin="round"/><ellipse cx="14" cy="17.2" rx="6.2" ry="7.4" fill="#ebbc3e" stroke="#3c2622" stroke-width="1.35"/><path d="M10 13.5 l8 7.5 M18 13.5 l-8 7.5 M10 18 l5 5.5 M18 18 l-5 5.5" stroke="#9e6d1c" stroke-width="0.95" opacity="0.65"/></svg>',
  '멜론': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M5.5 17.5 a8.8 8.8 0 0 0 17 0 Z" fill="#82b858" stroke="#3c2622" stroke-width="1.4" stroke-linejoin="round"/><path d="M7.5 17.5 a6.8 6.8 0 0 0 13 0 Z" fill="#d8eb9e"/><path d="M11 19 l1 1.5 M14 19.5 v1.8 M17 19 l-1 1.5" stroke="#7d9e48" stroke-width="1.1" stroke-linecap="round"/></svg>',
  '망고': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M16.5 7.5 c3.8 1.5 5 6.8 2.8 11.4 c-2 4.2-6.2 6-9.2 4.6 c-2.8-1.3-3.5-4.8-1.5-9.5 c1.8-4.2 4.5-7.8 7.9-6.5 Z" fill="#f5a638" stroke="#3c2622" stroke-width="1.4"/><path d="M15.5 7.5 c1-2 2.8-2.8 4.2-2.2" fill="none" stroke="#528f38" stroke-width="1.5" stroke-linecap="round"/><ellipse cx="13" cy="13.5" rx="1.6" ry="3" fill="#fff" opacity="0.4" transform="rotate(24 13 13.5)"/></svg>',
  '바나나': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M7 19.5 c4.5 1.8 11.5-1.5 14-8.8 c.6-1.8 1-3.2 1.2-4.2 c-1.5 5.8-6.2 13.2-12.6 15.2 c-2 .6-3.4-.6-2.6-2.2 Z" fill="#f5d95b" stroke="#3c2622" stroke-width="1.4" stroke-linejoin="round"/><path d="M21.2 6.5 l1.5-1.2" stroke="#5c3b22" stroke-width="1.6" stroke-linecap="round"/></svg>',

  // --- FLORAL / HERB (8) ---
  '흰 꽃': '<svg viewBox="0 0 28 28" aria-hidden="true"><g fill="#fffdf8" stroke="#3c2622" stroke-width="1.15"><ellipse cx="14" cy="7.8" rx="2.7" ry="4.4"/><ellipse cx="14" cy="20.2" rx="2.7" ry="4.4"/><ellipse cx="7.8" cy="14" rx="4.4" ry="2.7"/><ellipse cx="20.2" cy="14" rx="4.4" ry="2.7"/><ellipse cx="9.6" cy="9.6" rx="2.5" ry="4" transform="rotate(-45 9.6 9.6)"/><ellipse cx="18.4" cy="18.4" rx="2.5" ry="4" transform="rotate(-45 18.4 18.4)"/><ellipse cx="18.4" cy="9.6" rx="2.5" ry="4" transform="rotate(45 18.4 9.6)"/><ellipse cx="9.6" cy="18.4" rx="2.5" ry="4" transform="rotate(45 9.6 18.4)"/></g><circle cx="14" cy="14" r="3.4" fill="#f0c248" stroke="#3c2622" stroke-width="1.1"/></svg>',
  '장미': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 16 v8 M14 21 c-2.8-1-4.2-2.2-4.2-3.6" fill="none" stroke="#48783a" stroke-width="1.6" stroke-linecap="round"/><circle cx="14" cy="11.5" r="6" fill="#d44a5e" stroke="#3c2622" stroke-width="1.35"/><path d="M11.5 11.2 c1.2-2.2 4.2-2.2 4.6 .5 c.4 2-2 3-3.5 1.8" fill="none" stroke="#fff5f4" stroke-width="1.25" stroke-linecap="round"/></svg>',
  '아카시아': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 5 v18" stroke="#588f3d" stroke-width="1.5" stroke-linecap="round"/><g fill="#fffdf5" stroke="#3c2622" stroke-width="1.05"><circle cx="11" cy="10" r="2.7"/><circle cx="17" cy="11.5" r="2.7"/><circle cx="11.5" cy="15" r="2.6"/><circle cx="16.5" cy="16.5" r="2.5"/><circle cx="14" cy="20" r="2.4"/></g></svg>',
  '허브': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 23 V8" stroke="#3c2622" stroke-width="1.4" stroke-linecap="round"/><path d="M14 18 c-4-1-6.5-3.5-6-6.2 c2.8-.2 5 1.8 6 6.2 Z M14 15 c4-1 6.5-3.5 6-6.2 c-2.8-.2-5 1.8-6 6.2 Z M14 11 c-2-2.5-1.5-5.2 0-6.2 c1.5 1 2 3.7 0 6.2 Z" fill="#63a355" stroke="#3c2622" stroke-width="1.2" stroke-linejoin="round"/></svg>',
  '채소': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M10 12 c0-2.5 2-4 4-4 s4 1.5 4 4 l-2.5 10.5 c-.4 1.4-2.6 1.4-3 0 Z" fill="#e67e3c" stroke="#3c2622" stroke-width="1.35"/><path d="M14 8 l-2.5-3.5 M14 8 v-4 M14 8 l2.5-3.5" stroke="#4f8f38" stroke-width="1.5" stroke-linecap="round"/><path d="M11.5 13 h3 M12.2 16.5 h2.8" stroke="#9e4718" stroke-width="1" stroke-linecap="round"/></svg>',
  '풀': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M7.5 22 c0-6 2-11 4-14 -1 5-1 10 0 14 M13.5 22 c0-7 1-13 2-16 0 6 1 11 1 16 M18.5 22 c0-5 2-9 4-12 -1 4-1 8-1 12" fill="none" stroke="#4e9436" stroke-width="2" stroke-linecap="round"/><path d="M5 22 h18" stroke="#3c2622" stroke-width="1.4" stroke-linecap="round"/></svg>',
  '낙엽': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 5 c4.5 2.5 7 7 6.5 11.5 c-.4 3-3 5.2-6.5 5.8 c-3.5-.6-6.1-2.8-6.5-5.8 C7 12 9.5 7.5 14 5 Z" fill="#cc6b35" stroke="#3c2622" stroke-width="1.35"/><path d="M14 6 v18 M14 13 l3.2-2.2 M14 16 l-3.2-2.2" stroke="#3c2622" stroke-width="1.15" stroke-linecap="round"/></svg>',
  '나무': '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="12" y="16.5" width="4" height="7" rx="1" fill="#8c5832" stroke="#3c2622" stroke-width="1.25"/><circle cx="14" cy="11.5" r="6.5" fill="#5c944c" stroke="#3c2622" stroke-width="1.35"/><circle cx="10.2" cy="13.5" r="4" fill="#6aa358" stroke="#3c2622" stroke-width="1.2"/><circle cx="17.8" cy="13.5" r="4" fill="#4f8240" stroke="#3c2622" stroke-width="1.2"/></svg>',

  // --- OAK / SWEET / SPICE (11) ---
  '오크': '<svg viewBox="0 0 28 28" aria-hidden="true"><ellipse cx="14" cy="14.5" rx="8.2" ry="9.4" fill="#be844e" stroke="#3c2622" stroke-width="1.4"/><path d="M6.4 10.8 h15.2 M6.4 18.2 h15.2" stroke="#453732" stroke-width="1.9"/><path d="M11 5.8 v17.4 M17 5.8 v17.4" stroke="#7d4f26" stroke-width="1"/></svg>',
  '바닐라': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M6.8 21.5 c4-5.2 10-10.2 14.4-13.2 M9 22.5 c5-4.2 10-8.2 13.2-11.2" fill="none" stroke="#633a22" stroke-width="2.2" stroke-linecap="round"/><circle cx="12.2" cy="12" r="3.4" fill="#f7e6a3" stroke="#3c2622" stroke-width="1.2"/><circle cx="12.2" cy="12" r="1.2" fill="#d99a26"/></svg>',
  '카라멜': '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="6" y="10.5" width="16" height="11" rx="2.5" fill="#cf8636" stroke="#3c2622" stroke-width="1.35"/><path d="M7 10.5 l3-3.2 h8 l3 3.2" fill="#e8ab58" stroke="#3c2622" stroke-width="1.25" stroke-linejoin="round"/></svg>',
  '꿀': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M8.5 11 h11 c1.4 2.2 1.8 6 1 9.5 c-.6 2.2-2.8 3-6.5 3 s-5.9-.8-6.5-3 c-.8-3.5-.4-7.3 1-9.5 Z" fill="#ebb038" stroke="#3c2622" stroke-width="1.35"/><rect x="8.5" y="7" width="11" height="4" rx="1.5" fill="#d98e2b" stroke="#3c2622" stroke-width="1.25"/><path d="M10.5 11 v4 c0 1.4 2 1.4 2 0 v-2 c0 1 2 1 2 0 v-2" fill="#f7d060" stroke="#3c2622" stroke-width="1"/></svg>',
  '아몬드': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 5 c4.8 3.6 7 9.6 5.4 14.6 -1.1 3.2-3.2 4.4-5.4 4.4 s-4.3-1.2-5.4-4.4 C7 14.6 9.2 8.6 14 5 Z" fill="#c78b50" stroke="#3c2622" stroke-width="1.35"/><path d="M12 11 c-.5 3.5 0 7 .8 9.5 M16 11 c.5 3.5 0 7-.8 9.5" fill="none" stroke="#855122" stroke-width="1.05" stroke-linecap="round"/></svg>',
  '빵': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M5.5 18.5 c0-4.8 3.8-8.5 8.5-8.5 s8.5 3.7 8.5 8.5 c0 2-1.4 3-3.5 3 h-10 c-2.1 0-3.5-1-3.5-3 Z" fill="#d9a157" stroke="#3c2622" stroke-width="1.4"/><path d="M10 12.5 l1.8 3.5 M14 11.8 l1.5 3.8 M17.5 12.8 l1.4 3.4" stroke="#7d4e1e" stroke-width="1.3" stroke-linecap="round"/></svg>',
  '초콜릿': '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="7" y="5.5" width="14" height="17" rx="2" fill="#6b3b28" stroke="#3c2622" stroke-width="1.35"/><path d="M7 11.2 h14 M7 16.8 h14 M14 5.5 v17" stroke="#3c2622" stroke-width="1.15"/><path d="M9 8 h3 M16 8 h3" stroke="#9e654b" stroke-width="1.1" stroke-linecap="round"/></svg>',
  '커피': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M7 12 h11 v6.5 c0 3-2.4 5-5.5 5 s-5.5-2-5.5-5 Z" fill="#fffaf0" stroke="#3c2622" stroke-width="1.4"/><path d="M18 13.5 h2.2 c1.5 0 2.3 1 2.3 2.4 s-.8 2.4-2.3 2.4 H18" fill="none" stroke="#3c2622" stroke-width="1.4"/><ellipse cx="12.5" cy="12" rx="5.5" ry="1.8" fill="#6e3f24" stroke="#3c2622" stroke-width="1.1"/><path d="M10.5 8.5 c0-1.4 1.2-1.8 1.2-3 M14 8.5 c0-1.4 1.2-1.8 1.2-3" fill="none" stroke="#9e8777" stroke-width="1.2" stroke-linecap="round"/></svg>',
  '우유': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M9.5 10.5 h9 l1 12.5 h-11 Z" fill="#fffdf8" stroke="#3c2622" stroke-width="1.35" stroke-linejoin="round"/><path d="M10.5 10.5 l1-3.5 h5 l1 3.5" fill="#e6edf0" stroke="#3c2622" stroke-width="1.3" stroke-linejoin="round"/><path d="M9.5 15.5 h9" stroke="#7aa4bf" stroke-width="2"/></svg>',
  '생강': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M7 18.5 c0-2.6 2-4.2 4.5-4.2 c.6-2.8 2.8-5 5.4-5 c2 0 3.2 1.4 3 3.4 c1.8.8 2.6 2.2 2 4 c-.6 2-2.6 2.8-4.8 2.8 c-1 1.6-2.8 2.4-5.2 2.4 C9 21.9 7 20.5 7 18.5 Z" fill="#dbb472" stroke="#3c2622" stroke-width="1.35"/><path d="M11 16.5 c1.5-.8 3-.5 4.2.5" fill="none" stroke="#997035" stroke-width="1.1" stroke-linecap="round"/></svg>',
  '향신료': '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="9" y="10.2" width="10" height="12.2" rx="2.5" fill="#ba5432" stroke="#3c2622" stroke-width="1.35"/><rect x="10.5" y="6.5" width="7" height="3.7" rx="1" fill="#dfd0b8" stroke="#3c2622" stroke-width="1.2"/><circle cx="12.5" cy="15" r="1" fill="#fae2c4"/><circle cx="15.5" cy="17.2" r="1" fill="#fae2c4"/></svg>',

  // --- EARTH / MINERAL (9) ---
  '버섯': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M6 15.5 c0-5 3.6-8.5 8-8.5 s8 3.5 8 8.5 Z" fill="#c79e74" stroke="#3c2622" stroke-width="1.4"/><rect x="11.2" y="15.5" width="5.6" height="7" rx="2" fill="#f7efe0" stroke="#3c2622" stroke-width="1.35"/><circle cx="11.5" cy="11.5" r="1.2" fill="#f7efe0" opacity="0.7"/><circle cx="16.5" cy="12" r="1" fill="#f7efe0" opacity="0.7"/></svg>',
  '흙': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M4.2 21.2 c2-5 5.2-9 9.8-9 s7.8 4 9.8 9 Z" fill="#9c653e" stroke="#3c2622" stroke-width="1.35" stroke-linejoin="round"/><circle cx="11" cy="17.2" r="1" fill="#4f2d16"/><circle cx="16" cy="16.2" r="1.1" fill="#4f2d16"/><circle cx="14" cy="19.2" r=".95" fill="#4f2d16"/></svg>',
  '굴': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M6.5 18.5 c-1-4.8 3-10.5 8.5-11 c4.8-.4 7.5 3.2 6.8 7.5 c-.6 4-4.5 6.8-9.5 6.8 c-3 0-5.2-1.2-5.8-3.3 Z" fill="#cfc7be" stroke="#3c2622" stroke-width="1.35"/><ellipse cx="14.5" cy="15.2" rx="4.4" ry="3.2" fill="#efeae1" stroke="#7d746b" stroke-width="1"/><circle cx="14.5" cy="15.2" r="1.6" fill="#d9cbb8"/></svg>',
  '소금': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M9.5 11 h9 l1.2 11.5 h-11.4 Z" fill="#eef2f4" stroke="#3c2622" stroke-width="1.35" stroke-linejoin="round"/><path d="M10.5 11 c0-2.5 1.5-4 3.5-4 s3.5 1.5 3.5 4 Z" fill="#c7b59a" stroke="#3c2622" stroke-width="1.25"/><g fill="#7c8f99"><circle cx="12.5" cy="15.5" r=".8"/><circle cx="15.5" cy="16.5" r=".8"/><circle cx="14" cy="19" r=".8"/></g></svg>',
  '미네랄': '<svg viewBox="0 0 28 28" aria-hidden="true"><polygon points="10,22.5 6,13.5 11.2,6 15.5,13.5 13.5,22.5" fill="#67b3ad" stroke="#3c2622" stroke-width="1.3"/><polygon points="14,22.5 14.4,10.5 19.2,7.5 22.5,14.5 18.2,22.5" fill="#9ed6d0" stroke="#3c2622" stroke-width="1.3"/><path d="M11 8.8 l-2.2 4.8" stroke="#fff" stroke-width="1.2" opacity="0.65" stroke-linecap="round"/></svg>',
  '돌·자갈': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M5.5 20.5 c-.6-3.2 2-7 6-7.5 c3.8-.5 7.2 1.8 7.5 5.2 c.2 2.4-2 3.8-6.5 3.8 c-4.2 0-6.6-.4-7-1.5 Z" fill="#9a9894" stroke="#3c2622" stroke-width="1.35"/><path d="M15 19.5 c.2-2.6 2.4-4.8 5-4.5 c2.2.2 3.4 2 3 4 c-.4 1.8-2.2 2.5-4.5 2.5 c-2 0-3.6-.6-3.5-2 Z" fill="#bab7b0" stroke="#3c2622" stroke-width="1.3"/></svg>',
  '시가': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M5.8 19.2 L19.2 9 l3 3 -13.4 10.2 Z" fill="#a86e40" stroke="#3c2622" stroke-width="1.3" stroke-linejoin="round"/><path d="M16.4 11.2 l3 3" stroke="#e0b958" stroke-width="2.4"/><path d="M21.2 7 c1-1.5 0-2.5 1.5-3.5" fill="none" stroke="#969c98" stroke-width="1.25" stroke-linecap="round"/></svg>',
  '가죽': '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M8.2 6.5 c3 1 8.6 1 11.6 0 c1 2.8 2 4.8 2.8 7 -1.8 2-1.8 4.8-1 7.8 -2.8 1-5 1.8-7.6 1.8 s-4.8-.8-7.6-1.8 c.8-3 .8-5.8-1-7.8 c.8-2.2 1.8-4.2 2.8-7 Z" fill="#a15a30" stroke="#3c2622" stroke-width="1.35"/></svg>',
  '종이상자': '<svg viewBox="0 0 28 28" aria-hidden="true"><polygon points="6.5,11 14,7 21.5,11 14,15" fill="#dfc092" stroke="#3c2622" stroke-width="1.3" stroke-linejoin="round"/><polygon points="6.5,11 14,15 14,22.5 6.5,18.5" fill="#c79e69" stroke="#3c2622" stroke-width="1.3" stroke-linejoin="round"/><polygon points="21.5,11 14,15 14,22.5 21.5,18.5" fill="#b0844f" stroke="#3c2622" stroke-width="1.3" stroke-linejoin="round"/></svg>',
};
