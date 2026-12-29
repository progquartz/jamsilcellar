import { AwsClient } from './vendor/aws4fetch.mjs';
import { fetchWithTimeout, friendlyError, safeGet, safeSet } from './resilience.js?v=20261207c';
import {
  getCellarState,
  getWishlistState,
  mergeCellarStates,
  mergeWishlistStates,
  setCellarState,
  setWishlistState,
} from './insights.js?v=20261228b';

const MIGRATE_FLAG = 'cellarnote-migrated-to-files';
const TOMBSTONE_KEY = 'cellarnote-deleted-tombstones';
const TOMBSTONE_TTL_MS = 180 * 24 * 3600 * 1000;
const IS_LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

export function getDeletedMap() {
  try {
    const raw = safeGet(TOMBSTONE_KEY, '');
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const cutoff = Date.now() - TOMBSTONE_TTL_MS;
    const clean = {};
    for (const [id, iso] of Object.entries(parsed)) {
      const t = Date.parse(String(iso || ''));
      if (Number.isFinite(t) && t >= cutoff) clean[id] = String(iso);
    }
    return clean;
  } catch {
    return {};
  }
}

export function setDeletedMap(map) {
  const cutoff = Date.now() - TOMBSTONE_TTL_MS;
  const clean = {};
  for (const [id, iso] of Object.entries(map || {})) {
    const t = Date.parse(String(iso || ''));
    if (Number.isFinite(t) && t >= cutoff) clean[id] = String(iso);
  }
  safeSet(TOMBSTONE_KEY, JSON.stringify(clean));
  return clean;
}

export function recordDeletion(id, iso = new Date().toISOString()) {
  if (!id) return;
  const map = getDeletedMap();
  map[String(id)] = iso;
  setDeletedMap(map);
}

export function clearDeletion(id) {
  if (!id) return;
  const map = getDeletedMap();
  if (Object.prototype.hasOwnProperty.call(map, String(id))) {
    delete map[String(id)];
    setDeletedMap(map);
  }
}

let idbPromise = null;

function resetDb() {
  const prev = idbPromise;
  idbPromise = null;
  if (prev) {
    prev.then(db => {
      try { db?.close?.(); } catch {}
    }).catch(() => {});
  }
}

function getDb() {
  if (!idbPromise) {
    idbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('cellar-notes-v1', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('entries')) {
          req.result.createObjectStore('entries', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          if (idbPromise) idbPromise = null;
        };
        db.onversionchange = () => {
          try { db.close(); } catch {}
          idbPromise = null;
        };
        db.onerror = () => {};
        resolve(db);
      };
      req.onerror = () => {
        idbPromise = null;
        reject(req.error);
      };
      req.onblocked = () => {
        idbPromise = null;
        reject(new Error('IndexedDB 연결이 다른 탭에 의해 차단되었습니다.'));
      };
    });
  }
  return idbPromise;
}

// iOS Safari / WebKit often terminates idle IndexedDB connections when backgrounded
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => resetDb());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') resetDb();
  });
}

function isStaleIdbError(err) {
  const name = String(err?.name || '');
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    name === 'InvalidStateError' ||
    name === 'AbortError' ||
    name === 'UnknownError' ||
    msg.includes('closing') ||
    msg.includes('closed') ||
    msg.includes('connection')
  );
}

