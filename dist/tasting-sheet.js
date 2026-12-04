const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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
};

const SHEET_PROFILES = {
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
      { key: '당도', low: '드라이', high: '달콤' },
      { key: '산도', low: '낮음', high: '높음' },
      { key: '타닌', low: '낮음', high: '높음' },
      { key: '바디', low: '라이트', high: '풀' },
      { key: '여운', low: '짧음', high: '긴' },
    ],
    radarOrder: ['당도', '여운', '바디', '타닌', '산도'],
    shapeLabel: '오각형',
    quickPairing: ['치즈', '스테이크', '파스타', '해산물', '과일', '샤퀴테리', '디저트'],
    quickNotes: ['상쾌한 산미', '부드러운 타닌', '과실향 풍부', '밸런스 좋음', '여운이 길다', '음식과 잘 어울림', '가성비 최고', '재구매 의사 있음'],
  },

  whisky: {
    id: 'whisky',
    ribbon: 'SIP BACK AND RELAX · WHISKY & SPIRITS NOTE',
    colors: [
      { hex: '#f4f7f8', name: '크리스탈 투명' },
      { hex: '#f2eac7', name: '페일 스트로' },
      { hex: '#eedb93', name: '옐로우 골드' },
      { hex: '#e7c35e', name: '허니 골드' },
      { hex: '#dfa83e', name: '딥 골드' },
      { hex: '#d48a29', name: '앰버' },
      { hex: '#c36d21', name: '번트 앰버' },
      { hex: '#ae521d', name: '코퍼' },
      { hex: '#933b19', name: '올드 오크' },
      { hex: '#732814', name: '마호가니' },
      { hex: '#511a0e', name: '딥 셰리' },
      { hex: '#2f0f09', name: '트리클' },
    ],
    typeLabel: 'TYPE',
    types: [
      { value: 'SINGLE MALT', label: '싱글몰트' },
      { value: 'BLENDED', label: '블렌디드' },
      { value: 'BOURBON', label: '버번·라이' },
      { value: 'JAPANESE', label: '재패니즈' },
      { value: 'GIN·VODKA', label: '진·보드카' },
      { value: 'RUM·TEQUILA', label: '럼·데킬라' },
      { value: 'BRANDY·LIQUEUR', label: '브랜디·리큐르' },
    ],
    subLabel: 'SERVE',
    subOptions: [
      { value: '니트', label: '니트' },
      { value: '온더락', label: '온더락' },
      { value: '하이볼', label: '하이볼' },
      { value: '물 몇 방울', label: '물 몇 방울' },
      { value: '칵테일', label: '칵테일' },
    ],
    fieldLabels: {
      grapes: { label: 'CASK', placeholder: '캐스크 (버번, 셰리 등)' },
      region: { label: 'DISTILLERY', placeholder: '증류소 · 국가' },
      vintage: { label: 'AGE', placeholder: '숙성 연수 (12Y / NAS)' },
      alc: { label: 'ABV', placeholder: '%' },
    },
    extraChipsField: 'grapes',
    extraChips: ['버번 캐스크', '셰리 캐스크', '더블우드', '포트 캐스크', '미즈나라', '피트'],
    aromaCategories: [
      { id: 'all', label: '전체' },
      { id: 'sweet', label: '달콤·몰트' },
      { id: 'fruit', label: '과일·꽃' },
      { id: 'wood', label: '스파이스·우디' },
      { id: 'peat', label: '피트·어시' },
    ],
    aromas: [
      { name: '바닐라', cat: 'sweet', svg: SVG_ICONS.vanilla },
      { name: '꿀', cat: 'sweet', emoji: '🍯' },
      { name: '카라멜', cat: 'sweet', svg: SVG_ICONS.caramel },
      { name: '버터스카치', cat: 'sweet', emoji: '🧈' },
      { name: '초콜릿', cat: 'sweet', emoji: '🍫' },
      { name: '커피', cat: 'sweet', emoji: '☕' },
      { name: '몰트', cat: 'sweet', svg: SVG_ICONS.malt },
      { name: '비스킷', cat: 'sweet', emoji: '🍪' },
      { name: '견과류', cat: 'sweet', emoji: '🥜' },
      { name: '아몬드', cat: 'sweet', svg: SVG_ICONS.almond },
      { name: '오렌지', cat: 'fruit', emoji: '🍊' },
      { name: '레몬', cat: 'fruit', emoji: '🍋' },
      { name: '사과', cat: 'fruit', emoji: '🍎' },
      { name: '배', cat: 'fruit', emoji: '🍐' },
      { name: '건포도', cat: 'fruit', emoji: '🍇' },
      { name: '자두', cat: 'fruit', svg: SVG_ICONS.plum },
      { name: '체리', cat: 'fruit', emoji: '🍒' },
      { name: '열대과일', cat: 'fruit', emoji: '🍍' },
      { name: '꽃', cat: 'fruit', svg: SVG_ICONS.whiteFlower },
      { name: '시나몬', cat: 'wood', svg: SVG_ICONS.cinnamon },
      { name: '후추', cat: 'wood', svg: SVG_ICONS.spice },
      { name: '생강', cat: 'wood', emoji: '🫚' },
      { name: '오크', cat: 'wood', svg: SVG_ICONS.oak },
      { name: '삼나무', cat: 'wood', emoji: '🌲' },
      { name: '허브', cat: 'wood', emoji: '🌿' },
      { name: '주니퍼', cat: 'wood', svg: SVG_ICONS.juniper },
      { name: '민트', cat: 'wood', emoji: '🍃' },
      { name: '스모키', cat: 'peat', svg: SVG_ICONS.smoke },
      { name: '피트', cat: 'peat', svg: SVG_ICONS.peat },
      { name: '요오드', cat: 'peat', emoji: '🧪' },
      { name: '바다소금', cat: 'peat', emoji: '🧂' },
      { name: '가죽', cat: 'peat', svg: SVG_ICONS.leather },
      { name: '시가', cat: 'peat', svg: SVG_ICONS.cigar },
      { name: '흙', cat: 'peat', svg: SVG_ICONS.earth },
      { name: '탄나무', cat: 'peat', emoji: '🪵' },
      { name: '건초', cat: 'peat', emoji: '🌾' },
    ],
    tasteRows: [
      { key: '단맛', low: '드라이', high: '달콤' },
      { key: '과일·꽃', low: '은은', high: '화려' },
      { key: '스파이시', low: '부드러움', high: '강렬' },
      { key: '스모키', low: '논피트', high: '피트' },
      { key: '오크·바디', low: '라이트', high: '풀' },
      { key: '여운', low: '짧음', high: '긴' },
    ],
    radarOrder: ['단맛', '과일·꽃', '스파이시', '여운', '오크·바디', '스모키'],
    shapeLabel: '육각형',
    quickPairing: ['다크초콜릿', '견과류', '건과일', '치즈', '스테이크', '하몽', '단독 음용'],
    quickNotes: ['알코올 부즈 적음', '셰리 풍미 진함', '부드러운 목넘김', '피트향 매력적', '에어링 기대됨', '하이볼에 찰떡', '가성비 좋음', '재구매 의사 있음'],
  },

  sake: {
    id: 'sake',
    ribbon: 'SIP BACK AND RELAX · SAKE & ORIENTAL NOTE',
    colors: [
      { hex: '#f6f8f9', name: '무색 투명' },
      { hex: '#f2f4ef', name: '수정빛' },
      { hex: '#f4f1df', name: '연한 상아' },
      { hex: '#eceee9', name: '유백색(니고리)' },
      { hex: '#ece7c8', name: '페일 옐로우' },
      { hex: '#e7da9e', name: '연금색' },
      { hex: '#e2c46c', name: '황금빛' },
      { hex: '#d69e46', name: '호박색(고슈)' },
      { hex: '#b7752c', name: '딥 앰버' },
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
      { id: 'fruit', label: '과일(긴죠)' },
      { id: 'floral', label: '꽃·허브' },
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
      { name: '감귤', cat: 'fruit', emoji: '🍊' },
      { name: '딸기', cat: 'fruit', emoji: '🍓' },
      { name: '포도', cat: 'fruit', emoji: '🍇' },
      { name: '레몬', cat: 'fruit', emoji: '🍋' },
      { name: '흰 꽃', cat: 'floral', svg: SVG_ICONS.whiteFlower },
      { name: '아카시아', cat: 'floral', svg: SVG_ICONS.acacia },
      { name: '허브', cat: 'floral', emoji: '🌿' },
      { name: '대나무', cat: 'floral', emoji: '🎋' },
      { name: '풀', cat: 'floral', svg: SVG_ICONS.grass },
      { name: '갓 지은 밥', cat: 'rice', emoji: '🍚' },
      { name: '누룩(코지)', cat: 'rice', svg: SVG_ICONS.koji },
      { name: '떡(모찌)', cat: 'rice', emoji: '🍡' },
      { name: '요거트', cat: 'rice', emoji: '🥛' },
      { name: '치즈', cat: 'rice', emoji: '🧀' },
      { name: '견과류', cat: 'rice', emoji: '🥜' },
      { name: '아몬드', cat: 'rice', svg: SVG_ICONS.almond },
      { name: '삼나무', cat: 'aged', emoji: '🌲' },
      { name: '버섯', cat: 'aged', emoji: '🍄' },
      { name: '카라멜', cat: 'aged', svg: SVG_ICONS.caramel },
      { name: '꿀', cat: 'aged', emoji: '🍯' },
      { name: '향신료', cat: 'aged', svg: SVG_ICONS.spice },
      { name: '미네랄', cat: 'aged', svg: SVG_ICONS.mineral },
      { name: '오크', cat: 'aged', svg: SVG_ICONS.oak },
      { name: '건과일', cat: 'aged', emoji: '🍇' },
    ],
    tasteRows: [
      { key: '단맛', low: '카라구치', high: '아마구치' },
      { key: '향화려함', low: '은은', high: '화려' },
      { key: '산미', low: '부드러움', high: '상쾌' },
      { key: '감칠맛', low: '깔끔', high: '진함' },
      { key: '바디', low: '라이트', high: '풀' },
      { key: '여운', low: '키레·짧음', high: '긴 여운' },
    ],
    radarOrder: ['단맛', '향화려함', '산미', '여운', '바디', '감칠맛'],
    shapeLabel: '육각형',
    quickPairing: ['사시미', '스시', '야키토리', '튀김', '나베', '치즈', '중식'],
    quickNotes: ['깔끔한 키레', '화려한 긴죠향', '쌀의 감칠맛', '차갑게 마시면 최고', '데워 마셔도 좋음', '회와 찰떡', '부드러운 목넘김', '재구매 의사 있음'],
  },
};

