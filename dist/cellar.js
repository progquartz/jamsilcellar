import { GalleryLayout } from './gallery-layout.js';
import { all as readNotes, remove as deleteNote } from './storage.js';
import { makePreferences, value, recommendation } from './wine-ranking.js';
import { loadCellarCatalog } from './cellar-catalog.js';
import { preparedCutout } from './bottle-photos.js';
import { renderSavedNote } from './tasting-sheet.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage'),
  aisle = $('aisle'),
  gallery = $('gallery');
const layout = new GalleryLayout();
const slotsById = new Map();
const stockNames = { in: '재고 있음', out: '품절', unknown: '재고 미확인' };
const fields = {
  source: 'source',
  search: 'cellar-search',
  kind: 'kind',
  stock: 'stock',
  budget: 'budget',
  sort: 'sort',
};
const fieldDefaults = { source: 'jamsil', search: '', kind: '', budget: '', stock: 'in', sort: 'recommend' };
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('cellarnote-entries') : null;
const priceFormatter = new Intl.NumberFormat('ko-KR');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const priceText = (w) => (w.price > 0 ? priceFormatter.format(w.price) + '원' : '가격 미확인');
const ratingText = (w) => (w.rating > 0 ? Number(w.rating).toFixed(1) : '—');
const dayFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});
function day(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(+d) ? '' : dayFormat.format(d);
}

let wines = [],
  byId = new Map(),
  results = [],
  notes = [],
  prefs = new Map(),
  visible = [];
let endOffset = 0,
  cursor = 0,
  target = 0,
  cameraFrame = 0,
  lastFrame = 0,
  routeTimer,
  wheelTimer,
  wheelOrigin,
  focusAfterMove = false,
  drag,
  ignoreClick = 0;
let active = null,
  ready = false,
  scene = null,
  storageMessage = '',
  fallback = false;

