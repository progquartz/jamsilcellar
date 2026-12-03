import * as THREE from './vendor/three.module.min.js';
import {
  loadPhoto,
  measurePhoto,
  originalPhoto,
  preparedCutout,
  preparedProfile,
} from './bottle-photos.js';

const LENGTH = 2.45;
const SEGMENTS = 64;
const yAt = (fraction) => (fraction - 0.5) * LENGTH;

// Monotone cubic interpolation keeps long bottle walls straight and makes
// shoulder/neck joins smoothly rounded without overshooting their radii.
function radiusCurve(profile, maximum) {
  const slopes = profile.slice(1).map(([x, r], index) => (r - profile[index][1]) / (x - profile[index][0]));
  const tangents = profile.map((_, index) => {
    if (!index) return slopes[0];
    if (index === profile.length - 1) return slopes[index - 1];
    const a = slopes[index - 1],
      b = slopes[index];
    return a * b > 0 ? (2 * a * b) / (a + b) : 0;
  });
  return (value) => {
    const t = THREE.MathUtils.clamp(value, 0, 1);
    let i = 0;
    while (i < slopes.length - 1 && profile[i + 1][0] < t) i++;
    const [x, r] = profile[i];
    const [end, next] = profile[i + 1];
    const w = end - x,
      u = (t - x) / w,
      s = u * u;
    return (
      maximum *
      ((2 * u * s - 3 * s + 1) * r +
        (u * s - 2 * s + u) * w * tangents[i] +
        (3 * s - 2 * u * s) * next +
        (u * s - s) * w * tangents[i + 1])
    );
  };
}

function lathe(points, segments = SEGMENTS, start = -Math.PI, span = Math.PI * 2) {
  return new THREE.LatheGeometry(
    points.map(([fraction, radius]) => new THREE.Vector2(radius, yAt(fraction))),
    segments,
    start,
    span
  );
}

function part(group, name, geometry, material, castsShadow = false) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = castsShadow;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function photographicMaterial(map, surface, pigment) {
  let material;
  if (surface === 'cutout') {
    material = new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      alphaTest: 0.03,
      toneMapped: false,
    });
  } else if (surface === 'label') {
    material = new THREE.MeshStandardMaterial({
      map,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.015,
      toneMapped: false,
      metalness: 0,
      roughness: 0.87,
      envMapIntensity: 0.17,
    });
    // Paper has its own diffuse lighting response and no glass reflection.
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight = mix(diffuseColor.rgb, outgoingLight, 0.22);\n#include <opaque_fragment>'
      );
    };
    material.customProgramCacheKey = () => 'catalog-paper-2';
  } else {
    const foil = surface === 'foil';
    material = new THREE.MeshPhysicalMaterial({
      map,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.015,
      toneMapped: false,
      metalness: foil ? 0.33 : 0.012,
      roughness: foil ? 0.31 : 0.17,
      ior: foil ? 1.42 : 1.5,
      clearcoat: foil ? 0.32 : 0.85,
      clearcoatRoughness: foil ? 0.19 : 0.09,
      envMapIntensity: foil ? 0.92 : 1.08,
    });
    // The real camera has already recorded a set of studio highlights. Pull
    // neutral glare towards the measured pigment, then light the cylindrical
    // surface and its coating with the current room and viewing direction.
    material.onBeforeCompile = (shader) => {
      shader.uniforms.catalogPigment = { value: new THREE.Color(pigment) };
      shader.fragmentShader = 'uniform vec3 catalogPigment;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        [
          'float catalogFacing = saturate(dot(normal, normalize(vViewPosition)));',
          'float grazing = pow(1.0 - catalogFacing, 1.45);',
          'vec3 luminanceWeights = vec3(0.2126, 0.7152, 0.0722);',
          'float observed = dot(diffuseColor.rgb, luminanceWeights);',
          'float pigment = dot(catalogPigment, luminanceWeights);',
          'float neutrality = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)) / max(0.007, max3(diffuseColor.rgb));',
          'float glare = smoothstep(0.018, 0.32, observed-pigment) * smoothstep(0.28, 0.92, neutrality);',
          'vec3 intrinsic = mix(diffuseColor.rgb, catalogPigment, glare * 0.43);',
          'vec3 diffuseGain = clamp((totalDiffuse + 0.001) / (diffuseColor.rgb + 0.001), vec3(0.32), vec3(1.72));',
          'vec3 shaded = intrinsic * mix(vec3(1.0), diffuseGain, 0.42 + 0.23*grazing);',
          'vec3 reflection = max(vec3(0.0), outgoingLight - totalDiffuse);',
          'vec3 highlight = reflection / (vec3(1.0) + 0.68 * reflection);',
          'outgoingLight = shaded * (1.0 - 0.12*grazing) + highlight * (0.62 + 0.33*grazing);',
          'diffuseColor.a *= 1.0 - 0.18*grazing;',
          '#include <opaque_fragment>',
        ].join('\n')
      );
    };
    material.customProgramCacheKey = () => 'catalog-lit-surface-2';
  }
  material.name = 'Catalog ' + surface;
  return material;
}