const ALL_COLOR_BY_HEX = new Map();
for (const p of Object.values(SHEET_PROFILES)) {
  for (const c of p.colors) {
    if (!ALL_COLOR_BY_HEX.has(c.hex.toLowerCase())) {
      ALL_COLOR_BY_HEX.set(c.hex.toLowerCase(), c.name);
    }
  }
}

export function profileKeyForItem(item) {
  const cat = item?.category || 'wine';
  if (cat === 'sake') return 'sake';
  if (cat === 'whisky' || cat === 'spirits' || cat === 'etc' || item?.itemTp === 'LIQUOR') return 'whisky';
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
  const s = String(kind || '').toUpperCase();
  if (profileId === 'wine') {
    if (s.includes('SPARK') || s.includes('스파클링') || s.includes('샴페인')) return 'SPARKLING';
    if (s.includes('ROSE') || s.includes('로제')) return 'ROSE';
    if (s.includes('ORANGE') || s.includes('오렌지')) return 'ORANGE';
    if (s.includes('WHITE') || s.includes('화이트')) return 'WHITE';
    if (s.includes('RED') || s.includes('레드')) return 'RED';
    const inferred = classifyGrapes(grapes, nameText);
    if (inferred && inferred.type !== 'BLEND') return inferred.type;
    return '';
  }
  if (profileId === 'sake') {
    if (s.includes('중국') || s.includes('백주') || s.includes('고량')) return '백주(고량주)';
    return '';
  }
  if (s.includes('싱글몰트') || s.includes('SINGLE MALT')) return 'SINGLE MALT';
  if (s.includes('블렌디드') || s.includes('BLENDED')) return 'BLENDED';
  if (s.includes('버번') || s.includes('BOURBON') || s.includes('라이')) return 'BOURBON';
  if (s.includes('일본') || s.includes('JAPAN')) return 'JAPANESE';
  if (s.includes('진') || s.includes('보드카') || s.includes('GIN') || s.includes('VODKA')) return 'GIN·VODKA';
  if (s.includes('럼') || s.includes('데킬라') || s.includes('RUM') || s.includes('TEQUILA')) return 'RUM·TEQUILA';
  if (s.includes('브랜디') || s.includes('리큐르') || s.includes('BRANDY') || s.includes('LIQUEUR')) return 'BRANDY·LIQUEUR';
  return '';
}

