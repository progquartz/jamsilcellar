import { all, getDeletedMap, remove, save, setDeletedMap } from './storage.js?v=20261222e';
import { fetchWithTimeout, generateUuid, safeGet, safeRemove, safeSet } from './resilience.js?v=20261207c';
import {
  getCellarState,
  getWishlistState,
  mergeCellarStates,
  mergeWishlistStates,
  setCellarState,
  setWishlistState,
} from './insights.js?v=20261228a';

// Google Cloud Console에서 발급한 웹 OAuth 2.0 클라이언트 ID (브라우저용 공개 식별자)
export const DEFAULT_GOOGLE_CLIENT_ID = '604559919009-sshm9p7kcj4pnr5nntc7vm09vs39bjb8.apps.googleusercontent.com';

const CLIENT_ID_STORAGE_KEY = 'cellarnote-gdrive-client-id';
const LINKED_STORAGE_KEY = 'cellarnote-gdrive-linked';
const LAST_SYNC_STORAGE_KEY = 'cellarnote-gdrive-last-sync';
const MTIME_CACHE_KEY = 'cellarnote-gdrive-mtimes';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_SRC = 'https://accounts.google.com/gsi/client';
const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const ROOT_FOLDER_NAME = 'CellarNote';
const ENTRIES_FOLDER_NAME = 'entries';
const SUMMARY_FILE_NAME = '나의_와인_시음기록.md';
const DELETED_FILE_NAME = 'deleted.json';
const WISHLIST_FILE_NAME = 'wishlist.json';
const CELLAR_FILE_NAME = 'cellar.json';
const UUID_JSON_RE = /^[a-f0-9-]{36}\.json$/;

let gisPromise = null;
let cachedToken = '';
let cachedTokenExp = 0;
let inFlightSync = null;

export function getTokenRemainingMs() {
  if (!cachedToken) return 0;
  return Math.max(0, cachedTokenExp - Date.now());
}

export function isSyncInProgress() {
  return Boolean(inFlightSync);
}

function getMtimeCache() {
  try {
    const raw = safeGet(MTIME_CACHE_KEY, '');
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function setMtimeCache(map) {
  safeSet(MTIME_CACHE_KEY, JSON.stringify(map || {}));
}

function entryFingerprint(entry) {
  if (!entry || typeof entry !== 'object') return '';
  const copy = { ...entry };
  delete copy.updatedAt;
  return JSON.stringify(copy);
}

export function getSavedClientId() {
  return DEFAULT_GOOGLE_CLIENT_ID || safeGet(CLIENT_ID_STORAGE_KEY, '');
}

export function setSavedClientId(id) {
  const clean = String(id || '').trim();
  if (clean) safeSet(CLIENT_ID_STORAGE_KEY, clean);
  else safeRemove(CLIENT_ID_STORAGE_KEY);
}

export function isDriveConnected() {
  return Boolean(cachedToken && Date.now() < cachedTokenExp - 30_000);
}

export function wasDriveLinked() {
  return safeGet(LINKED_STORAGE_KEY, '') === '1';
}

export function getLastDriveSync() {
  return safeGet(LAST_SYNC_STORAGE_KEY, '');
}

export function disconnectDrive() {
  if (cachedToken && window.google?.accounts?.oauth2) {
    try {
      window.google.accounts.oauth2.revoke(cachedToken, () => {});
    } catch {
      // Ignore revoke errors
    }
  }
  cachedToken = '';
  cachedTokenExp = 0;
  safeRemove(LINKED_STORAGE_KEY);
  safeRemove(MTIME_CACHE_KEY);
}

function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Promise.reject(new Error('현재 오프라인 상태입니다. 인터넷 연결 후 Google 동기화를 시도해 주세요.'));
  }
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(() => {
        gisPromise = null;
        script.remove();
        reject(new Error('Google 로그인 스크립트 응답 시간이 초과되었습니다. 네트워크를 확인해 주세요.'));
      }, 15000);
      script.src = GIS_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => { clearTimeout(timer); resolve(); };
      script.onerror = () => {
        clearTimeout(timer);
        gisPromise = null;
        reject(new Error('Google 로그인 스크립트를 불러오지 못했습니다. 네트워크 연결을 확인하세요.'));
      };
      document.head.appendChild(script);
    });
  }
  return gisPromise;
}