function measuredGeometry(model) {
  const radius = radiusCurve(model.outline, LENGTH);
  const levels = [
    ...new Set([
      ...model.outline.map((point) => point[0]),
      ...Array.from({ length: 83 }, (_, i) => i / 82),
    ]),
  ].sort((a, b) => a - b);

  function levelRange(bottom, top) {
    return [bottom, ...levels.filter((t) => t > bottom && t < top), top];
  }
  function decal(layer, offset) {
    const { bottom, top, arc } = layer;
    const levels = levelRange(bottom, top);
    const angle = THREE.MathUtils.degToRad(arc);
    const segments = Math.max(44, Math.ceil((96 * arc) / 360));
    const mesh = lathe(
      levels.map((t) => [t, radius(t) + offset]),
      segments,
      -angle / 2,
      angle
    );
    // Rows are denser around measured lip and heel ridges. V must describe
    // physical height, independent of how many profile knots lie in between.
    const uv = mesh.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const level = levels[i % levels.length];
      uv.setY(i, layer.atlas ? level : (level - bottom) / (top - bottom));
    }
    return mesh;
  }
  const division = THREE.MathUtils.clamp(model.capFrom, 0.16, 0.985);
  const body = lathe([[0, 0], ...levelRange(0, division).map((t) => [t, radius(t)])], 96);
  const cap = lathe([...levelRange(division, 1).map((t) => [t, radius(t)]), [1, 0]], 96);
  const glass = new THREE.MeshPhysicalMaterial({
    color: model.glass,
    roughness: 0.16,
    metalness: 0.015,
    ior: 1.5,
    clearcoat: 0.9,
    clearcoatRoughness: 0.085,
    envMapIntensity: 1.1,
  });
  glass.onBeforeCompile = (shader) => {
    // Transmitted ambient light changes with viewing direction and the optical
    // path through the wine. Unknown reverse-side artwork is never generated.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <transmission_fragment>',
      [
        '#include <transmission_fragment>',
        'vec3 eye = normalize(vViewPosition);',
        'float catalogFacing = saturate(abs(dot(normal, eye)));',
        'vec3 absorption = pow(max(diffuseColor.rgb, vec3(0.001)), vec3(mix(0.72, 1.22, catalogFacing)));',
        'vec3 behind = vec3(0.65);',
        '#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)',
        '  vec3 ray = inverseTransformDirection(refract(-eye, normal, 1.0/1.35), viewMatrix);',
        '  behind = vec3(0.44) + 0.44 * min(vec3(2.05), textureCubeUV(envMap, ray, 0.16).rgb);',
        '#endif',
        'float clarity = smoothstep(0.02, 0.62, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));',
        'totalDiffuse = mix(totalDiffuse, absorption * behind, 0.20 + 0.48 * clarity);',
      ].join('\n')
    );
  };
  glass.customProgramCacheKey = () => 'catalog-tinted-glass-1';
  const closure = new THREE.MeshPhysicalMaterial({
    color: model.capsule,
    roughness: 0.3,
    metalness: 0.28,
    ior: 1.5,
    clearcoat: 0.34,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.92,
  });
  const assets = {
    body,
    cap,
    glass,
    closure,
    front: decal(model.surface, 0.0015),
    label: model.label && decal(model.label, 0.0032),
    neck: model.neck && decal(model.neck, 0.0034),
  };
  return assets;
}