export function inferSubOption(kind = '', profileId = 'wine') {
  if (profileId === 'wine') {
    const s = String(kind || '');
    if (s.includes('내추럴') || s.includes('내츄럴') || s.toUpperCase().includes('NATURAL')) return 'NATURAL';
    return 'CONVENTIONAL';
  }
  if (profileId === 'sake') return '화냉(10℃)';
  return '니트';
}

export function defaultColorForProfile(profileId, type) {
  if (profileId === 'sake') return '#f6f8f9';
  if (profileId === 'whisky') {
    if (type === 'GIN·VODKA') return '#f4f7f8';
    return '#dfa83e';
  }
  if (type === 'WHITE') return '#ece6c5';
  if (type === 'SPARKLING') return '#f4f1df';
  if (type === 'ROSE') return '#e0898e';
  if (type === 'ORANGE') return '#e2a94d';
  return '#941e3a';
}

const QUICK_WHERE = ['집', '레스토랑', '와인바', '위스키바', '이자카야', '모임'];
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
    ? `<polygon class="ts-radar-area" points="${polyPoints(vals.map(v => v * 14))}"/>`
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
        <div>
          <span class="ts-saved-date">${esc(note.date)}</span>
          <span class="ts-saved-no">BOTTLE NO. ${esc(note.number || '-')}</span>
          <span class="ts-saved-stars" aria-label="전체 평점 ${starText}점">${starHtml}</span>
          ${subRatings}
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