async function requestAccessToken(clientId, { silent = false } = {}) {
  if (isDriveConnected()) return cachedToken;
  await loadGis();
  return new Promise((resolve, reject) => {
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: resp => {
        if (resp.error) {
          reject(new Error('Google 인증 실패: ' + (resp.error_description || resp.error)));
          return;
        }
        cachedToken = resp.access_token;
        cachedTokenExp = Date.now() + Number(resp.expires_in || 3600) * 1000;
        safeSet(LINKED_STORAGE_KEY, '1');
        resolve(cachedToken);
      },
      error_callback: err => {
        reject(new Error('Google 로그인 팝업이 닫혔거나 차단되었습니다. (' + (err?.type || 'cancelled') + ')'));
      },
    });
    const promptMode = silent ? 'none' : (cachedToken || wasDriveLinked() ? '' : 'consent');
    tokenClient.requestAccessToken({ prompt: promptMode });
  });
}

async function driveFetch(token, url, opts = {}) {
  const headers = new Headers(opts.headers || {});
  headers.set('Authorization', 'Bearer ' + token);
  const res = await fetchWithTimeout(url, { ...opts, headers }, { timeoutMs: 20000, retries: 1, requireOnline: true });
  if (res.status === 401) {
    cachedToken = '';
    cachedTokenExp = 0;
    throw new Error('Google 인증이 만료되었습니다. 다시 동기화를 눌러 주세요.');
  }
  if (!res.ok) {
    let detail = '';
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message ? ' · ' + errJson.error.message : '';
    } catch {
      // Ignore parse error
    }
    throw new Error('Google Drive 응답 ' + res.status + detail);
  }
  return res;
}

