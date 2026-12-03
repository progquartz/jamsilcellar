// Only the photographs on the visible shelf are decoded. This module is also
// the optional worker entry point, so extracting a new silhouette can run off
// the animation thread without loading Three.js in the worker.
const CURATED = new Set([
  'jamsil-355339',
  'jamsil-390699',
  'jamsil-371208',
  'jamsil-411215',
  'jamsil-623465',
  'jamsil-643539',
  'jamsil-643507',
  'jamsil-489221',
  'jamsil-411188',
  'jamsil-463042',
  'jamsil-379306',
  'jamsil-390679',
]);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const median = (values) => {
  const a = Array.from(values).sort((x, y) => x - y);
  return a.length ? a[a.length >> 1] : 0;
};
const cancel = () => new DOMException('Bottle released', 'AbortError');
const checkpoint = (signal) => {
  if (signal?.aborted) throw cancel();
};

export function preparedCutout(wine) {
  const id = typeof wine === 'string' ? wine : wine?.id;
  return CURATED.has(id) ? 'bottle-assets/bottles/' + id + '.webp' : '';
}

export function originalPhoto(wine) {
  return safeURL(wine?.photo) || safeURL(wine?.img);
}

function safeURL(input) {
  if (typeof input !== 'string' || !input.trim()) return '';
  try {
    const url = new URL(input.trim(), import.meta.url);
    return /^(https?:|blob:)$/.test(url.protocol) ||
      /^data:image\/(png|jpeg|webp|gif|avif);/i.test(url.href)
      ? url.href
      : '';
  } catch {
    return '';
  }
}

let manifestPromise, retryManifestAt = 0;
export async function preparedProfile(wine) {
  if (wine.model?.mode) return wine.model;
  // The small single manifest also supports curating additional IDs with the
  // local preparation tool, without changing how the live catalogue is read.
  if (!manifestPromise) {
    if (Date.now() < retryManifestAt) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    manifestPromise = fetch(new URL('./bottle-assets/profiles.json', import.meta.url), {
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) throw Error('Profile manifest unavailable');
        return r.json();
      })
      .then((profiles) => {
        for (const [id, profile] of Object.entries(profiles)) {
          if (profile.photo === 'bottle-assets/bottles/' + id + '.webp') CURATED.add(id);
        }
        return profiles;
      })
      .catch(() => {
        manifestPromise = undefined;
        retryManifestAt = Date.now() + 20000;
        return {};
      })
      .finally(() => clearTimeout(timer));
  }
  const profiles = await manifestPromise;
  return profiles[wine.id];
}

function canvas(width, height, worker = false) {
  const c = worker ? new OffscreenCanvas(width, height) : document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

async function decodeBlob(blob, signal) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob);
    } catch (error) {
      checkpoint(signal);
    }
  }
  const src = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(src);
  }
}

export async function loadPhoto(src, signal, maximum = 560) {
  const url = safeURL(src);
  if (!url) throw Error('Missing photograph');
  checkpoint(signal);
  // Opaque cross-origin responses cannot be used as WebGL textures. The
  // original HTTP URL remains available to a normal image viewer.
  const response = await fetch(url, { mode: 'cors', credentials: 'same-origin', signal });
  if (!response.ok || response.type === 'opaque') throw Error('Photograph unavailable');
  const bitmap = await decodeBlob(await response.blob(), signal);
  try {
    checkpoint(signal);
    const scale = Math.min(1, maximum / Math.max(bitmap.width, bitmap.height));
    const result = canvas(
      Math.max(1, Math.round(bitmap.width * scale)),
      Math.max(1, Math.round(bitmap.height * scale))
    );
    result
      .getContext('2d', { willReadFrequently: true })
      .drawImage(bitmap, 0, 0, result.width, result.height);
    return result;
  } finally {
    bitmap.close?.();
  }
}

function smooth(values, sigma) {
  const radius = Math.ceil(3 * sigma);
  const weights = Array.from({ length: radius * 2 + 1 }, (_, i) =>
    Math.exp(-0.5 * ((i - radius) / sigma) ** 2)
  );
  const sum = weights.reduce((a, b) => a + b, 0);
  return Float32Array.from(values, (_, i) => {
    let v = 0;
    for (let j = -radius; j <= radius; j++)
      v += weights[j + radius] * values[clamp(i + j, 0, values.length - 1)];
    return v / sum;
  });
}