export function mountTastingSheet(
  container,
  { wine, nextNumber, initialNote = null, officialPairings = [], officialProfile = null, onSubmit, onCancel }
) {
  const profileId = initialNote?.profileType || profileKeyForItem(wine);
  const profile = SHEET_PROFILES[profileId] || SHEET_PROFILES.wine;
  const pairingOptions = [...new Set([...officialPairings.slice(0, 5), ...profile.quickPairing])];
  const inferredType = inferType(
    initialNote?.kind || wine.kind,
    profileId,
    initialNote?.grapes || wine.grapes || '',
    `${wine.name || ''} ${wine.en || ''}`
  );

  // Pre-fill category-appropriate metadata from catalog + Bottle Bunker official profile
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

  const tasteInit = {};
  for (const row of profile.tasteRows) {
    tasteInit[row.key] = Number(initialNote?.[row.key]) || 0;
  }

  const state = {
    id: initialNote?.id || null,
    profileType: profileId,
    date: initialNote?.date || todayISO(),
    number: initialNote?.number || nextNumber,
    ratings: {
      overall: initialNote?.stars != null && initialNote.stars !== '' ? clampTenths(initialNote.stars) : 40,
      aroma: parseOptionalTenths(initialNote?.aromaStars),
      taste: parseOptionalTenths(initialNote?.tasteStars),
    },
    name: initialNote?.name || wine.name || '',
    kind: inferredType || initialNote?.kind || wine.kind || '',
    method:
      initialNote?.method && initialNote.method !== '미확인'
        ? initialNote.method
        : inferSubOption(wine.kind, profileId),
    grapes: initialNote?.grapes ?? defaultGrapes,
    region: initialNote?.region ?? defaultRegion,
    vintage: initialNote?.vintage ?? defaultVintage,
    alc: initialNote?.alc ?? defaultAlc,
    price: initialNote?.price ?? wine.price ?? '',
    where: initialNote?.where || '',
    with: initialNote?.with || '',
    pairing: initialNote?.pairing || '',
    color: initialNote?.color || defaultColorForProfile(profileId, inferredType),
    aromas: new Set(splitTags(initialNote?.aromas)),
    aromaCat: 'all',
    taste: tasteInit,
    memo: initialNote?.memo || '',
    photoDataUrl: initialNote?.photo || '',
    photoFile: null,
  };

  const colorMap = new Map(profile.colors.map(c => [c.hex.toLowerCase(), c.name]));
  const officialAromaHint = officialProfile?.aromas ? `보틀벙커 공식 향: ${officialProfile.aromas}` : '';

  function buildHtml() {
    const colorName = colorMap.get(String(state.color).toLowerCase()) || ALL_COLOR_BY_HEX.get(String(state.color).toLowerCase()) || '직접 선택';
    const pairingSet = new Set(splitTags(state.pairing));
    const fl = profile.fieldLabels;

    return `
      <form id="taste" class="ts-card" novalidate>
        <div class="ts-ribbon" aria-hidden="true"><span>${esc(profile.ribbon)}</span></div>
        <div class="ts-content">
          <div class="ts-topbar">
            <label class="ts-inline-field">
              <span class="ts-key">TASTING DATE</span>
              <input type="date" name="date" value="${esc(state.date)}" required>
            </label>
            ${renderStarControl({ key: 'overall', label: '총평', tenths: state.ratings.overall, optional: false })}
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
              <div class="ts-quick-split">
                <div></div>
                <div class="ts-quick-row">
                  ${QUICK_WHERE.map(v => `<button type="button" class="ts-chip ${state.where === v ? 'on' : ''}" data-quick-where="${v}">${v}</button>`).join('')}
                </div>
              </div>

              <div class="ts-line-pair">
                <label class="ts-line">
                  <span class="ts-key">WITH</span>
                  <input type="text" name="with" value="${esc(state.with)}" placeholder="함께한 사람">
                </label>
                <label class="ts-line">
                  <span class="ts-key">PAIRING</span>
                  <input type="text" name="pairing" value="${esc(state.pairing)}" placeholder="페어링 안주">
                </label>
              </div>
              <div class="ts-quick-split">
                <div class="ts-quick-row">
                  ${QUICK_WITH.map(v => `<button type="button" class="ts-chip ${state.with === v ? 'on' : ''}" data-quick-with="${v}">${v}</button>`).join('')}
                </div>
                <div class="ts-quick-row">
                  ${pairingOptions.map(v => `<button type="button" class="ts-chip ${pairingSet.has(v) ? 'on' : ''}" data-quick-pairing="${esc(v)}">${esc(v)}</button>`).join('')}
                </div>
              </div>
            </div>
          </div>

          <section class="ts-section">
            <div class="ts-section-head">
              <span class="ts-tag-pill">COLOR</span>
              <span class="ts-hint" id="tsColorLabel">${esc(colorName)}</span>
            </div>
            <div class="ts-color-bar" style="grid-template-columns:repeat(${profile.colors.length},minmax(0,1fr))" role="radiogroup" aria-label="색상 선택">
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
                <input type="text" id="tsCustomAromaInput" placeholder="직접 향 추가">
                <button type="button" id="tsAddAromaBtn">+ 추가</button>
              </div>
            </div>
          </section>

          <section class="ts-section">
            <div class="ts-section-head">
              <span class="ts-tag-pill">TASTE</span>
              ${renderStarControl({ key: 'taste', label: '맛 평점', tenths: state.ratings.taste, optional: true })}
              <span class="ts-hint">체크박스나 오른쪽 ${profile.shapeLabel}을 클릭하면 실시간 반영됩니다</span>
              <button type="button" class="ts-btn-ghost" id="tsClearTaste">초기화</button>
            </div>
            <div class="ts-taste-grid">
              <div class="ts-taste-matrix" id="tsTasteMatrix">
                ${profile.tasteRows
                  .map(row => {
                    const val = state.taste[row.key];
                    return `<div class="ts-taste-row" data-taste-row="${esc(row.key)}">
                      <strong class="ts-taste-key">${esc(row.key)}</strong>
                      <span class="ts-pole low">${esc(row.low)}</span>
                      <div class="ts-taste-boxes">
                        ${[1, 2, 3, 4, 5]
                          .map(
                            lvl => `<button type="button" class="ts-taste-box ${val === lvl ? 'checked' : ''}" data-taste-key="${esc(row.key)}" data-taste-val="${lvl}" aria-label="${esc(row.key)} ${lvl}" aria-pressed="${val === lvl}">${renderCheckMark()}</button>`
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
              ${profile.quickNotes.map(phrase => `<button type="button" class="ts-chip" data-quick-note="${esc(phrase)}">+ ${esc(phrase)}</button>`).join('')}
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
    if (!file || !file.type.startsWith('image/')) return;
    state.photoFile = file;
    const reader = new FileReader();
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

  // Bind fractional 0.1-step star controls independently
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

  // Photo drag & drop + click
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

      const tastePayload = {};
      for (const row of profile.tasteRows) {
        tastePayload[row.key] = state.taste[row.key] ? String(state.taste[row.key]) : '미기록';
      }

      const entry = {
        id: state.id || crypto.randomUUID(),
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

      await onSubmit(entry);
    } catch (err) {
      msgEl.textContent = '저장 실패 · ' + err.message;
      saveBtn.disabled = false;
    }
  });
}