function element(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}
function createButton(text, cls, fn) {
  const node = element('button', cls, text);
  node.type = 'button';
  node.addEventListener('click', fn);
  return node;
}
function ratingAccessible(w) {
  return w.rating > 0 ? '비비노 ' + ratingText(w) + '점' : '평점 미확인';
}
function showPoster(host, wine) {
  if (host.dataset.wine === wine.id) return;
  host.dataset.wine = wine.id;
  host.classList.add('unpictured');
  host.replaceChildren();
  const portrait = preparedCutout(wine) || wine.photo;
  if (!portrait) return;
  const picture = element('img');
  picture.alt = '';
  picture.draggable = false;
  picture.onload = () => {
    if (host.firstChild === picture) host.classList.remove('unpictured');
  };
  picture.onerror = () => {
    if (wine.photo && picture.getAttribute('src') !== wine.photo) picture.src = wine.photo;
    else picture.remove();
  };
  host.append(picture);
  picture.src = portrait;
}
function makeHit(wine) {
  const hit = element('button', 'bottle-hit');
  hit.type = 'button';
  hit.dataset.wine = wine.id;
  const figures = element('span', 'bottle-figures');
  const rating = element('span', 'bottle-figure');
  rating.append(element('i', '', '★'), document.createTextNode(ratingText(wine)));
  rating.title = ratingAccessible(wine);
  const price = element('span', 'bottle-price');
  if (wine.price > 0)
    price.append(element('small', '', '₩'), document.createTextNode(priceFormatter.format(wine.price)));
  else price.textContent = '가격 미확인';
  price.title = wine.priceScope || '';
  figures.append(rating, price);
  const image = element('span', 'bottle-fallback');
  image.setAttribute('aria-hidden', 'true');
  const caption = element('span', 'bottle-caption');
  const name = element('span', 'bottle-name', wine.name);
  const score = value(wine);
  const valueLabel = score === null ? '가성비 미산정' : '가성비 지수 ' + score;
  const index = element('span', 'bottle-value', score === null ? valueLabel : '가성비 지수 ');
  if (score !== null) index.append(element('b', '', String(score)));
  caption.append(name, figures, index);
  hit.append(image, caption);
  aisle.append(hit);
  return { hit, caption, image, valueLabel };
}
function pixel(value) {
  return Math.round(value * 100) / 100 + 'px';
}
function drawSlots() {
  visible = layout.slots(results, cursor);
  const keep = new Set(),
    center = Math.round(cursor),
    recommend = $('sort').value === 'recommend';
  const sideSize = layout.mobile ? 14 : clamp(layout.width * 0.0115, 15, 18);
  const centerSize = layout.mobile ? 21 : clamp(layout.width * 0.02, 23, 32);
  for (const slot of visible) {
    const { wine, cap, bottom, width, strength, xScreen } = slot;
    keep.add(wine.id);
    let item = slotsById.get(wine.id);
    if (!item) {
      item = makeHit(wine);
      slotsById.set(wine.id, item);
    }
    const { hit, caption, image, valueLabel } = item;
    const selected = slot.logical === center;
    const top = cap.y - 5,
      left = xScreen - width / 2;
    const labelTop = bottom.y + (layout.mobile ? 12 : 17);
    const labelWidth = width * ((layout.mobile ? 0.8 : 0.77) + strength * (layout.mobile ? 0.6 : 0.43));
    const inset = labelWidth / 2 + 5;
    const captionX = layout.mobile ? clamp(xScreen, inset, layout.width - inset) : xScreen;
    const edgeDistance = Math.min(xScreen, layout.width - xScreen);
    hit.dataset.position = String(slot.logical);
    hit.classList.toggle('is-featured', selected);
    hit.tabIndex = selected ? 0 : -1;
    if (selected) hit.setAttribute('aria-current', 'true');
    else hit.removeAttribute('aria-current');
    const rank = recommend ? '추천 ' + (slot.logical + 1) + '위, ' : '';
    const action = selected ? '상세 열기' : '가운데로 보기';
    hit.setAttribute(
      'aria-label',
      rank +
        wine.name +
        ', ' +
        (selected ? ratingAccessible(wine) + ', ' + priceText(wine) : valueLabel) +
        ', ' +
        action
    );
    hit.title = wine.name + ' · ' + action;
    hit.style.transform = 'translate3d(' + pixel(left) + ',' + pixel(top) + ',0)';
    hit.style.width = pixel(width);
    hit.style.height = pixel(labelTop - top + (selected ? 91 : 65));
    hit.style.zIndex = String(100 - Math.round(10 * Math.abs(slot.logical - cursor)));
    hit.style.setProperty('--name-size', pixel(sideSize + (centerSize - sideSize) * strength));
    caption.style.left = pixel(captionX - left);
    caption.style.top = pixel(labelTop - top);
    caption.style.width = pixel(labelWidth);
    caption.style.opacity = String(
      clamp(
        layout.mobile ? edgeDistance / (width * 0.25) : (edgeDistance - width * 0.16) / (width * 0.32),
        0,
        1
      )
    );
    if (fallback) {
      showPoster(image, wine);
      image.style.width = pixel(slot.pixels * (wine.model?.ratio || 0.3));
      image.style.height = pixel(slot.pixels);
      image.style.top = pixel((cap.y + bottom.y - slot.pixels) / 2 - top);
      image.style.transform = 'translateX(-50%) rotate(' + -slot.tilt + 'rad)';
    }
  }
  for (const [id, item] of slotsById) {
    if (!keep.has(id)) {
      item.hit.remove();
      slotsById.delete(id);
    }
  }
  $('prev').disabled = target <= 0.001;
  $('next').disabled = target >= endOffset - 0.001;
  const rail = $('rail-position'),
    first = results[center];
  rail.disabled = !endOffset;
  rail.max = String(endOffset || 1);
  rail.value = String(center);
  rail.setAttribute('aria-valuetext', first ? center + 1 + '번째, ' + first.name : '검색 결과 없음');
  const ordinal = $('current-position');
  ordinal.hidden = !first;
  ordinal.textContent = (recommend ? '추천 ' : '') + (center + 1) + (recommend ? '위' : '번째') + ' / ';
  $('guide').hidden = !results.length;
  scene?.place(visible, cursor, endOffset ? (2 * cursor) / endOffset - 1 : 0);
}
function updateBounds() {
  endOffset = Math.max(0, results.length - 1);
  cursor = clamp(cursor, 0, endOffset);
  target = clamp(target, 0, endOffset);
}
function size() {
  const width = stage.clientWidth,
    height = stage.clientHeight;
  if (!width || !height) return;
  layout.resize(width, height, matchMedia('(max-width:650px)').matches);
  scene?.resize();
  updateBounds();
  drawSlots();
}
function writeRoute() {
  if (!ready) return;
  const url = new URL(location.href);
  url.searchParams.delete('col');
  for (const [key, id] of Object.entries(fields)) {
    const v = $(id).value;
    if (v !== fieldDefaults[key]) url.searchParams.set(key, v);
    else url.searchParams.delete(key);
  }
  const at = Math.round(cursor);
  if (at) url.searchParams.set('at', String(at));
  else url.searchParams.delete('at');
  if (active) url.searchParams.set('wine', active.id);
  else url.searchParams.delete('wine');
  if (url.href !== location.href) history.replaceState(history.state, '', url);
}
function savePosition() {
  clearTimeout(routeTimer);
  routeTimer = setTimeout(writeRoute, 120);
}
function finishMovement() {
  if (drag?.moved || wheelTimer) return;
  savePosition();
  if (focusAfterMove) {
    slotsById.get(results[Math.round(cursor)]?.id)?.hit.focus({ preventScroll: true });
    focusAfterMove = false;
  }
}
function animate(time) {
  cameraFrame = 0;
  const dt = Math.min(60, time - (lastFrame || time - 16));
  lastFrame = time;
  const diff = target - cursor;
  if (reduced.matches || Math.abs(diff) < 0.001) cursor = target;
  else cursor += diff * (1 - Math.exp(-dt / 85));
  drawSlots();
  if (cursor !== target) cameraFrame = requestAnimationFrame(animate);
  else {
    lastFrame = 0;
    finishMovement();
  }
}
function move(to, immediate = false) {
  if (active || !endOffset) return;
  target = clamp(to, 0, endOffset);
  if (!immediate && Math.abs(target - cursor) > 6) cursor = target - Math.sign(target - cursor) * 0.8;
  if (immediate || reduced.matches) {
    cancelAnimationFrame(cameraFrame);
    cameraFrame = 0;
    lastFrame = 0;
    cursor = target;
    drawSlots();
    finishMovement();
  } else if (!cameraFrame) cameraFrame = requestAnimationFrame(animate);
}
function stopMovement() {
  clearTimeout(wheelTimer);
  wheelTimer = undefined;
  wheelOrigin = undefined;
  clearTimeout(routeTimer);
  focusAfterMove = false;
  cancelAnimationFrame(cameraFrame);
  cameraFrame = 0;
  lastFrame = 0;
  target = cursor;
}
function centerOn(index, focus = false) {
  clearTimeout(wheelTimer);
  wheelTimer = undefined;
  wheelOrigin = undefined;
  focusAfterMove = focus;
  move(Math.round(index));
}
function fallbackMode() {
  fallback = true;
  scene = null;
  gallery.classList.add('no-webgl');
  $('gallery-canvas').hidden = true;
  if (active) {
    showPoster($('selected-photo'), active);
    $('selected-photo').hidden = false;
  }
  drawSlots();
}
function applyFilters() {
  const q = $('cellar-search').value.trim().toLocaleLowerCase('ko-KR');
  const source = $('source').value;
  const kind = $('kind').value,
    stock = $('stock').value,
    cap = Number($('budget').value),
    sort = $('sort').value;
  results = wines.filter(
    (w) =>
      w.source === source &&
      (!kind || w.kind === kind) &&
      (stock === 'all' || w.stock === stock) &&
      (!cap || (w.price > 0 && w.price <= cap)) &&
      (!q ||
        [w.name, w.en, w.producer, w.grapes, w.region, w.country]
          .filter(Boolean)
          .join(' ')
          .toLocaleLowerCase('ko-KR')
          .includes(q))
  );
  const comparators = {
    price: (a, b) => (a.price || Infinity) - (b.price || Infinity),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0),
    value: (a, b) => (value(b) ?? -999) - (value(a) ?? -999),
  };
  if (sort === 'recommend') {
    const scores = new Map(results.map((w) => [w.id, recommendation(w, prefs)]));
    results.sort((a, b) => scores.get(b.id) - scores.get(a.id));
  } else if (comparators[sort]) results.sort(comparators[sort]);
  if (active) {
    const index = results.findIndex((w) => w.id === active.id);
    if (index >= 0) cursor = target = index;
  }
  const count = Number(Boolean(kind)) + Number(stock !== fieldDefaults.stock) + Number(Boolean(cap));
  $('filter-count').textContent = count ? String(count) : '';
  $('empty').hidden = !!results.length;
  $('cellar-total').textContent = priceFormatter.format(results.length);
  $('reset-filter').hidden = !count && sort === fieldDefaults.sort && !$('cellar-search').value;
  updateBounds();
  drawSlots();
}
function setKinds() {
  const kind = $('kind'),
    current = kind.value;
  const options = [
    ...new Set(
      wines
        .filter((w) => w.source === $('source').value)
        .map((w) => w.kind)
        .filter(Boolean)
    ),
  ].sort();
  kind.replaceChildren(new Option('전체 종류', ''), ...options.map((item) => new Option(item, item)));
  if (options.includes(current)) kind.value = current;
}
function resetFields() {
  for (const [key, id] of Object.entries(fields)) if (key !== 'source') $(id).value = fieldDefaults[key];
}
function filtersChanged() {
  closeWine(false);
  stopMovement();
  cursor = target = 0;
  applyFilters();
  writeRoute();
  $('feedback').textContent = results.length + '종';
}
async function syncNotes() {
  try {
    notes = await readNotes();
    storageMessage = '';
  } catch {
    storageMessage = '이 브라우저의 시음 기록 저장 공간을 열 수 없습니다.';
  }
  prefs = makePreferences(notes, byId);
  $('note-count').textContent = String(notes.length);
  $('note-count').hidden = !notes.length;
}
function records(wine) {
  return notes
    .filter((n) => !wine || n.wine === wine.id)
    .sort(
      (a, b) =>
        String(b.date).localeCompare(String(a.date)) || String(b.updatedAt).localeCompare(String(a.updatedAt))
    );
}
function savedList(entries) {
  const list = element('div', 'ts-saved-list');
  list.innerHTML = entries.map(renderSavedNote).join('');
  return list;
}
function tastingUrl(wine, note) {
  const url = new URL('tasting.html', location.href);
  url.searchParams.set('wine', wine.id);
  if (note) url.searchParams.set('edit', note.id);
  const back = new URLSearchParams(location.search);
  back.delete('journal');
  back.set('wine', wine.id);
  url.searchParams.set('back', back.toString());
  return url.href;
}
function sourceLine(label, details, url) {
  const line = element('p');
  line.append(document.createTextNode(label + ' · ' + details));
  if (url) {
    const link = element('a', '', '출처 보기');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    line.append(' ', link);
  }
  return line;
}
function showPhoto(wine) {
  const img = $('original-photo');
  img.hidden = false;
  $('photo-error').hidden = true;
  img.onerror = () => {
    img.hidden = true;
    $('photo-error').hidden = false;
  };
  img.src = wine.photo || wine.img;
  img.alt = wine.name + ' 원본 상품 사진';
  $('photo-title').textContent = wine.name;
  $('photo-dialog').showModal();
}
function renderDetail(wine) {
  const head = $('detail-summary'),
    body = $('detail-body');
  const title = element('h2', '', wine.name);
  title.id = 'wine-title';
  const metrics = element('div', 'detail-figures');
  metrics.append(element('strong', '', '★ ' + ratingText(wine)), element('small', '', priceText(wine)));
  const cta = element('a', 'taste-action', '평가하기');
  cta.id = 'evaluate';
  cta.href = tastingUrl(wine);
  const actions = element('div', 'detail-actions');
  actions.append(cta);
  if (wine.photo) actions.append(createButton('원본 사진', 'photo-open', () => showPhoto(wine)));
  else actions.append(element('span', 'photo-status', '사진 미등록'));
  head.replaceChildren(
    element(
      'p',
      'product-origin',
      [
        wine.kind,
        wine.country,
        $('sort').value === 'recommend' && results.includes(wine)
          ? '추천 ' + (results.indexOf(wine) + 1) + '위'
          : '',
      ]
        .filter(Boolean)
        .join(' · ')
    ),
    title
  );
  if (wine.en) head.append(element('p', 'product-en', wine.en));
  head.append(metrics, actions);
  body.replaceChildren();
  if (wine.notes) {
    const note = element('section', 'product-notes');
    note.append(element('h3', '', '테이스팅 노트'), element('p', '', wine.notes));
    body.append(note);
  }
  const info = element('section', 'fact-section'),
    facts = element('dl', 'wine-facts');
  const pairs = [
    ['생산자', wine.producer],
    ['품종', wine.grapes],
    ['생산지', [wine.country, wine.region?.replaceAll(' > ', ' · ')].filter(Boolean).join(' · ')],
    ['빈티지', wine.vintage || '미표기'],
    ['알코올', wine.alc],
    ['용량', wine.volume],
    [
      (wine.stockScope || '재고') + ' 재고',
      (stockNames[wine.stock] || stockNames.unknown) +
        (Number.isFinite(wine.quantity) ? ' · ' + priceFormatter.format(wine.quantity) + '병' : ''),
    ],
    ['가성비 · 취향 추천', [value(wine) ?? '—', Math.round(recommendation(wine, prefs))].join(' · ')],
  ];
  for (const [key, val] of pairs) {
    if (!val) continue;
    const pair = element('div');
    pair.append(element('dt', '', key), element('dd', '', val));
    facts.append(pair);
  }
  info.append(element('h3', '', '와인 정보'), facts);
  body.append(info);
  const sources = element('details', 'sources');
  sources.append(element('summary', '', '가격·평점 기준과 출처'));
  if (wine.price > 0)
    sources.append(
      sourceLine(
        '가격',
        [wine.priceSource, wine.priceScope, day(wine.priceCheckedAt)].filter(Boolean).join(' · '),
        wine.priceUrl
      )
    );
  if (wine.rating > 0)
    sources.append(
      sourceLine(
        '비비노 평점',
        [
          ratingText(wine) + ' / 5',
          wine.ratingCount ? priceFormatter.format(wine.ratingCount) + '건' : '',
          wine.ratingSource,
          wine.ratingScope,
          wine.ratingDate ? '평점 기준 ' + day(wine.ratingDate) : '',
          wine.ratingCheckedAt ? '확인 ' + day(wine.ratingCheckedAt) : '',
        ]
          .filter(Boolean)
          .join(' · '),
        wine.ratingUrl
      )
    );
  if (wine.stockSource)
    sources.append(
      sourceLine(
        '재고',
        [wine.stockScope, wine.stockSource, day(wine.stockCheckedAt)].filter(Boolean).join(' · '),
        wine.stockUrl
      )
    );
  if (wine.descriptionSource)
    sources.append(sourceLine('상품 소개', wine.descriptionSource, wine.descriptionUrl));
  if (wine.photoSource) sources.append(sourceLine('원본 사진', wine.photoSource, wine.photoSourceUrl));
  sources.append(
    element(
      'p',
      '',
      '가성비 100을 기준으로 가격대별 기대 평점과 비비노 평점을 비교합니다. 추천순에는 내가 기록한 종류·생산국·품종의 선호도가 반영됩니다.'
    )
  );
  body.append(sources);
  const entries = records(wine);
  if (entries.length) {
    const section = element('section', 'previous-notes');
    section.append(element('h3', '', '내 시음 기록 ' + entries.length + '건'), savedList(entries));
    body.append(section);
  }
}
function openWine(wine, push = true) {
  if (!wine) return;
  setFiltersExpanded(false);
  stopMovement();
  let idx = results.findIndex((w) => w.id === wine.id);
  if (idx < 0) {
    resetFields();
    $('source').value = wine.source;
    setKinds();
    if (wine.stock !== fieldDefaults.stock) $('stock').value = 'all';
    cursor = target = 0;
    applyFilters();
    idx = results.findIndex((w) => w.id === wine.id);
  }
  cursor = target = clamp(idx, 0, endOffset);
  drawSlots();
  if (push && ready && !active) {
    writeRoute();
    const url = new URL(location.href);
    url.searchParams.set('wine', wine.id);
    history.pushState({ cellarDetail: true }, '', url);
  }
  active = wine;
  gallery.classList.add('examining');
  aisle.inert = true;
  $('return-bottle').hidden = false;
  $('details').hidden = false;
  $('navigation').hidden = true;
  if (fallback) {
    showPoster($('selected-photo'), wine);
    $('selected-photo').hidden = false;
  }
  size();
  scene?.select(wine.id);
  renderDetail(wine);
  $('details').scrollTop = 0;
  writeRoute();
  if (push) $('return-bottle').focus({ preventScroll: true });
  $('feedback').textContent = wine.name + ' 상세';
}
function closeWine(viaHistory = true) {
  if (!active) return;
  if (viaHistory && history.state?.cellarDetail) {
    history.back();
    return;
  }
  const old = active;
  active = null;
  scene?.select(null);
  gallery.classList.remove('examining');
  $('selected-photo').hidden = true;
  $('return-bottle').hidden = true;
  $('details').hidden = true;
  $('navigation').hidden = false;
  aisle.inert = false;
  if (ready && history.state?.cellarDetail) history.replaceState(null, '', location.href);
  size();
  writeRoute();
  if (viaHistory) slotsById.get(old.id)?.hit.focus({ preventScroll: true });
}
function showJournal() {
  const host = $('journal-content');
  host.replaceChildren();
  if (storageMessage) host.append(element('p', '', storageMessage));
  const entries = records();
  if (!entries.length) host.append(element('p', '', '와인을 꺼내 평가하면 여기에 시음 기록이 쌓입니다.'));
  for (const entry of entries) {
    const wine = byId.get(entry.wine);
    if (!wine) continue;
    const section = element('section', 'journal-item'),
      btn = createButton(wine.name, '', () => {
        $('journal').close();
        openWine(wine);
      });
    section.append(btn, savedList([entry]));
    host.append(section);
  }
  if (!$('journal').open) $('journal').showModal();
}
async function noteActions(event) {
  const edit = event.target.closest('[data-edit-note]'),
    del = event.target.closest('[data-delete-note]');
  if (!edit && !del) return;
  const entry = notes.find((n) => n.id === (edit?.dataset.editNote || del?.dataset.deleteNote)),
    wine = entry && byId.get(entry.wine);
  if (!wine) return;
  if (edit) {
    location.assign(tastingUrl(wine, entry));
    return;
  }
  if (!confirm('이 시음 기록을 삭제할까요?')) return;
  try {
    await deleteNote(entry.id);
    await syncNotes();
    channel?.postMessage('changed');
    if ($('journal').open) showJournal();
    if ($('sort').value === 'recommend') applyFilters();
    if (active) renderDetail(active);
  } catch (err) {
    alert('삭제 실패 · ' + err.message);
  }
}
function restoreFilters(route) {
  $('source').value = route.get('source') === 'official' ? 'official' : 'jamsil';
  setKinds();
  for (const [key, id] of Object.entries(fields)) {
    if (key === 'source') continue;
    $(id).value = route.has(key) ? route.get(key) : fieldDefaults[key];
    if (key === 'stock' && route.get(key) === '') $(id).value = 'all';
    if ($(id).selectedIndex === -1) $(id).selectedIndex = 0;
  }
}
function restore(route) {
  const was = active;
  ready = false;
  closeWine(false);
  stopMovement();
  restoreFilters(route);
  applyFilters();
  const requested = Number(route.get('at') || route.get('col') || 0);
  cursor = target =
    results.length && Number.isFinite(requested) ? clamp(Math.round(requested), 0, endOffset) : 0;
  drawSlots();
  const wine = byId.get(route.get('wine'));
  if (wine) openWine(wine, false);
  else if (was) slotsById.get(was.id)?.hit.focus({ preventScroll: true });
  if (route.has('journal')) showJournal();
  ready = true;
  writeRoute();
}
async function onNotesChanged() {
  if (!ready) return;
  await syncNotes();
  if ($('sort').value === 'recommend') applyFilters();
  if (active) renderDetail(active);
  if ($('journal').open) showJournal();
}
aisle.addEventListener('click', (e) => {
  const hit = e.target.closest('.bottle-hit');
  if (!hit || (e.detail && performance.now() <= ignoreClick)) return;
  const index = Number(hit.dataset.position);
  if (Math.abs(index - cursor) > 0.02 || index !== Math.round(target)) centerOn(index, true);
  else openWine(byId.get(hit.dataset.wine));
});
aisle.addEventListener(
  'wheel',
  (e) => {
    if (active || !endOffset || e.ctrlKey) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!delta || (delta < 0 && target <= 0) || (delta > 0 && target >= endOffset)) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? layout.width : 1;
    const stride = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? layout.stride : Math.min(layout.stride, 155);
    if (wheelOrigin === undefined) wheelOrigin = Math.round(target);
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      const travel = target - wheelOrigin;
      const snap = Math.round(target);
      centerOn(snap === wheelOrigin && Math.abs(travel) >= 0.2 ? snap + Math.sign(travel) : snap);
    }, 150);
    move(target + (delta * unit) / stride);
  },
  { passive: false }
);
aisle.addEventListener('pointerdown', (e) => {
  if (active || !endOffset || e.button !== 0 || !e.isPrimary) return;
  drag = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    origin: cursor,
    lastX: e.clientX,
    time: e.timeStamp,
    velocity: 0,
    moved: false,
  };
});
aisle.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (!drag.moved) {
    if (Math.abs(dx) < 6) return;
    if (Math.abs(dx) < Math.abs(dy)) {
      if (Math.abs(dy) > 11) drag = null;
      return;
    }
    stopMovement();
    drag.origin = cursor;
    drag.moved = true;
    aisle.setPointerCapture(e.pointerId);
    aisle.classList.add('dragging');
  }
  e.preventDefault();
  const dt = Math.max(10, e.timeStamp - drag.time);
  drag.velocity = 0.5 * drag.velocity + (0.5 * (drag.lastX - e.clientX)) / layout.stride / dt;
  drag.lastX = e.clientX;
  drag.time = e.timeStamp;
  move(drag.origin - dx / layout.stride, true);
});
function release(e) {
  if (!drag || drag.id !== e.pointerId) return;
  const gesture = drag;
  drag = null;
  if (gesture.moved) {
    ignoreClick = performance.now() + 350;
    aisle.classList.remove('dragging');
    const glide =
      e.type === 'pointercancel' || e.timeStamp - gesture.time > 110
        ? 0
        : clamp(gesture.velocity * 125, -1.5, 1.5);
    centerOn(cursor + glide);
  }
}
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
$('prev').onclick = () => centerOn(Math.round(target) - 1);
$('next').onclick = () => centerOn(Math.round(target) + 1);
$('rail-position').oninput = (event) => centerOn(Number(event.target.value));
$('rail-position').onkeydown = (event) => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  centerOn(Math.round(target) + (event.key === 'ArrowRight' ? 1 : -1));
};
$('return-bottle').onclick = () => closeWine(true);
function setFiltersExpanded(expanded) {
  $('filter-tray').classList.toggle('expanded', expanded);
  $('filter-toggle').setAttribute('aria-expanded', String(expanded));
}
$('filter-toggle').onclick = () => {
  setFiltersExpanded($('filter-toggle').getAttribute('aria-expanded') !== 'true');
};
document.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('#filter-toggle, #filter-tray')) setFiltersExpanded(false);
});
$('source').onchange = () => {
  setKinds();
  filtersChanged();
};
$('cellar-search').oninput = filtersChanged;
for (const k of ['kind', 'stock', 'budget', 'sort']) $(k).onchange = filtersChanged;
$('reset-filter').onclick = $('empty-reset').onclick = () => {
  resetFields();
  filtersChanged();
};
$('journal-open').onclick = showJournal;
$('journal-close').onclick = () => $('journal').close();
$('journal').addEventListener('close', () => {
  const url = new URL(location.href);
  if (url.searchParams.has('journal')) {
    url.searchParams.delete('journal');
    history.replaceState(history.state, '', url);
  }
});
$('photo-close').onclick = () => $('photo-dialog').close();
$('photo-dialog').addEventListener('close', () => {
  const img = $('original-photo');
  img.onerror = null;
  img.removeAttribute('src');
});
$('journal-content').onclick = $('detail-body').onclick = noteActions;
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || document.querySelector('dialog[open]'))
    return;
  if (e.key === 'Escape' && $('filter-tray').classList.contains('expanded')) {
    setFiltersExpanded(false);
    $('filter-toggle').focus();
    return;
  }
  if (active && e.key === 'Escape') {
    e.preventDefault();
    closeWine(true);
    return;
  }
  if (active || e.target.closest('input,textarea,select,[contenteditable]')) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    centerOn(Math.round(target) + (e.key === 'ArrowRight' ? 1 : -1), aisle.contains(e.target));
  }
});
stage.addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerType !== 'mouse' || drag?.moved) return;
    const r = stage.getBoundingClientRect();
    scene?.aim((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height);
  },
  { passive: true }
);
stage.addEventListener('pointerleave', () => {
  scene?.aim(0, 0);
});
new ResizeObserver(size).observe(stage);
window.addEventListener('popstate', () => {
  if (ready) restore(new URLSearchParams(location.search));
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) onNotesChanged();
});
channel?.addEventListener('message', onNotesChanged);

try {
  wines = await loadCellarCatalog();
  byId = new Map(wines.map((w) => [w.id, w]));
  await syncNotes();
  size();
  try {
    const { createCellarScene } = await import('./cellar-scene.js');
    scene = createCellarScene($('gallery-canvas'), layout, fallbackMode);
    scene.resize();
  } catch {
    fallbackMode();
  }
  restore(new URLSearchParams(location.search));
  $('loading').hidden = true;
} catch (error) {
  $('loading').hidden = true;
  $('problem').hidden = false;
  $('problem').textContent = error.message;
}

if (location.protocol === 'https:' && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(() => {});