// These are stock, unprinted shapes for products with no readable photograph.
// Their shapes and colours identify a category. They describe no producer.
const categories = {
  red: ['레드', 0.305, 0.56, 0.76, 0.31, 0x332a29, 0x4f4647],
  white: ['화이트', 0.28, 0.48, 0.78, 0.3, 0x9d9a68, 0x868983],
  rose: ['로제', 0.296, 0.47, 0.77, 0.29, 0xb47e70, 0x9a8278],
  sparkling: ['스파클링', 0.346, 0.39, 0.79, 0.29, 0x435039, 0xafa182],
  amber: ['오렌지', 0.316, 0.45, 0.77, 0.31, 0x926437, 0x80674d],
  fortified: ['주정강화', 0.338, 0.59, 0.73, 0.32, 0x3d302e, 0x62605c],
  neutral: ['기본', 0.299, 0.51, 0.76, 0.32, 0x68716b, 0x717575],
};
const stockModels = new Map();

function category(kind = '') {
  if (/스파클링|샴페인/.test(kind)) return 'sparkling';
  if (/화이트/.test(kind)) return 'white';
  if (/로제/.test(kind)) return 'rose';
  if (/오렌지/.test(kind)) return 'amber';
  if (/레드/.test(kind)) return 'red';
  if (/강화|포트|디저트/.test(kind)) return 'fortified';
  return 'neutral';
}

function stockModel(kind) {
  const key = category(kind);
  if (stockModels.has(key)) return stockModels.get(key);
  const [name, radius, shoulder, neck, neckRatio, bodyColor, capColor] = categories[key];
  const capFrom = key === 'sparkling' ? 0.805 : 0.86;
  const profile = [
    [0, 0.73],
    [0.013, 0.91],
    [0.038, 0.99],
    [0.12, 1],
    [shoulder, 1],
    [shoulder + (neck - shoulder) * 0.28, 0.91],
    [shoulder + (neck - shoulder) * 0.74, 0.45],
    [neck, neckRatio],
    [capFrom, neckRatio],
    [0.947, neckRatio],
    [0.966, neckRatio * 1.094],
    [0.985, neckRatio * 1.094],
    [0.996, neckRatio * 0.987],
    [1, neckRatio * 0.87],
  ];
  if (key === 'sparkling') {
    profile.splice(-5, 5, [0.9, 0.329], [0.945, 0.37], [0.98, 0.38], [0.994, 0.32], [1, 0.28]);
  }
  const radiusAt = radiusCurve(profile, radius);
  const group = new THREE.Group();
  function shape(bottom, top) {
    const levels = Array.from({ length: 40 }, (_, i) => bottom + ((top - bottom) * i) / 39);
    return [...new Set([...levels, ...profile.map((p) => p[0]).filter((t) => t > bottom && t < top)])]
      .sort((a, b) => a - b)
      .map((t) => [t, radiusAt(t)]);
  }
  const glass = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.2,
    metalness: 0.035,
    clearcoat: 0.87,
    clearcoatRoughness: 0.12,
  });
  const cap = new THREE.MeshPhysicalMaterial({ color: capColor, roughness: 0.38, metalness: 0.32 });
  part(group, 'unprinted-category-glass', lathe([[0, 0], ...shape(0, capFrom)]), glass, true);
  part(group, 'unprinted-category-closure', lathe([...shape(capFrom, 1), [1, 0]]), cap, true);
  const result = {
    group,
    radius,
    mode: 'silhouette',
    label: name + ' 유형의 무라벨 기본 모형',
    bytes: 0,
    shared: true,
  };
  stockModels.set(key, result);
  return result;
}

function texture(image, images) {
  if (images.has(image)) return images.get(image);
  const map = new THREE.CanvasTexture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  images.set(image, map);
  return map;
}