async function withIdb(run) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const db = await getDb();
      return await run(db);
    } catch (err) {
      lastErr = err;
      if (!isStaleIdbError(err) || attempt === 2) throw err;
      resetDb();
      await new Promise(r => setTimeout(r, 40 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function idbAll() {
  return withIdb(db => new Promise((resolve, reject) => {
    const tx = db.transaction('entries', 'readonly');
    const r = tx.objectStore('entries').getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  }));
}

async function idbSave(entry) {
  return withIdb(db => new Promise((resolve, reject) => {
    const tx = db.transaction('entries', 'readwrite');
    tx.objectStore('entries').put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  }));
}

async function idbRemove(id) {
  return withIdb(db => new Promise((resolve, reject) => {
    const tx = db.transaction('entries', 'readwrite');
    tx.objectStore('entries').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  }));
}

async function fileSave(entry) {
  const res = await fetchWithTimeout('/__entries/' + encodeURIComponent(entry.id), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry),
  }, { timeoutMs: 12000, retries: 1 });
  if (!res.ok) throw Error('로컬 파일 저장 실패 (' + res.status + ')');
}

async function fileRemove(id) {
  const res = await fetchWithTimeout('/__entries/' + encodeURIComponent(id), { method: 'DELETE' }, { timeoutMs: 12000, retries: 1 });
  if (!res.ok) throw Error('로컬 파일 삭제 실패 (' + res.status + ')');
}

let storageModePromise = null;
function detectStorageMode() {
  if (!storageModePromise) {
    storageModePromise = (async () => {
      if (!IS_LOCAL) return false;
      try {
        const res = await fetchWithTimeout('/__entries', { cache: 'no-store' }, { timeoutMs: 3500 });
        if (!res.ok) return false;
        const data = await res.json();
        if (data?.storage !== 'file' || !Array.isArray(data.entries)) return false;

        if (!safeGet(MIGRATE_FLAG)) {
          try {
            const existingIds = new Set(data.entries.map(x => x.id));
            const legacy = await idbAll();
            for (const item of legacy) {
              if (item?.id && !existingIds.has(item.id)) {
                await fileSave(item);
              }
            }
            safeSet(MIGRATE_FLAG, '1');
          } catch {
            // Keep running even if IndexedDB is unavailable
          }
        }
        return true;
      } catch {
        return false;
      }
    })();
  }
  return storageModePromise;
}

export async function all() {
  if (await detectStorageMode()) {
    const res = await fetchWithTimeout('/__entries', { cache: 'no-store' }, { timeoutMs: 10000, retries: 1 });
    if (!res.ok) throw Error('로컬 시음 기록 조회 실패 (' + res.status + ')');
    const data = await res.json();
    return Array.isArray(data.entries) ? data.entries : [];
  }
  return idbAll();
}

export async function save(entry) {
  if (entry?.id) clearDeletion(entry.id);
  if (await detectStorageMode()) {
    await fileSave(entry);
    return;
  }
  try {
    await idbSave(entry);
  } catch (err) {
    if (err?.name === 'QuotaExceededError') throw err;
    throw new Error(friendlyError(err));
  }
}

export async function remove(id, { trackDeletion = true } = {}) {
  if (trackDeletion && id) recordDeletion(id);
  if (await detectStorageMode()) {
    await fileRemove(id);
    return;
  }
  await idbRemove(id);
}

export async function exportBackupPayload() {
  const entries = await all();
  return {
    app: 'CellarNote',
    version: 3,
    exportedAt: new Date().toISOString(),
    entries,
    deleted: getDeletedMap(),
    wishlist: getWishlistState(),
    cellar: getCellarState(),
  };
}

export async function importBackupPayload(payload) {
  const incoming = Array.isArray(payload) ? payload : Array.isArray(payload?.entries) ? payload.entries : null;
  if (!incoming) throw new Error('올바른 CellarNote 백업 파일(.json) 형식이 아닙니다.');
  if (payload?.wishlist && typeof payload.wishlist === 'object') {
    setWishlistState(mergeWishlistStates(getWishlistState(), payload.wishlist));
  }
  if (payload?.cellar && typeof payload.cellar === 'object') {
    setCellarState(mergeCellarStates(getCellarState(), payload.cellar));
  }
  const localMap = new Map((await all()).map(x => [String(x.id), x]));
  let added = 0;
  let updated = 0;
  let skipped = 0;
  for (const entry of incoming) {
    if (!entry || typeof entry !== 'object' || !entry.id || typeof entry.wine !== 'string' || typeof entry.date !== 'string') {
      skipped++;
      continue;
    }
    const existing = localMap.get(String(entry.id));
    const incTime = Date.parse(entry.updatedAt || entry.date || '') || 0;
    const locTime = Date.parse(existing?.updatedAt || existing?.date || '') || 0;
    if (!existing) {
      await save(entry);
      localMap.set(String(entry.id), entry);
      added++;
    } else if (incTime > locTime) {
      await save(entry);
      localMap.set(String(entry.id), entry);
      updated++;
    } else {
      skipped++;
    }
  }
  return { added, updated, skipped, total: localMap.size };
}

export async function syncEntries(config, progress) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw Error('현재 오프라인 상태입니다. 인터넷 연결 후 다시 시도해 주세요.');
  }
  const { endpoint, bucket, region, prefix, accessKeyId, secretAccessKey, sessionToken } = config;
  const base = new URL(endpoint);
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) throw Error('HTTPS 엔드포인트 주소를 확인하세요.');
  if (!/^[a-z0-9][a-z0-9.-]+$/.test(bucket) || !/^[-a-zA-Z0-9_/]+$/.test(prefix)) throw Error('버킷 또는 폴더 이름을 확인하세요.');
  const folder = prefix.replace(/^\/+|\/+$/g, '') + '/entries/';
  const root = base.href.replace(/\/$/, '') + '/' + bucket + '/';
  const client = new AwsClient({ accessKeyId, secretAccessKey, sessionToken: sessionToken || undefined, region, service: 's3' });
  async function request(url, opts) {
    const res = await fetchWithTimeout(url, opts, {
      timeoutMs: 20000,
      retries: 1,
      requireOnline: true,
      fetcher: (u, o) => client.fetch(u, o),
    });
    if (!res.ok) throw Error('S3 응답 ' + res.status + ' · 주소, 권한, CORS 설정을 확인하세요.');
    return res;
  }
  const local = new Map((await all()).map(x => [x.id, x]));
  const keys = new Set(); let token = '';
  do {
    const url = new URL(root); url.searchParams.set('list-type', '2'); url.searchParams.set('prefix', folder); if (token) url.searchParams.set('continuation-token', token);
    const xml = new DOMParser().parseFromString(await (await request(url)).text(), 'application/xml');
    if (xml.querySelector('parsererror') || !xml.querySelector('ListBucketResult')) throw Error('S3 목록 응답을 읽을 수 없습니다.');
    for (const el of xml.querySelectorAll('Contents > Key')) { const key = el.textContent; if (key.startsWith(folder) && /^[a-f0-9-]{36}\.json$/.test(key.slice(folder.length))) keys.add(key.slice(folder.length, -5)); }
    token = xml.querySelector('NextContinuationToken')?.textContent || '';
  } while (token);
  let pulled = 0, pushed = 0;
  for (const id of keys) { if (local.has(id)) continue; const entry = await (await request(root + folder + id + '.json')).json(); if (entry.id !== id || typeof entry.wine !== 'string' || typeof entry.date !== 'string' || !entry.wine) throw Error('시음 기록 형식을 확인하세요.'); await save(entry); pulled++; progress('받은 기록 ' + pulled + '건'); }
  for (const [id, entry] of local) { if (keys.has(id)) continue; await request(root + folder + id + '.json', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) }); pushed++; progress('보낸 기록 ' + pushed + '건'); }
  return '동기화 완료 · 받은 기록 ' + pulled + '건 / 보낸 기록 ' + pushed + '건';
}
