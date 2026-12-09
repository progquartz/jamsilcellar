import { ALL_COLOR_BY_HEX, SHEET_PROFILES, profileKeyForItem } from './tasting-sheet.js?v=20261209b';

const esc = x =>
  String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ─── 1. Chromatic Palette for Aromas (Shared by Main Cards & Share Cards) ───

const AROMA_PALETTE_RULES = [
  { re: /레몬|유자|시트러스|라임|껍질/, hex: '#e8c547' },
  { re: /자몽|오렌지|감귤|만다린|살구|복숭아|망고|파인애플|열대|패션/, hex: '#e8835c' },
  { re: /사과|청사과|배|멜론|청포도|머스캣|키위|풀|허브|민트|유칼립투스|주니퍼|솔|바질|고수|야채|채소|피망/, hex: '#5da670' },
  { re: /딸기|라즈베리|체리|크랜베리|석류|수박|장미|히비스커스|붉은/, hex: '#cf4257' },
  { re: /블랙베리|블루베리|자두|카시스|포도|건과일|무화과|건포도|검은|베리/, hex: '#7a2e5c' },
  { re: /흰\s*꽃|아카시아|자스민|라벤더|바이올렛|꽃|플로럴|엘더/, hex: '#c89bc9' },
  { re: /꿀|바닐라|카라멜|토피|버터|크림|우유|브리오슈|빵|비스킷|아몬드|헤이즐넛|견과|쌀|누룩/, hex: '#d4a359' },
  { re: /오크|나무|삼나무|초콜릿|카카오|커피|모카|콜라|가죽|시가|담배|향신료|후추|정향|시나몬|생강|감초|아니스/, hex: '#8f5232' },
  { re: /피트|스모크|훈연|메스칼|재|숯|미네랄|돌|자갈|소금|굴|바다|해풍|버섯|흙|송로/, hex: '#536c78' },
];

export function getAromaColor(name) {
  const s = String(name || '');
  for (const rule of AROMA_PALETTE_RULES) {
    if (rule.re.test(s)) return rule.hex;
  }
  return '#b88c52';
}