function segment(data, width, height) {
  const edges = [[], [], [], []];
  function sample(x, y) {
    const i = (y * width + x) * 4;
    for (let c = 0; c < 4; c++) edges[c].push(data[i + c]);
  }
  for (let x = 0; x < width; x += 5) {
    sample(x, 1);
    sample(x, height - 2);
  }
  for (let y = 0; y < height; y += 5) {
    sample(1, y);
    sample(width - 2, y);
  }
  const bg = edges.map(median);
  const transparentBorder = edges[3].filter((v) => v < 38).length / edges[3].length;
  const alpha = bg[3] < 96 || transparentBorder > 0.22;
  const noise = median(
    edges[0].map((_, i) => Math.max(...bg.slice(0, 3).map((b, c) => Math.abs(edges[c][i] - b))))
  );
  if (!alpha && noise > 26) return null;
  const threshold = alpha ? 28 : clamp(11 + noise * 2, 11, 39);
  const distance = new Uint8Array(width * height),
    mask = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    distance[i] = alpha
      ? data[p + 3]
      : data[p + 3] < 18
        ? 0
        : Math.max(Math.abs(data[p] - bg[0]), Math.abs(data[p + 1] - bg[1]), Math.abs(data[p + 2] - bg[2]));
  }
  // A one-pixel closing joins thin clear shoulders to the rest of a white
  // label. Scan the connected component again against the original pixels.
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1, p = y * width + 1; x < width - 1; x++, p++) {
      mask[p] =
        distance[p] > threshold ||
        distance[p - 1] > threshold ||
        distance[p + 1] > threshold ||
        distance[p - width] > threshold ||
        distance[p + width] > threshold;
    }
  }
  const ids = new Int32Array(mask.length),
    queue = new Int32Array(mask.length);
  let serial = 0;
  const objects = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || ids[i]) continue;
    let tail = 1,
      x0 = width,
      x1 = 0,
      y0 = height,
      y1 = 0;
    queue[0] = i;
    ids[i] = ++serial;
    for (let j = 0; j < tail; j++) {
      const p = queue[j],
        y = Math.floor(p / width),
        x = p - y * width;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      // The one-pixel vacant border prevents wrap-around at left/right edges.
      for (let k = 0; k < 4; k++) {
        const q = k === 0 ? p - 1 : k === 1 ? p + 1 : k === 2 ? p - width : p + width;
        if (mask[q] && !ids[q]) {
          ids[q] = serial;
          queue[tail++] = q;
        }
      }
    }
    const h = y1 - y0;
    if (h > height * 0.23 && tail > width * height * 0.008) {
      const cx = (x0 + x1) / 2;
      objects.push({
        key: serial,
        x0,
        x1,
        y0,
        y1,
        score: tail * h * (1 - Math.abs(cx / width - 0.5) * 0.38),
      });
    }
  }
  objects.sort((a, b) => b.score - a.score);
  const o = objects[0];
  if (!o || (objects[1] && objects[1].score > 0.29 * o.score)) return null;
  const top = o.y0 + 1,
    bottom = o.y1 - 1,
    h = bottom - top;
  if (h < 48) return null;
  const left = new Float32Array(h + 1),
    right = new Float32Array(h + 1);
  function boundary(y, x, dir, span) {
    const n = Math.min(13, Math.max(3, Math.round(span * 0.17)));
    let peak = 0;
    for (let j = 0; j <= n; j++)
      peak = Math.max(peak, distance[y * width + clamp(x + j * dir, 0, width - 1)]);
    const cut = alpha ? 96 : Math.max(threshold, Math.min(90, peak * 0.34));
    let before = 0;
    for (let j = -1; j <= n; j++) {
      const px = clamp(x + j * dir, 0, width - 1),
        v = distance[y * width + px];
      if (v >= cut) return px - dir * clamp((v - cut) / Math.max(1, v - before), 0, 1);
      before = v;
    }
    return x;
  }
  for (let y = top; y <= bottom; y++) {
    let a = o.x1,
      b = o.x0;
    for (let x = o.x0; x <= o.x1; x++) {
      if (ids[y * width + x] === o.key) {
        a = Math.min(a, x);
        b = Math.max(b, x);
      }
    }
    left[y - top] = boundary(y, a, 1, b - a);
    right[y - top] = Math.max(left[y - top] + 1, boundary(y, b, -1, b - a));
  }
  const widths = Float32Array.from(left, (v, i) => right[i] - v);
  const body = median(widths.slice(Math.round(h * 0.51), Math.round(h * 0.87)));
  const neck = median(widths.slice(Math.round(h * 0.075), Math.round(h * 0.17)));
  const mid = median(left.map((v, i) => (v + right[i]) / 2));
  const deviations = Array.from(left, (v, i) => Math.abs((v + right[i]) / 2 - mid) / Math.max(5, body));
  deviations.sort((a, b) => a - b);
  const ratio = Math.max(...widths) / h;
  const measured =
    h >= 132 &&
    ratio > 0.105 &&
    ratio < 0.5 &&
    neck / body < 0.76 &&
    body / h > 0.115 &&
    deviations[Math.floor(h * 0.91)] < 0.115 &&
    ((alpha && width / height < 0.55) || (o.x1 - o.x0 < width * 0.95 && o.y1 - o.y0 < height * 0.995));
  return { left, right, widths, top, h, measured, bounds: o };
}