function escapeQueryValue(val) {
  return String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function findFile(token, name, parentId = 'root', mimeType = null) {
  const clauses = [
    `name='${escapeQueryValue(name)}'`,
    `'${escapeQueryValue(parentId)}' in parents`,
    'trashed=false',
  ];
  if (mimeType) clauses.push(`mimeType='${escapeQueryValue(mimeType)}'`);
  const url = new URL(`${DRIVE_API}/files`);
  url.searchParams.set('q', clauses.join(' and '));
  url.searchParams.set('fields', 'files(id,name,modifiedTime)');
  url.searchParams.set('pageSize', '1');
  const data = await (await driveFetch(token, url)).json();
  return data.files?.[0] || null;
}

async function findOrCreateFolder(token, name, parentId = 'root') {
  const folderMime = 'application/vnd.google-apps.folder';
  const existing = await findFile(token, name, parentId, folderMime);
  if (existing) return existing.id;

  const res = await driveFetch(token, `${DRIVE_API}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      mimeType: folderMime,
      parents: [parentId],
    }),
  });
  const created = await res.json();
  return created.id;
}

async function listEntryFiles(token, folderId) {
  const map = new Map();
  let pageToken = '';
  do {
    const url = new URL(`${DRIVE_API}/files`);
    url.searchParams.set('q', `'${escapeQueryValue(folderId)}' in parents and trashed=false`);
    url.searchParams.set('fields', 'nextPageToken,files(id,name,modifiedTime,appProperties)');
    url.searchParams.set('pageSize', '1000');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const data = await (await driveFetch(token, url)).json();
    for (const f of data.files || []) {
      if (UUID_JSON_RE.test(f.name)) {
        map.set(f.name.slice(0, -5), f);
      }
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return map;
}

async function upsertMultipartFile(token, { fileId, name, parentId, mimeType, content, appProperties = null }) {
  const boundary = 'cellarnote_' + Math.random().toString(36).slice(2);
  const metadata = fileId
    ? { name, mimeType }
    : { name, mimeType, parents: [parentId] };
  if (appProperties) metadata.appProperties = appProperties;

  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    `\r\n--${boundary}\r\n` +
    `Content-Type: ${mimeType}; charset=UTF-8\r\n\r\n` +
    content +
    `\r\n--${boundary}--`;

  const endpoint = fileId
    ? `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(fileId)}?uploadType=multipart&fields=id,modifiedTime`
    : `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,modifiedTime`;

  const res = await driveFetch(token, endpoint, {
    method: fileId ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  return res.json();
}

export function buildGeminiSummaryMarkdown(entries) {
  const sorted = entries.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const lines = [
    '# CellarNote · 나의 와인 시음 기록',
    '',
    `> 총 ${sorted.length}건의 시음 기록 (마지막 동기화: ${new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false })})`,
    '> 이 문서는 Gemini(@Google Drive)에서 와인 취향 분석·추천에 바로 활용할 수 있도록 자동 생성됩니다.',
    '',
  ];

  for (const n of sorted) {
    const stars = Math.max(0, Math.min(5, Number(n.stars) || 0));
    const rounded = Math.round(stars);
    const starText = '★'.repeat(rounded) + '☆'.repeat(5 - rounded);
    lines.push(`## ${n.date || '날짜 미상'} · ${n.name || n.wine} (${starText} ${stars.toFixed(1)}/5)`);
    const meta = [];
    if (n.number) meta.push(`No.${n.number}`);
    if (n.kind) meta.push(`타입: ${n.kind}`);
    if (n.method && n.method !== '미확인') meta.push(`양조: ${n.method}`);
    if (n.grapes) meta.push(`품종: ${n.grapes}`);
    if (n.region) meta.push(`산지: ${n.region}`);
    if (n.vintage) meta.push(`빈티지: ${n.vintage}`);
    if (n.price > 0) meta.push(`가격: ${Number(n.price).toLocaleString('ko-KR')}원`);
    if (meta.length) lines.push(`- **기본 정보**: ${meta.join(' / ')}`);

    const context = [];
    if (n.where) context.push(`장소: ${n.where}`);
    if (n.with) context.push(`동반: ${n.with}`);
    if (n.pairing) context.push(`페어링: ${n.pairing}`);
    if (context.length) lines.push(`- **상황**: ${context.join(' / ')}`);

    if (n.aromas || n.aromaStars) {
      const aScore = n.aromaStars ? ` (향 평점 ${Number(n.aromaStars).toFixed(1)}/5)` : '';
      lines.push(`- **향(Aromas)**${aScore}: ${n.aromas || '미기록'}`);
    }

    const axisKeys = n.profileType === 'whisky'
      ? ['단맛', '과일·꽃', '스파이시', '피트', '오크·바디', '여운']
      : n.profileType === 'spirits'
        ? ['당도', '보태니컬', '과일·꽃', '비터', '알코올감', '여운']
        : n.profileType === 'sake'
          ? ['단맛', '향화려함', '산미', '감칠맛', '바디', '여운']
          : ['당도', '산도', '타닌', '바디', '여운'];
    const taste = axisKeys
      .filter(k => Number(n[k]) >= 1 && Number(n[k]) <= 5)
      .map(k => `${k} ${n[k]}/5`);
    if (taste.length || n.tasteStars) {
      const tScore = n.tasteStars ? ` (맛 평점 ${Number(n.tasteStars).toFixed(1)}/5)` : '';
      lines.push(`- **맛(Taste)**${tScore}: ${taste.join(' · ') || '미기록'}`);
    }

    if (n.memo) lines.push(`- **노트**: ${String(n.memo).replace(/\n+/g, ' ')}`);
    lines.push('');
  }

  return lines.join('\n');
}

function toEpoch(iso) {
  const t = Date.parse(iso || '');
  return Number.isFinite(t) ? t : 0;
}

export async function syncGoogleDrive(clientIdInput, progress = () => {}, { silent = false } = {}) {
  if (inFlightSync) {
    if (silent) return inFlightSync;
    progress('진행 중인 동기화가 끝날 때까지 대기 중…');
    try {
      await inFlightSync;
    } catch {
      // Proceed with fresh manual attempt
    }
  }
  const run = runSyncGoogleDrive(clientIdInput, progress, { silent });
  inFlightSync = run;
  try {
    return await run;
  } finally {
    if (inFlightSync === run) inFlightSync = null;
  }
}

