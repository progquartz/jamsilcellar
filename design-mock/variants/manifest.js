// Register UI design variations here.
// mode:
//   - "baseline": uses ../dist/style.css only
//   - "override": keeps ../dist/style.css loaded and applies href on top
//   - "replace":  disables ../dist/style.css and loads href as a standalone stylesheet
window.DESIGN_VARIANTS = [
  {
    id: 'baseline',
    name: 'Baseline (현재 운영 v9)',
    note: '현재 dist/style.css 그대로',
    mode: 'baseline',
    href: '',
  },
  {
    id: 'v1-alabaster-gallery',
    name: 'V1 · Alabaster Gallery',
    note: '화이트 갤러리 · 에디토리얼 미니멀 (Aesop/Kinfolk)',
    mode: 'override',
    href: 'variants/v1-alabaster-gallery.css',
  },
  {
    id: 'v2-porcelain-index',
    name: 'V2 · Porcelain Index',
    note: '스위스 그리드 · 초크리스프 모던 카탈로그 (SSENSE/29CM)',
    mode: 'override',
    href: 'variants/v2-porcelain-index.css',
  },
  {
    id: 'v2-soft-porcelain',
    name: 'V2.5 · Soft Porcelain (Interactive)',
    note: '가벼워진 V2 톤 + 5가지 사용자 입력 인터랙션',
    mode: 'override',
    href: 'variants/v2-soft-porcelain.css',
    script: 'variants/v2-soft-interactive.js',
    hookName: 'v2SoftPorcelain',
  },
  {
    id: 'v3-sunlit-cellar',
    name: 'V3 · Sunlit Cellar',
    note: '웜 리넨 · 부티크 내추럴 와인숍 (Parcelle/Raisin)',
    mode: 'override',
    href: 'variants/v3-sunlit-cellar.css',
  },
];