function sampleRGB(data, width, height, x, y, out, index = 0) {
  x = clamp(x, 0, width - 1);
  y = clamp(y, 0, height - 1);
  const x0 = Math.floor(x),
    y0 = Math.floor(y),
    tx = x - x0,
    ty = y - y0;
  const a = (y0 * width + x0) * 4,
    b = (y0 * width + Math.min(width - 1, x0 + 1)) * 4;
  const c = (Math.min(height - 1, y0 + 1) * width + x0) * 4;
  const d = (Math.min(height - 1, y0 + 1) * width + Math.min(width - 1, x0 + 1)) * 4;
  for (let k = 0; k < 3; k++) {
    out[index + k] =
      (1 - ty) * ((1 - tx) * data[a + k] + tx * data[b + k]) +
      ty * ((1 - tx) * data[c + k] + tx * data[d + k]);
  }
}

function bands(data, width, height, sil) {
  const n = 144,
    columns = 27,
    strip = Array.from({ length: n }, () => new Float32Array(columns * 3));
  const colors = [],
    e = new Float32Array(n),
    energy = new Float32Array(n + 1);
  for (let y = 0; y < n; y++) {
    const s = Math.round((y * sil.h) / (n - 1)),
      l = sil.left[s],
      r = sil.right[s];
    for (let x = 0; x < columns; x++)
      sampleRGB(
        data,
        width,
        height,
        l + (0.12 + (0.76 * x) / (columns - 1)) * (r - l),
        sil.top + s,
        strip[y],
        x * 3
      );
    colors.push(
      [0, 1, 2].map((c) => median(Array.from({ length: columns }, (_, x) => strip[y][x * 3 + c])))
    );
  }
  const difference = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / Math.sqrt(3);
  for (let y = 1; y < n; y++) {
    const upper = strip[Math.max(0, y - 2)],
      lower = strip[Math.min(n - 1, y + 2)],
      changes = [];
    for (let j = 0; j < upper.length; j += 3)
      changes.push(
        Math.hypot(upper[j] - lower[j], upper[j + 1] - lower[j + 1], upper[j + 2] - lower[j + 2]) / 1.732
      );
    changes.sort((a, b) => a - b);
    e[y] = Math.log1p(changes[14] / 5) + 0.31 * Math.log1p(changes[22] / 8);
    energy[y + 1] = energy[y] + (y / n > 0.29 && y / n < 0.96 ? Math.log1p(changes[21] / 6) : 0);
  }
  const avg = (a, b) => (energy[Math.min(n, b)] - energy[Math.max(0, a)]) / Math.max(1, b - a);
  let score = -Infinity,
    start = 0.47,
    end = 0.83;
  for (let a = Math.round(n * 0.3); a < n * 0.81; a++) {
    for (let b = a + Math.round(n * 0.105); b < Math.min(n * 0.965, a + n * 0.58); b++) {
      const outside = (avg(a - 8, a - 2) + avg(b + 2, b + 7)) / 2;
      const glassMatch = Math.exp(
        -difference(colors[Math.max(0, a - 5)], colors[Math.min(n - 1, b + 5)]) / 35
      );
      const confidence =
        0.78 * Math.min(e[a], e[b]) +
        0.31 * (e[a] + e[b]) +
        clamp(avg(a + 1, b - 1) - outside, -1, 1.5) +
        (0.85 * (energy[b] - energy[a])) / Math.max(1, energy[n]) +
        1.25 * glassMatch -
        0.6 * Math.abs((a + b) / (2 * n) - 0.65);
      if (confidence > score) {
        score = confidence;
        start = a / (n - 1);
        end = b / (n - 1);
      }
    }
  }
  const colour = (rows) => [0, 1, 2].map((c) => median(rows.map((p) => p[c])));
  const capsule = colour(colors.slice(4, 14)),
    sum = capsule.reduce((a, b) => a + b, 0) / 3;
  const chroma = capsule.map((c) => c - sum),
    saturation = Math.hypot(...chroma) / 1.732;
  const capDistance = colors.map((c) => {
    const m = (c[0] + c[1] + c[2]) / 3;
    return (
      difference(
        c.map((v) => v - m),
        chroma
      ) +
      0.23 * Math.abs(m - sum)
    );
  });
  let cap = 0.15,
    capScore = -Infinity;
  const neck = median(sil.widths.slice(Math.round(sil.h * 0.06), Math.round(sil.h * 0.16)));
  for (let y = 8; y < Math.min(n * 0.67, n * start - 3); y++) {
    const shift = capDistance[Math.min(n - 1, y + 4)] - capDistance[Math.max(0, y - 4)];
    if (sil.widths[Math.round((y / (n - 1)) * sil.h)] > neck * 1.54 && (saturation < 14 || shift < 10))
      continue;
    const value = e[y] + 0.055 * clamp(shift, -26, 65) - 0.7 * Math.abs(y / n - 0.16);
    if (value > capScore) {
      capScore = value;
      cap = y / (n - 1);
    }
  }
  const bare = colors.filter(
    (_, i) =>
      i / n > Math.max(0.26, cap + 0.035) && i / n < 0.94 && (i / n < start - 0.035 || i / n > end + 0.035)
  );
  const glass = colour(bare.length ? bare : colors.slice(Math.round(n * 0.36), Math.round(n * 0.45)));
  const hex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  return { start, end, cap, score, glass: hex(glass), capsule: hex(capsule) };
}