async function runSyncGoogleDrive(clientIdInput, progress = () => {}, { silent = false } = {}) {
  const clientId = String(clientIdInput || getSavedClientId()).trim();
  if (!clientId || !clientId.endsWith('.apps.googleusercontent.com')) {
    throw new Error('올바른 Google OAuth 클라이언트 ID(...apps.googleusercontent.com)를 입력해 주세요.');
  }
  if (!DEFAULT_GOOGLE_CLIENT_ID) {
    setSavedClientId(clientId);
  }

  const prevSyncAt = toEpoch(getLastDriveSync());
  const prevMtimes = getMtimeCache();
  const nextMtimes = {};

  progress('Google 계정 로그인 확인 중…');
  const token = await requestAccessToken(clientId, { silent });

  progress('Google Drive CellarNote 폴더 준비 중…');
  const rootFolderId = await findOrCreateFolder(token, ROOT_FOLDER_NAME, 'root');
  const entriesFolderId = await findOrCreateFolder(token, ENTRIES_FOLDER_NAME, rootFolderId);

  progress('시음 기록 목록 비교 중…');
  const localMap = new Map((await all()).map(x => [String(x.id), x]));
  const remoteMap = await listEntryFiles(token, entriesFolderId);

  let pulled = 0;
  let pushed = 0;
  let updated = 0;
  let deletedCount = 0;
  const conflictItems = [];

  // 0. Load & merge deletion tombstones (CellarNote/deleted.json)
  {
    const localDeleted = getDeletedMap();
    const deletedFileMeta = await findFile(token, DELETED_FILE_NAME, rootFolderId);
    let remoteDeleted = {};
    if (deletedFileMeta) {
      try {
        const parsed = await (await driveFetch(token, `${DRIVE_API}/files/${encodeURIComponent(deletedFileMeta.id)}?alt=media`)).json();
        if (parsed && typeof parsed === 'object') remoteDeleted = parsed;
      } catch {
        remoteDeleted = {};
      }
    }
    const mergedDeleted = { ...remoteDeleted };
    for (const [id, iso] of Object.entries(localDeleted)) {
      if (toEpoch(iso) > toEpoch(mergedDeleted[id])) mergedDeleted[id] = iso;
    }

    // Apply deletions to local entries if tombstone is newer than entry's updatedAt
    for (const [id, delIso] of Object.entries(mergedDeleted)) {
      const delTime = toEpoch(delIso);
      const localEntry = localMap.get(id);
      if (localEntry) {
        const localTime = toEpoch(localEntry.updatedAt || localEntry.date);
        if (delTime >= localTime) {
          await remove(id, { trackDeletion: false });
          localMap.delete(id);
          deletedCount++;
        } else {
          delete mergedDeleted[id];
        }
      }
    }

    // Apply deletions to remote files if tombstone is newer than remote logical/modified time
    for (const [id, delIso] of Object.entries({ ...mergedDeleted })) {
      const delTime = toEpoch(delIso);
      const remoteMeta = remoteMap.get(id);
      if (remoteMeta) {
        const remoteTime = toEpoch(remoteMeta.appProperties?.updatedAt) || toEpoch(remoteMeta.modifiedTime);
        if (delTime >= remoteTime - 2000) {
          try {
            await driveFetch(token, `${DRIVE_API}/files/${encodeURIComponent(remoteMeta.id)}`, { method: 'DELETE' });
          } catch {
            // Ignore already-deleted remote file
          }
          remoteMap.delete(id);
          deletedCount++;
        } else {
          delete mergedDeleted[id];
        }
      }
    }

    const finalDeleted = setDeletedMap(mergedDeleted);
    if (JSON.stringify(finalDeleted) !== JSON.stringify(remoteDeleted)) {
      await upsertMultipartFile(token, {
        fileId: deletedFileMeta?.id || null,
        name: DELETED_FILE_NAME,
        parentId: rootFolderId,
        mimeType: 'application/json',
        content: JSON.stringify(finalDeleted, null, 2),
      });
    }
  }

  // 1. Pull new or newer remote entries (preserve conflict copy if both devices edited the same note)
  for (const [id, meta] of remoteMap) {
    const localEntry = localMap.get(id);
    const localTime = toEpoch(localEntry?.updatedAt);
    const propUpdated = meta.appProperties?.updatedAt || '';
    const remoteTime = propUpdated ? toEpoch(propUpdated) : toEpoch(meta.modifiedTime);
    const sameCachedMtime = Boolean(localEntry && prevMtimes[id] && prevMtimes[id] === meta.modifiedTime);

    const shouldFetch = !localEntry || (
      !sameCachedMtime && (
        propUpdated
          ? remoteTime > localTime + 1000 || (prevSyncAt > 0 && localTime > prevSyncAt + 2000 && remoteTime > prevSyncAt + 2000 && Math.abs(remoteTime - localTime) > 1000)
          : remoteTime > localTime + 2000
      )
    );

    if (shouldFetch) {
      const entry = await (await driveFetch(token, `${DRIVE_API}/files/${encodeURIComponent(meta.id)}?alt=media`)).json();
      if (entry?.id !== id || typeof entry.wine !== 'string' || typeof entry.date !== 'string') continue;
      if (!localEntry) {
        await save(entry);
        localMap.set(id, entry);
        pulled++;
        progress(`드라이브에서 불러오는 중… (${pulled}건)`);
      } else {
        const entryTime = toEpoch(entry.updatedAt) || remoteTime;
        const bothEdited = Boolean(
          prevSyncAt > 0 &&
          localTime > prevSyncAt + 2000 &&
          entryTime > prevSyncAt + 2000 &&
          entryFingerprint(localEntry) !== entryFingerprint(entry)
        );
        if (bothEdited) {
          const remoteNewer = entryTime >= localTime;
          const winner = remoteNewer ? entry : localEntry;
          const loser = remoteNewer ? localEntry : entry;
          const copyId = generateUuid();
          const copyEntry = {
            ...loser,
            id: copyId,
            memo: loser.memo && String(loser.memo).startsWith('[충돌 사본]') ? loser.memo : `[충돌 사본] ${loser.memo || ''}`.trim(),
            updatedAt: new Date().toISOString(),
          };
          await save(winner);
          localMap.set(id, winner);
          await save(copyEntry);
          localMap.set(copyId, copyEntry);
          conflictItems.push({ name: winner.name || winner.wine, date: winner.date || '' });
          if (remoteNewer) pulled++;
          progress(`충돌 감지 · 사본 보존 중… (${conflictItems.length}건)`);
        } else if (entryTime > localTime) {
          await save(entry);
          localMap.set(id, entry);
          pulled++;
          progress(`드라이브 최신 수정본 반영 중… (${pulled}건)`);
        }
      }
    }
    nextMtimes[id] = meta.modifiedTime;
  }

  // 2. Push local entries missing or newer than remote
  for (const [id, entry] of localMap) {
    const remoteMeta = remoteMap.get(id);
    const localTime = toEpoch(entry.updatedAt);
    const propUpdated = remoteMeta?.appProperties?.updatedAt || '';
    const remoteTime = propUpdated ? toEpoch(propUpdated) : toEpoch(remoteMeta?.modifiedTime);
    const appProperties = { updatedAt: entry.updatedAt || '' };

    if (!remoteMeta) {
      const uploaded = await upsertMultipartFile(token, {
        fileId: null,
        name: `${id}.json`,
        parentId: entriesFolderId,
        mimeType: 'application/json',
        content: JSON.stringify(entry, null, 2),
        appProperties,
      });
      nextMtimes[id] = uploaded?.modifiedTime || '';
      pushed++;
      progress(`드라이브로 올리는 중… (${pushed}건)`);
    } else if (localTime > remoteTime + (propUpdated ? 1000 : 2000)) {
      const uploaded = await upsertMultipartFile(token, {
        fileId: remoteMeta.id,
        name: `${id}.json`,
        parentId: entriesFolderId,
        mimeType: 'application/json',
        content: JSON.stringify(entry, null, 2),
        appProperties,
      });
      nextMtimes[id] = uploaded?.modifiedTime || remoteMeta.modifiedTime;
      updated++;
      progress(`드라이브 기록 갱신 중… (${updated}건)`);
    }
  }

  setMtimeCache(nextMtimes);

  // 2.5 Sync Wishlist (CellarNote/wishlist.json)
  let wishlistChanged = false;
  try {
    const localWish = getWishlistState();
    const wishFileMeta = await findFile(token, WISHLIST_FILE_NAME, rootFolderId);
    let remoteWish = { items: {}, deleted: {} };
    if (wishFileMeta) {
      try {
        const parsed = await (await driveFetch(token, `${DRIVE_API}/files/${encodeURIComponent(wishFileMeta.id)}?alt=media`)).json();
        if (parsed && typeof parsed === 'object') remoteWish = parsed;
      } catch {
        remoteWish = { items: {}, deleted: {} };
      }
    }
    const mergedWish = mergeWishlistStates(localWish, remoteWish);
    const localJson = JSON.stringify(localWish);
    const remoteJson = JSON.stringify(remoteWish);
    const mergedJson = JSON.stringify(mergedWish);
    if (mergedJson !== localJson) {
      setWishlistState(mergedWish);
      wishlistChanged = true;
    }
    if (mergedJson !== remoteJson && (Object.keys(mergedWish.items).length || Object.keys(mergedWish.deleted).length || wishFileMeta)) {
      await upsertMultipartFile(token, {
        fileId: wishFileMeta?.id || null,
        name: WISHLIST_FILE_NAME,
        parentId: rootFolderId,
        mimeType: 'application/json',
        content: JSON.stringify(mergedWish, null, 2),
      });
    }
  } catch {
    // Keep core note sync resilient if wishlist sync fails
  }

  // 2.6 Sync Owned Cellar (CellarNote/cellar.json)
  let cellarChanged = false;
  try {
    const localCellar = getCellarState();
    const cellarFileMeta = await findFile(token, CELLAR_FILE_NAME, rootFolderId);
    let remoteCellar = { items: {}, deleted: {} };
    if (cellarFileMeta) {
      try {
        const parsed = await (await driveFetch(token, `${DRIVE_API}/files/${encodeURIComponent(cellarFileMeta.id)}?alt=media`)).json();
        if (parsed && typeof parsed === 'object') remoteCellar = parsed;
      } catch {
        remoteCellar = { items: {}, deleted: {} };
      }
    }
    const mergedCellar = mergeCellarStates(localCellar, remoteCellar);
    const localCJson = JSON.stringify(localCellar);
    const remoteCJson = JSON.stringify(remoteCellar);
    const mergedCJson = JSON.stringify(mergedCellar);
    if (mergedCJson !== localCJson) {
      setCellarState(mergedCellar);
      cellarChanged = true;
    }
    if (mergedCJson !== remoteCJson && (Object.keys(mergedCellar.items).length || Object.keys(mergedCellar.deleted).length || cellarFileMeta)) {
      await upsertMultipartFile(token, {
        fileId: cellarFileMeta?.id || null,
        name: CELLAR_FILE_NAME,
        parentId: rootFolderId,
        mimeType: 'application/json',
        content: JSON.stringify(mergedCellar, null, 2),
      });
    }
  } catch {
    // Keep core note sync resilient if cellar sync fails
  }

  const conflicts = conflictItems.length;
  const changed = pulled + pushed + updated + deletedCount + conflicts > 0 || wishlistChanged || cellarChanged;
  const merged = [...localMap.values()];

  // 3. Update Gemini-readable Markdown summary only when data changed or file is missing
  const summaryExisting = await findFile(token, SUMMARY_FILE_NAME, rootFolderId);
  if (changed || !summaryExisting) {
    progress('Gemini 연동용 시음 요약본 갱신 중…');
    await upsertMultipartFile(token, {
      fileId: summaryExisting?.id || null,
      name: SUMMARY_FILE_NAME,
      parentId: rootFolderId,
      mimeType: 'text/markdown',
      content: buildGeminiSummaryMarkdown(merged),
    });
  }

  safeSet(LAST_SYNC_STORAGE_KEY, new Date().toISOString());

  const parts = [`받은 기록 ${pulled}건`, `보낸 기록 ${pushed}건`];
  if (updated) parts.push(`갱신 ${updated}건`);
  if (deletedCount) parts.push(`삭제 반영 ${deletedCount}건`);
  if (conflicts) parts.push(`충돌 사본 ${conflicts}건`);
  const message = changed
    ? `Google 드라이브 동기화 완료 · ${parts.join(' / ')} (총 ${merged.length}건)`
    : `Google 드라이브 최신 상태 확인 완료 (변경 없음 · 총 ${merged.length}건)`;

  return {
    message,
    changed,
    pulled,
    pushed,
    updated,
    deleted: deletedCount,
    conflicts,
    conflictItems,
    total: merged.length,
  };
}
