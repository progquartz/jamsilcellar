import { AwsClient } from './vendor/aws4fetch.mjs';

const MIGRATE_FLAG = 'cellarnote-migrated-to-files';
const IS_LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

let idbPromise = null;
function getDb() {
  if (!idbPromise) {
    idbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('cellar-notes-v1', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('entries', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return idbPromise;
}

async function idbAll() {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const r = db.transaction('entries').objectStore('entries').getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function idbSave(entry) {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('entries', 'readwrite');
    tx.objectStore('entries').put(entry);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

async function idbRemove(id) {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('entries', 'readwrite');
    tx.objectStore('entries').delete(id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

async function fileSave(entry) {
  const res = await fetch('/__entries/' + encodeURIComponent(entry.id), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry),
  });
  if (!res.ok) throw Error('로컬 파일 저장 실패 (' + res.status + ')');
}

async function fileRemove(id) {
  const res = await fetch('/__entries/' + encodeURIComponent(id), { method: 'DELETE' });
  if (!res.ok) throw Error('로컬 파일 삭제 실패 (' + res.status + ')');
}

let storageModePromise = null;
function detectStorageMode() {
  if (!storageModePromise) {
    storageModePromise = (async () => {
      if (!IS_LOCAL) return false;
      try {
        const res = await fetch('/__entries', { cache: 'no-store' });
        if (!res.ok) return false;
        const data = await res.json();
        if (data?.storage !== 'file' || !Array.isArray(data.entries)) return false;

        if (!localStorage.getItem(MIGRATE_FLAG)) {
          try {
            const existingIds = new Set(data.entries.map(x => x.id));
            const legacy = await idbAll();
            for (const item of legacy) {
              if (item?.id && !existingIds.has(item.id)) {
                await fileSave(item);
              }
            }
            localStorage.setItem(MIGRATE_FLAG, '1');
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
    const res = await fetch('/__entries', { cache: 'no-store' });
    if (!res.ok) throw Error('로컬 시음 기록 조회 실패 (' + res.status + ')');
    const data = await res.json();
    return Array.isArray(data.entries) ? data.entries : [];
  }
  return idbAll();
}

export async function save(entry) {
  if (await detectStorageMode()) {
    await fileSave(entry);
    return;
  }
  await idbSave(entry);
}

export async function remove(id) {
  if (await detectStorageMode()) {
    await fileRemove(id);
    return;
  }
  await idbRemove(id);
}

export async function syncEntries(config, progress) {
  const { endpoint, bucket, region, prefix, accessKeyId, secretAccessKey, sessionToken } = config;
  const base = new URL(endpoint);
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) throw Error('HTTPS 엔드포인트 주소를 확인하세요.');
  if (!/^[a-z0-9][a-z0-9.-]+$/.test(bucket) || !/^[-a-zA-Z0-9_/]+$/.test(prefix)) throw Error('버킷 또는 폴더 이름을 확인하세요.');
  const folder = prefix.replace(/^\/+|\/+$/g, '') + '/entries/';
  const root = base.href.replace(/\/$/, '') + '/' + bucket + '/';
  const client = new AwsClient({ accessKeyId, secretAccessKey, sessionToken: sessionToken || undefined, region, service: 's3' });
  async function request(url, opts) { const res = await client.fetch(url, opts); if (!res.ok) throw Error('S3 응답 ' + res.status + ' · 주소, 권한, CORS 설정을 확인하세요.'); return res; }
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