function simplify(points, tolerance) {
  const keep = new Set([0, points.length - 1]);
  function split(a, b) {
    let worst = 0,
      at = a;
    for (let i = a + 1; i < b; i++) {
      const mix = (points[i][0] - points[a][0]) / (points[b][0] - points[a][0]);
      const d = Math.abs(points[i][1] - points[a][1] - (points[b][1] - points[a][1]) * mix);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst > tolerance) {
      keep.add(at);
      split(a, at);
      split(at, b);
    }
  }
  split(0, points.length - 1);
  return [...keep].sort((a, b) => a - b).map((i) => points[i]);
}

function makeSurface(data, width, height, s, top, bottom, isPaper, worker) {
  const arc = 164,
    angle = (arc * Math.PI) / 360;
  const h = clamp(Math.round((bottom - top) * s.h), 30, 550);
  const w = clamp(Math.round(median(s.widths) * angle), 46, 480);
  const c = canvas(w, h, worker),
    ctx = c.getContext('2d'),
    out = ctx.createImageData(w, h);
  const sine = Array.from({ length: w }, (_, i) => Math.sin(((2 * i) / (w - 1) - 1) * angle));
  const a = out.data,
    sup = new Float32Array(w * 3),
    inf = new Float32Array(w * 3);
  function coords(f) {
    const row = clamp(f * s.h, 0, s.h),
      i = Math.floor(row),
      next = Math.min(s.h, i + 1),
      k = row - i;
    const l = s.left[i] * (1 - k) + s.left[next] * k,
      r = s.right[i] * (1 - k) + s.right[next] * k;
    return [(l + r) / 2, (r - l) / 2, s.top + row];
  }
  if (isPaper) {
    const upper = coords(top - 0.018),
      lower = coords(bottom + 0.018);
    for (let x = 0; x < w; x++) {
      sampleRGB(data, width, height, upper[0] + sine[x] * upper[1], upper[2], sup, x * 3);
      sampleRGB(data, width, height, lower[0] + sine[x] * lower[1], lower[2], inf, x * 3);
    }
  }
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1),
      [mid, r, sy] = coords(top + (bottom - top) * v);
    const yfade = clamp(Math.min(v, 1 - v) / (isPaper ? 0.043 : 0.005), 0, 1);
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4,
        j = x * 3,
        u = x / (w - 1);
      sampleRGB(data, width, height, mid + sine[x] * r, sy, a, k);
      let opacity = isPaper ? 1 : 0.95;
      if (isPaper) {
        let squared = 0;
        for (let q = 0; q < 3; q++) squared += (a[k + q] - ((1 - v) * sup[j + q] + v * inf[j + q])) ** 2;
        opacity = clamp((Math.sqrt(squared / 3) - 5) / 13, 0, 1);
      }
      a[k + 3] = Math.round(
        255 * opacity * yfade * clamp(Math.min(u, 1 - u) / (isPaper ? 0.045 : 0.085), 0, 1)
      );
    }
  }
  ctx.putImageData(out, 0, 0);
  return { image: c, bottom: 1 - bottom, top: 1 - top, arc };
}