function makeTemplate(model) {
  const group = new THREE.Group(),
    images = new Map();
  let radius = (LENGTH * model.ratio) / 2;
  if (model.mode === 'photo') {
    // A multipack or a landscape product shot fits within a single shelf slot.
    const height = Math.min(LENGTH, 1.01 / Math.max(0.05, model.ratio));
    const width = height * model.ratio;
    const mesh = part(
      group,
      'original-product-photo',
      new THREE.PlaneGeometry(width, height),
      photographicMaterial(texture(model.image, images), 'cutout'),
      true
    );
    mesh.position.y = (height - LENGTH) / 2;
    radius = width / 2;
  } else {
    const assets = measuredGeometry(model);
    part(group, 'measured-glass', assets.body, assets.glass, true);
    part(group, 'measured-capsule', assets.cap, assets.closure, true);
    const map = texture(model.surface.image, images);
    const face = part(
      group,
      'photographed-glass',
      assets.front,
      photographicMaterial(map, 'surface', model.glass)
    );
    face.renderOrder = 1;
    if (assets.label) {
      const paper = part(
        group,
        'front-label',
        assets.label,
        photographicMaterial(texture(model.label.image, images), 'label')
      );
      paper.renderOrder = 2;
    }
    if (assets.neck) {
      const neckMap = model.neck.fromSurface ? map : texture(model.neck.image, images);
      const foil = part(
        group,
        'photographed-capsule',
        assets.neck,
        photographicMaterial(neckMap, 'foil', model.capsule)
      );
      foil.renderOrder = 2;
    }
  }
  let bytes = 0;
  for (const image of images.keys()) bytes += image.width * image.height * 6;
  for (const mesh of group.children) {
    for (const attribute of Object.values(mesh.geometry.attributes)) bytes += attribute.array.byteLength;
    bytes += mesh.geometry.index?.array.byteLength || 0;
  }
  return {
    group,
    mode: model.mode,
    radius,
    bytes,
    label: model.mode === 'photo' ? '원본 상품 사진' : '실제 상품 사진에서 측정한 3D 병',
  };
}

function dispose(template) {
  if (!template || template.shared) return;
  const images = new Set();
  for (const mesh of template.group.children) {
    mesh.geometry.dispose();
    if (mesh.material.map) images.add(mesh.material.map);
    mesh.material.dispose();
  }
  for (const map of images) {
    map.dispose();
    if (map.image) {
      map.image.width = 1;
      map.image.height = 1;
    }
  }
  template.group.clear();
}

const entries = new Map(),
  instances = new WeakMap(),
  queue = [];
const MAX_LOADS = 3,
  MAX_IDLE = 16,
  MAX_BYTES = 44 * 1024 * 1024;
let active = 0,
  sequence = 0;
function prune() {
  let bytes = 0;
  const idle = [];
  for (const entry of entries.values()) {
    bytes += entry.template?.bytes || 0;
    if (!entry.groups.size && entry.status === 'ready') idle.push(entry);
  }
  idle.sort((a, b) => a.touched - b.touched);
  for (let i = 0; i < idle.length && (idle.length - i > MAX_IDLE || bytes > MAX_BYTES); i++) {
    const item = idle[i];
    entries.delete(item.key);
    bytes -= item.template?.bytes || 0;
    dispose(item.template);
  }
}

function apply(group, template, mode, reason, notify) {
  group.clear();
  for (const child of template.group.children) group.add(child.clone());
  Object.assign(group.userData, {
    radius: template.radius,
    modelMode: mode,
    photoOnly: mode === 'photo',
    profile: template.label,
    imageState: reason,
    photographic: mode === 'lathe' || mode === 'photo',
  });
  if (notify)
    queueMicrotask(() => {
      if (instances.has(group)) notify(group);
    });
}

function clearCanvases(model) {
  for (const item of [model?.image, model?.surface?.image, model?.label?.image, model?.neck?.image]) {
    if (item) {
      item.width = 1;
      item.height = 1;
    }
  }
}

async function curatedModel(profile, signal) {
  if (profile.mode === 'photo' && profile.photo) {
    const image = await loadPhoto(profile.photo, signal);
    return { mode: 'photo', ratio: profile.ratio || image.width / image.height, image };
  }
  if (!profile.outline?.length || !profile.surface?.src) throw Error('Missing measured silhouette');
  const model = {
    ...profile,
    surface: { ...profile.surface },
    label: profile.label && { ...profile.label },
    neck: profile.neck && { ...profile.neck },
  };
  try {
    // One request per active job at a time, including the three curated layers.
    for (const layer of [model.surface, model.label, model.neck]) {
      if (layer?.src) layer.image = await loadPhoto(layer.src, signal, 720);
    }
    return model;
  } catch (error) {
    clearCanvases(model);
    throw error;
  }
}