function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  if (clean.length !== 6) return [184, 140, 82];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function rgba(hex, alpha) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function splitTags(str) {
  return String(str || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

export function computeCardPalette(note, wine) {
  const pid = note?.profileType || (wine ? profileKeyForItem(wine) : 'wine');
  const aromas = splitTags(note?.aromas);
  const baseColor = note?.color || (pid === 'whisky' ? '#c9882c' : pid === 'sake' ? '#d8e3e6' : '#8f223b');
  const a1 = aromas[0] ? getAromaColor(aromas[0]) : baseColor;
  const a2 = aromas[1] ? getAromaColor(aromas[1]) : baseColor;
  const a3 = aromas[2] ? getAromaColor(aromas[2]) : a1;

  // Heavy/deep mood check from taste profile
  const body = Number(note?.['바디'] || note?.['오크·바디'] || 0);
  const tannin = Number(note?.['타닌'] || note?.['피트'] || 0);
  const isHeavy = body >= 4 || tannin >= 4 || pid === 'whisky';

  // Pick a refined accent that reads boldly on dark obsidian or warm bone
  const accentDark = pid === 'whisky' ? '#e0a94f' : isHeavy ? '#e05868' : '#d6b36a';
  const accentLight = pid === 'whisky' ? '#9e6216' : '#a82234';

  return {
    baseColor,
    auras: [a1, a2, a3],
    accentDark,
    accentLight,
    isHeavy,
  };
}

// ─── 2. High-DPI Canvas Share Card Renderer (Heavy Bold Editorial) ───

const RATIO_PRESETS = {
  '3:4': { w: 1080, h: 1440, label: '3:4 피드', sub: '1080×1440 · 인스타 최신 피드 표준' },
  '1:1': { w: 1080, h: 1080, label: '1:1 정사각', sub: '1080×1080 · 카톡/인스타 기본' },
  '9:16': { w: 1080, h: 1920, label: '9:16 스토리', sub: '1080×1920 · 인스타 스토리 안전영역 적용' },
};

function loadImageSafe(src) {
  return new Promise(resolve => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapTextLines(ctx, text, maxWidth, maxLines) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const chars = [...clean];
  const lines = [];
  let cur = '';
  for (const ch of chars) {
    const next = cur + ch;
    if (ctx.measureText(next).width > maxWidth && cur) {
      lines.push(cur.trim());
      cur = ch;
      if (lines.length === maxLines) {
        lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + '…';
        return lines;
      }
    } else {
      cur = next;
    }
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines.slice(0, maxLines);
}

function drawCanvasRadar(ctx, cx, cy, radius, axes, values, { isDark, accent }) {
  const n = axes.length;
  const pt = (i, r) => {
    const a = (2 * Math.PI * i) / n;
    return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  };

  // Concentric grids
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = isDark ? 'rgba(245,242,235,0.20)' : 'rgba(24,42,33,0.18)';
  for (const lvl of [1, 2, 3, 4, 5]) {
    const r = (radius * lvl) / 5;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const [x, y] = pt(i, r);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Spokes
  ctx.strokeStyle = isDark ? 'rgba(245,242,235,0.12)' : 'rgba(24,42,33,0.10)';
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(i, radius);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  // Data polygon
  const vals = axes.map(k => {
    const v = Number(values?.[k]);
    return v >= 1 && v <= 5 ? v : 0;
  });
  if (vals.some(v => v > 0)) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const r = vals[i] > 0 ? (radius * vals[i]) / 5 : (radius * 0.5) / 5;
      const [x, y] = pt(i, r);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = rgba(accent, isDark ? 0.34 : 0.24);
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = accent;
    ctx.stroke();

    for (let i = 0; i < n; i++) {
      if (vals[i] <= 0) continue;
      const [x, y] = pt(i, (radius * vals[i]) / 5);
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = isDark ? '#121513' : '#fffefb';
      ctx.stroke();
    }
  }

  // Vertex labels
  ctx.font = '700 24px Inter, "Malgun Gothic", sans-serif';
  ctx.fillStyle = isDark ? '#f3efe6' : '#182c22';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(i, radius + 34);
    ctx.fillText(axes[i], x, y);
  }
}

export async function drawShareCardCanvas(canvas, { note, wine, ratio = '3:4', theme = 'dark', showPrice = false }) {
  const spec = RATIO_PRESETS[ratio] || RATIO_PRESETS['3:4'];
  const W = spec.w;
  const H = spec.h;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const isDark = theme === 'dark';
  const isStory = ratio === '9:16';
  const isSquare = ratio === '1:1';
  const pid = note.profileType || profileKeyForItem(wine);
  const profile = SHEET_PROFILES[pid] || SHEET_PROFILES.wine;
  const pal = computeCardPalette(note, wine);
  const accent = isDark ? pal.accentDark : pal.accentLight;

  // 1. Base Editorial Canvas (Deep Obsidian or Heavy Warm Bone)
  const baseGrad = ctx.createLinearGradient(0, 0, W, H);
  if (isDark) {
    baseGrad.addColorStop(0, '#101412');
    baseGrad.addColorStop(0.55, '#131715');
    baseGrad.addColorStop(1, '#0b0e0d');
  } else {
    baseGrad.addColorStop(0, '#f5f1e7');
    baseGrad.addColorStop(1, '#ebe5d7');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Custom Aroma & Wine Color-Blending 3-Point Mesh Aura
  const auraDefs = [
    { x: W * 0.16, y: H * 0.14, r: W * 0.72, hex: pal.auras[0], a: isDark ? 0.36 : 0.30 },
    { x: W * 0.88, y: H * 0.24, r: W * 0.68, hex: pal.auras[1], a: isDark ? 0.28 : 0.24 },
    { x: W * 0.62, y: H * 0.86, r: W * 0.78, hex: pal.auras[2], a: isDark ? 0.30 : 0.24 },
    { x: W * 0.22, y: H * 0.78, r: W * 0.60, hex: pal.baseColor, a: isDark ? 0.22 : 0.22 },
  ];
  for (const ad of auraDefs) {
    const g = ctx.createRadialGradient(ad.x, ad.y, 0, ad.x, ad.y, ad.r);
    g.addColorStop(0, rgba(ad.hex, ad.a));
    g.addColorStop(1, rgba(ad.hex, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // Framing margins (Story respects 9:16 Safe Zone: top 210px / bottom 250px)
  const padX = 64;
  const padTop = isStory ? 210 : 60;
  const padBot = isStory ? 250 : 60;
  const innerW = W - padX * 2;
  const fg = isDark ? '#f5f2eb' : '#16241d';
  const subFg = isDark ? 'rgba(245,242,235,0.66)' : 'rgba(22,36,29,0.62)';
  const lineCol = isDark ? 'rgba(245,242,235,0.18)' : 'rgba(22,36,29,0.16)';
  const panelBg = isDark ? 'rgba(18,22,20,0.62)' : 'rgba(255,254,250,0.72)';
  const panelBorder = isDark ? 'rgba(245,242,235,0.16)' : 'rgba(22,36,29,0.14)';

  // Architectural outer hairline frame
  ctx.strokeStyle = lineCol;
  ctx.lineWidth = 2;
  roundRectPath(ctx, 28, 28, W - 56, H - 56, 12);
  ctx.stroke();

  let y = padTop;

  // 3. Top Editorial Masthead
  ctx.font = '700 22px Inter, sans-serif';
  ctx.fillStyle = accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('CELLAR NOTES  //  TASTING ARCHIVE', padX, y);

  ctx.font = '600 22px Inter, monospace';
  ctx.fillStyle = subFg;
  ctx.textAlign = 'right';
  ctx.fillText(String(note.date || '').replace(/-/g, '.'), W - padX, y);

  y += 42;
  ctx.strokeStyle = lineCol;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(W - padX, y);
  ctx.stroke();

  y += isSquare ? 26 : 36;

  // 4. Hero Split: Photo/Bottle (Left) + Bold Editorial Title & Massive Score (Right)
  const hasUserPhoto = String(note.photo || '').startsWith('data:image/');
  const imgObj = hasUserPhoto ? await loadImageSafe(note.photo) : null;

  const photoW = isSquare ? 260 : 340;
  const photoH = isSquare ? 290 : isStory ? 470 : 440;

  ctx.save();
  roundRectPath(ctx, padX, y, photoW, photoH, 10);
  ctx.fillStyle = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(22,36,29,0.06)';
  ctx.fill();
  ctx.clip();

  if (imgObj) {
    // Cover-fit user photo
    const scale = Math.max(photoW / imgObj.width, photoH / imgObj.height);
    const dw = imgObj.width * scale;
    const dh = imgObj.height * scale;
    ctx.drawImage(imgObj, padX + (photoW - dw) / 2, y + (photoH - dh) / 2, dw, dh);
    // Subtle editorial vignette
    const vig = ctx.createLinearGradient(0, y + photoH * 0.6, 0, y + photoH);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(padX, y, photoW, photoH);
  } else {
    // Bold Luxury Bottle Monogram Card when no user photo
    const bgG = ctx.createLinearGradient(padX, y, padX + photoW, y + photoH);
    bgG.addColorStop(0, rgba(pal.baseColor, isDark ? 0.42 : 0.48));
    bgG.addColorStop(1, isDark ? 'rgba(16,20,18,0.92)' : 'rgba(24,42,33,0.14)');
    ctx.fillStyle = bgG;
    ctx.fillRect(padX, y, photoW, photoH);

    // Liquid color orb
    ctx.beginPath();
    ctx.arc(padX + photoW / 2, y + photoH * 0.44, 62, 0, Math.PI * 2);
    ctx.fillStyle = pal.baseColor;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isDark ? 'rgba(245,242,235,0.45)' : 'rgba(22,36,29,0.28)';
    ctx.stroke();

    const colorName = ALL_COLOR_BY_HEX.get(String(note.color || '').toLowerCase()) || 'TASTING COLOR';
    ctx.font = '700 22px Inter, "Malgun Gothic", sans-serif';
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(colorName, padX + photoW / 2, y + photoH * 0.72);
  }
  ctx.restore();

  // Hairline border around photo box
  ctx.strokeStyle = panelBorder;
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, padX, y, photoW, photoH, 10);
  ctx.stroke();

  // Right Hero Column: Type + Bold Title + Oversized Score
  const rx = padX + photoW + 38;
  const rw = W - padX - rx;
  let ry = y + 4;

  const metaLine = [
    note.kind || wine?.kind || pid.toUpperCase(),
    note.region || wine?.country || '',
    showPrice && Number(note.price || wine?.price) > 0 ? `${Number(note.price || wine.price).toLocaleString('ko-KR')}원` : '',
  ]
    .filter(Boolean)
    .join('  ·  ');

  ctx.font = '700 21px Inter, "Malgun Gothic", sans-serif';
  ctx.fillStyle = subFg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(wrapTextLines(ctx, metaLine.toUpperCase(), rw, 1)[0] || '', rx, ry);
  ry += 38;

  ctx.font = '800 42px Georgia, "Nanum Myeongjo", "Malgun Gothic", serif';
  ctx.fillStyle = fg;
  const titleLines = wrapTextLines(ctx, note.name || wine?.name || '', rw, 2);
  for (const tl of titleLines) {
    ctx.fillText(tl, rx, ry);
    ry += 52;
  }

  ry += 12;

  // Massive Editorial Score Readout
  const starsNum = Number(note.stars);
  const starStr = Number.isFinite(starsNum) && starsNum > 0 ? starsNum.toFixed(1) : '—';
  ctx.font = '800 84px Georgia, serif';
  ctx.fillStyle = accent;
  ctx.fillText(starStr, rx, ry);

  const scoreW = ctx.measureText(starStr).width;
  ctx.font = '600 28px Inter, sans-serif';
  ctx.fillStyle = subFg;
  ctx.fillText('/ 5.0', rx + scoreW + 10, ry + 48);

  ry += 96;

  // Star glyphs + optional aroma/taste sub-scores
  const filledCount = Math.round(Math.max(0, Math.min(5, starsNum || 0)));
  ctx.font = '700 28px Inter, sans-serif';
  ctx.fillStyle = accent;
  ctx.fillText('★'.repeat(filledCount) + '☆'.repeat(5 - filledCount), rx, ry);

  const subParts = [];
  if (note.aromaStars) subParts.push(`향 ${Number(note.aromaStars).toFixed(1)}`);
  if (note.tasteStars) subParts.push(`맛 ${Number(note.tasteStars).toFixed(1)}`);
  if (subParts.length) {
    ctx.font = '600 22px Inter, "Malgun Gothic", sans-serif';
    ctx.fillStyle = subFg;
    ctx.fillText(subParts.join('  ·  '), rx + 168, ry + 4);
  }

  y += photoH + (isSquare ? 26 : 38);

  // 5. Structured Editorial Panel: AROMA PROFILE (Left) + PALATE RADAR (Right)
  const footerY = H - padBot - 44;
  const panelH = Math.max(286, footerY - 46 - y);
  ctx.fillStyle = panelBg;
  roundRectPath(ctx, padX, y, innerW, panelH, 12);
  ctx.fill();
  ctx.strokeStyle = panelBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const hasTaste = profile.radarOrder.some(k => Number(note[k]) >= 1 && Number(note[k]) <= 5);
  const radarSize = isSquare ? 102 : 142;
  const leftColW = hasTaste ? innerW - 350 : innerW - 64;

  // Left inside panel: Aroma Tags + User Memo Quote
  let py = y + 28;
  const px = padX + 32;

  ctx.font = '700 18px Inter, sans-serif';
  ctx.fillStyle = accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('AROMA  &  TASTING NOTE', px, py);
  py += 34;

  const aromas = splitTags(note.aromas).slice(0, 5);
  if (aromas.length) {
    let tx = px;
    let ty = py;
    ctx.font = '700 22px Inter, "Malgun Gothic", sans-serif';
    for (const a of aromas) {
      const tw = ctx.measureText(a).width + 44;
      if (tx + tw > px + leftColW && tx > px) {
        tx = px;
        ty += 46;
      }
      roundRectPath(ctx, tx, ty, tw, 36, 6);
      ctx.fillStyle = isDark ? 'rgba(245,242,235,0.09)' : 'rgba(22,36,29,0.06)';
      ctx.fill();
      ctx.strokeStyle = panelBorder;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Chromatic aroma dot
      ctx.beginPath();
      ctx.arc(tx + 17, ty + 18, 6, 0, Math.PI * 2);
      ctx.fillStyle = getAromaColor(a);
      ctx.fill();

      ctx.fillStyle = fg;
      ctx.textBaseline = 'middle';
      ctx.fillText(a, tx + 31, ty + 19);
      ctx.textBaseline = 'top';
      tx += tw + 10;
    }
    py = ty + 52;
  }

  // Editorial User Memo Quote with Bold Accent Bar
  const memoText = String(note.memo || '').trim() || '나만의 시음 기록을 Cellar Notes에 남겼습니다.';
  ctx.font = '600 25px Inter, "Malgun Gothic", sans-serif';
  const maxMemoLines = isSquare ? 3 : isStory ? 5 : 4;
  const memoLines = wrapTextLines(ctx, `“${memoText}”`, leftColW - 22, maxMemoLines);
  const memoH = memoLines.length * 36;

  ctx.fillStyle = accent;
  ctx.fillRect(px, py + 2, 5, Math.max(34, memoH - 4));

  ctx.fillStyle = fg;
  memoLines.forEach((line, idx) => {
    ctx.fillText(line, px + 20, py + idx * 36);
  });

  // Right inside panel: Vertical Divider + 5/6-Axis Radar
  if (hasTaste) {
    const divX = padX + innerW - 320;
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(divX, y + 24);
    ctx.lineTo(divX, y + panelH - 24);
    ctx.stroke();

    drawCanvasRadar(ctx, divX + 160, y + panelH / 2 + 4, radarSize, profile.radarOrder, note, {
      isDark,
      accent,
    });
  }

  // 6. Bottom Editorial Footer Bar (Context + Color Swatch + Wordmark)
  ctx.strokeStyle = lineCol;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, footerY - 18);
  ctx.lineTo(W - padX, footerY - 18);
  ctx.stroke();

  const ctxParts = [
    note.where ? `📍 ${note.where}` : '',
    note.with ? `WITH ${note.with}` : '',
    note.pairing ? `PAIRING ${note.pairing}` : '',
  ].filter(Boolean);
  const colorName = ALL_COLOR_BY_HEX.get(String(note.color || '').toLowerCase()) || '';

  ctx.font = '600 21px Inter, "Malgun Gothic", sans-serif';
  ctx.fillStyle = subFg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const leftFoot = ctxParts.length ? ctxParts.join('  ·  ') : colorName ? `COLOR · ${colorName}` : 'PERSONAL TASTING NOTE';
  ctx.fillText(wrapTextLines(ctx, leftFoot, innerW - 240, 1)[0] || '', padX, footerY + 12);

  // Color dot + brand right
  ctx.font = '700 22px Georgia, serif';
  ctx.fillStyle = fg;
  ctx.textAlign = 'right';
  ctx.fillText('Cellar Notes', W - padX, footerY + 12);
  if (note.color) {
    const brandW = ctx.measureText('Cellar Notes').width;
    ctx.beginPath();
    ctx.arc(W - padX - brandW - 18, footerY + 12, 8, 0, Math.PI * 2);
    ctx.fillStyle = note.color;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = lineCol;
    ctx.stroke();
  }
}

// ─── 3. Interactive Share Card Dialog Controller ───

export function openShareCardDialog(dialogEl, hostEl, { note, wine, onToast = () => {} }) {
  const pal = computeCardPalette(note, wine);
  let ratio = '3:4';
  let theme = pal.isHeavy ? 'dark' : 'dark'; // Heavy bold dark editorial by default
  let showPrice = false;

  hostEl.innerHTML = `
    <div class="sc-wrap">
      <div class="sc-controls">
        <div class="sc-seg" role="group" aria-label="카드 비율">
          ${Object.entries(RATIO_PRESETS)
            .map(([k, v]) => `<button type="button" class="sc-seg-btn ${k === ratio ? 'active' : ''}" data-sc-ratio="${k}">${esc(v.label)}</button>`)
            .join('')}
        </div>
        <div class="sc-toggles">
          <button type="button" class="sc-pill active" id="scThemeBtn">다크 에디토리얼</button>
          <label class="sc-chk"><input type="checkbox" id="scPriceChk"> 가격 표시</label>
        </div>
      </div>
      <div class="sc-stage">
        <canvas id="scCanvas" class="sc-canvas"></canvas>
        <p id="scSpecText" class="sc-spec"></p>
      </div>
      <div class="sc-actions">
        <button type="button" class="ts-btn-cancel" id="scDownloadBtn">PNG 저장</button>
        <button type="button" class="ts-btn-save" id="scShareBtn">이미지 공유하기</button>
      </div>
    </div>
  `;

  const canvas = hostEl.querySelector('#scCanvas');
  const specText = hostEl.querySelector('#scSpecText');
  const themeBtn = hostEl.querySelector('#scThemeBtn');
  const priceChk = hostEl.querySelector('#scPriceChk');

  async function redraw() {
    const spec = RATIO_PRESETS[ratio];
    if (specText) specText.textContent = spec.sub;
    await drawShareCardCanvas(canvas, { note, wine, ratio, theme, showPrice });
  }

  hostEl.onclick = async e => {
    const rBtn = e.target.closest('[data-sc-ratio]');
    if (rBtn) {
      ratio = rBtn.dataset.scRatio;
      hostEl.querySelectorAll('[data-sc-ratio]').forEach(b => b.classList.toggle('active', b.dataset.scRatio === ratio));
      await redraw();
      return;
    }

    if (e.target.closest('#scThemeBtn')) {
      theme = theme === 'dark' ? 'light' : 'dark';
      themeBtn.textContent = theme === 'dark' ? '다크 에디토리얼' : '라이트 본(Bone)';
      themeBtn.classList.toggle('active', theme === 'dark');
      await redraw();
      return;
    }

    if (e.target.closest('#scDownloadBtn')) {
      const safeName = String(note.name || wine?.name || 'cellarnote').replace(/[^\w가-힣-]+/g, '_').slice(0, 32);
      const a = document.createElement('a');
      a.download = `CellarNote_${safeName}_${ratio.replace(':', 'x')}.png`;
      a.href = canvas.toDataURL('image/png');
      document.body.appendChild(a);
      a.click();
      a.remove();
      onToast('공유 카드 PNG 이미지를 저장했습니다.', { type: 'info', duration: 2400 });
      return;
    }

    if (e.target.closest('#scShareBtn')) {
      try {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (blob && navigator.canShare) {
          const file = new File([blob], 'cellarnote-card.png', { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `${note.name || wine?.name || 'CellarNote'} 시음 카드`,
              text: `${note.name || wine?.name} · ★ ${Number(note.stars || 0).toFixed(1)}`,
              files: [file],
            });
            return;
          }
        }
        // Fallback to download on desktop browsers without Web Share files support
        hostEl.querySelector('#scDownloadBtn')?.click();
      } catch (err) {
        if (err?.name !== 'AbortError') {
          onToast('공유 대신 PNG 파일로 저장합니다.', { type: 'info', duration: 2400 });
          hostEl.querySelector('#scDownloadBtn')?.click();
        }
      }
    }
  };

  priceChk.onchange = () => {
    showPrice = priceChk.checked;
    redraw();
  };

  if (!dialogEl.open) dialogEl.showModal();
  hostEl.scrollTop = 0;
  redraw();
}