function productCutout(source, pixels, worker) {
  const { data, width, height } = pixels;
  const r = [],
    g = [],
    b = [],
    a = [];
  function rim(p) {
    const k = p * 4;
    r.push(data[k]);
    g.push(data[k + 1]);
    b.push(data[k + 2]);
    a.push(data[k + 3]);
  }
  for (let x = 0; x < width; x += 4) {
    rim(x);
    rim((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 4) {
    rim(y * width);
    rim(y * width + width - 1);
  }
  const rgb = [median(r), median(g), median(b)],
    withAlpha = a.filter((v) => v < 30).length > a.length * 0.2;
  const noise = median(
    r.map((v, i) => Math.max(Math.abs(v - rgb[0]), Math.abs(g[i] - rgb[1]), Math.abs(b[i] - rgb[2])))
  );
  if (!withAlpha && noise > 20) return source;
  const bg = new Uint8Array(width * height),
    queue = new Int32Array(width * height);
  let head = 0,
    tail = 0;
  function visit(p) {
    if (bg[p]) return;
    const k = p * 4;
    if (
      data[k + 3] < 18 ||
      (!withAlpha &&
        Math.max(
          Math.abs(data[k] - rgb[0]),
          Math.abs(data[k + 1] - rgb[1]),
          Math.abs(data[k + 2] - rgb[2])
        ) < clamp(13 + 2 * noise, 13, 32))
    ) {
      bg[p] = 1;
      queue[tail++] = p;
    }
  }
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  while (head < tail) {
    const p = queue[head++],
      x = p % width;
    if (x > 0) visit(p - 1);
    if (x + 1 < width) visit(p + 1);
    if (p >= width) visit(p - width);
    if (p + width < bg.length) visit(p + width);
  }
  let left = width,
    right = -1,
    top = height,
    bottom = -1;
  for (let p = 0; p < bg.length; p++) {
    if (bg[p]) {
      data[p * 4 + 3] = 0;
      continue;
    }
    if (data[p * 4 + 3] < 35) continue;
    const y = Math.floor(p / width),
      x = p - y * width;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (right - left < 8 || bottom - top < 15 || tail < bg.length * 0.06) return source;
  const cropped = canvas(right - left + 1, bottom - top + 1, worker);
  cropped.getContext('2d').putImageData(pixels, -left, -top);
  return cropped;
}

function analyze(source, worker) {
  const width = source.width,
    height = source.height;
  if (Math.min(width, height) < 35) return { mode: 'photo', ratio: width / height, image: source };
  const pixels = source.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, width, height);
  const s = segment(pixels.data, width, height);
  if (!s?.measured) {
    const image = productCutout(source, pixels, worker);
    return { mode: 'photo', ratio: image.width / image.height, image };
  }
  const band = bands(pixels.data, width, height, s);
  const fine = smooth(s.widths, Math.max(0.9, s.h * 0.0024));
  const body = smooth(s.widths, Math.max(2, s.h * 0.013));
  const outline = [];
  for (let i = s.h; i >= 0; i--) {
    const v = i / s.h;
    const shoulder = clamp((v - 0.14) / 0.07, 0, 1) * clamp((0.985 - v) / 0.038, 0, 1);
    const edge = clamp(Math.min(v, 1 - v) / 0.009, 0, 1);
    const diameter = s.widths[i] + (fine[i] + shoulder * (body[i] - fine[i]) - s.widths[i]) * edge;
    outline.push([1 - v, diameter / (2 * s.h)]);
  }
  const surface = makeSurface(pixels.data, width, height, s, 0, 1, false, worker);
  const label =
    band.score > 2.5
      ? makeSurface(
          pixels.data,
          width,
          height,
          s,
          Math.max(0.1, band.start - 0.013),
          Math.min(0.993, band.end + 0.013),
          true,
          worker
        )
      : null;
  return {
    mode: 'lathe',
    ratio: Math.max(...outline.map((p) => p[1])) * 2,
    outline: simplify(outline, 0.49 / s.h),
    glass: band.glass,
    capsule: band.capsule,
    capFrom: 1 - band.cap,
    surface,
    label,
    neck: {
      fromSurface: true,
      atlas: true,
      bottom: Math.max(0, 1 - band.cap - 0.009),
      top: 1,
      arc: surface.arc,
    },
  };
}

const idleWorkers = [];
let workersAvailable = true;
function finishWorker(worker, reuse) {
  worker.onmessage = worker.onerror = null;
  if (reuse && idleWorkers.length < 2) {
    const slot = {
      worker,
      timer: setTimeout(() => {
        const i = idleWorkers.indexOf(slot);
        if (i >= 0) {
          idleWorkers.splice(i, 1);
          worker.terminate();
        }
      }, 15000),
    };
    idleWorkers.push(slot);
  } else worker.terminate();
}
function transferSources(model, convert) {
  if (model.image) model.image = convert(model.image);
  for (const layer of [model.surface, model.label]) if (layer?.image) layer.image = convert(layer.image);
  return model;
}
const inWorker = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;
if (inWorker) {
  self.onmessage = (event) => {
    const bitmap = event.data;
    try {
      const c = canvas(bitmap.width, bitmap.height, true);
      c.getContext('2d', { willReadFrequently: true }).drawImage(bitmap, 0, 0);
      const transfers = [];
      const model = transferSources(analyze(c, true), (source) => {
        const b = source.transferToImageBitmap();
        transfers.push(b);
        return b;
      });
      self.postMessage({ model }, transfers);
    } catch {
      self.postMessage({ failed: true });
    } finally {
      bitmap.close();
    }
  };
}

async function workerAnalyze(source, signal) {
  const input = await createImageBitmap(source);
  if (signal.aborted) {
    input.close();
    throw cancel();
  }
  return new Promise((resolve, reject) => {
    const slot = idleWorkers.pop();
    let worker;
    try {
      worker =
        slot?.worker || new Worker(new URL('./bottle-photos.js', import.meta.url), { type: 'module' });
    } catch (e) {
      input.close();
      reject(e);
      return;
    }
    if (slot) clearTimeout(slot.timer);
    const stop = () => {
      finishWorker(worker, false);
      reject(cancel());
    };
    signal.addEventListener('abort', stop, { once: true });
    worker.onerror = (e) => {
      signal.removeEventListener('abort', stop);
      finishWorker(worker, false);
      reject(Error(e.message || 'Worker unavailable'));
    };
    worker.onmessage = (e) => {
      signal.removeEventListener('abort', stop);
      finishWorker(worker, true);
      if (!e.data.model) {
        reject(Error('Photograph analysis unavailable'));
        return;
      }
      try {
        resolve(
          transferSources(e.data.model, (bitmap) => {
            const c = canvas(bitmap.width, bitmap.height);
            c.getContext('2d').drawImage(bitmap, 0, 0);
            bitmap.close();
            return c;
          })
        );
      } catch (error) {
        reject(error);
      }
    };
    try {
      worker.postMessage(input, [input]);
    } catch (e) {
      signal.removeEventListener('abort', stop);
      input.close();
      finishWorker(worker, false);
      reject(e);
    }
  });
}

export async function measurePhoto(source, signal) {
  checkpoint(signal);
  if (
    workersAvailable &&
    typeof Worker === 'function' &&
    typeof OffscreenCanvas === 'function' &&
    typeof createImageBitmap === 'function'
  ) {
    try {
      return await workerAnalyze(source, signal);
    } catch {
      checkpoint(signal);
      workersAvailable = false;
    }
  }
  // Safari versions without a 2D worker canvas can still render the shelf
  // before performing the bounded, at-most-560-pixel analysis.
  await new Promise((done) => setTimeout(done, 0));
  checkpoint(signal);
  return analyze(source, false);
}