async function build(entry, signal) {
  const profile = await preparedProfile(entry.wine);
  if (signal.aborted) throw Error('Released');
  if (profile) {
    try {
      return makeTemplate(await curatedModel(profile, signal));
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  for (const url of entry.urls) {
    let source, model;
    try {
      source = await loadPhoto(url, signal);
      model = await measurePhoto(source, signal);
      if (signal.aborted) {
        clearCanvases(model);
        throw Error('Released');
      }
      return makeTemplate(model);
    } catch (error) {
      if (signal.aborted) throw error;
    } finally {
      if (source && source !== model?.image) {
        source.width = 1;
        source.height = 1;
      }
    }
  }
  throw Error('No readable product photograph');
}

function pump() {
  while (active < MAX_LOADS && queue.length) {
    const entry = queue.shift();
    if (entry.status !== 'queued' || !entry.groups.size) continue;
    active++;
    entry.status = 'loading';
    const controller = new AbortController();
    entry.controller = controller;
    const timeout = setTimeout(() => controller.abort(), 11000);
    build(entry, controller.signal)
      .then((template) => {
        if (entries.get(entry.key) !== entry) {
          dispose(template);
          return;
        }
        entry.template = template;
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(timeout);
        active--;
        entry.controller = null;
        if (entries.get(entry.key) === entry) {
          entry.status = 'ready';
          entry.touched = ++sequence;
          entry.failedUntil = entry.template ? 0 : Date.now() + 45000;
          for (const group of entry.groups) {
            const instance = instances.get(group);
            if (instance)
              apply(
                group,
                entry.template || instance.stock,
                entry.template?.mode || 'silhouette',
                entry.template ? 'ready' : 'unavailable',
                instance.notify
              );
          }
          prune();
        }
        pump();
      });
  }
}

export function bottleProfile(wine) {
  return (
    wine?.userData?.profile ||
    (wine?.model?.mode === 'lathe' ? '실제 상품 사진에서 측정한 3D 병' : stockModel(wine?.kind).label)
  );
}

export function createBottle(wine, onReady) {
  const group = new THREE.Group(),
    stock = stockModel(wine.kind);
  const original = originalPhoto(wine);
  const urls = [...new Set([original, originalPhoto({ img: wine.img })].filter(Boolean))];
  group.name = wine.name || '';
  group.userData = {
    wineId: wine.id,
    sourceId: wine.id,
    length: LENGTH,
    originalPhoto: original,
  };
  const notify = typeof onReady === 'function' ? onReady : null;
  const instance = { stock, notify, entry: null };
  instances.set(group, instance);
  if (!urls.length && !wine.model && !preparedCutout(wine)) {
    apply(group, stock, 'silhouette', 'missing', null);
    return group;
  }
  const key = JSON.stringify([
    wine.id,
    urls,
    wine.model?.surface?.src || wine.model?.photo || '',
  ]);
  let entry = entries.get(key);
  if (!entry) {
    entry = { key, wine, urls, groups: new Set(), status: 'queued', template: null, touched: ++sequence };
    entries.set(key, entry);
    queue.push(entry);
  } else if (entry.status === 'ready' && entry.failedUntil && entry.failedUntil < Date.now()) {
    entry.status = 'queued';
    queue.push(entry);
  }
  entry.groups.add(group);
  entry.touched = ++sequence;
  instance.entry = entry;
  const mode = entry.status === 'ready' ? entry.template?.mode || 'silhouette' : 'loading';
  apply(
    group,
    entry.template || stock,
    mode,
    entry.template ? 'ready' : mode === 'silhouette' ? 'unavailable' : 'loading',
    null
  );
  pump();
  return group;
}

export function releaseBottle(group) {
  const instance = instances.get(group);
  if (!instance) return;
  instances.delete(group);
  group.clear();
  const entry = instance.entry;
  if (!entry) return;
  entry.groups.delete(group);
  entry.touched = ++sequence;
  if (!entry.groups.size && entry.status !== 'ready') {
    entries.delete(entry.key);
    const slot = queue.indexOf(entry);
    if (slot !== -1) queue.splice(slot, 1);
    entry.controller?.abort();
  }
  prune();
}

if (typeof window !== 'undefined')
  window.addEventListener('online', () => {
    for (const entry of entries.values()) {
      if (entry.status === 'ready' && entry.failedUntil && entry.groups.size) {
        entry.status = 'queued';
        entry.failedUntil = 0;
        queue.push(entry);
      }
    }
    pump();
  });
